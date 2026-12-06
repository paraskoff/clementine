/* Helpers: constants and pure functions. Plain data in, plain data out. They never touch the notebook,
   the screen or the network. */

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const SYMBOL_RE = /^[A-Z0-9.\-^=]{1,12}$/;

const isValidQuote = (q) => !!q && !q.error && typeof q.currentPrice === "number";
const deviationPct = (price, sell) => ((price - sell) / sell) * 100;

const posNum = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : null; };

/* The buys behind an order: its lots [{ price, shares? }], or the single entry price of an order saved before lots. */
const lotsOf = (o) => (o.lots && o.lots.length ? o.lots : o.entryPrice ? [{ price: o.entryPrice }] : []);

/* Average cost of a list of buys. Weighted by shares when every buy has them (so a fixed monthly amount rightly
   averages below the plain mean of the prices); otherwise every buy counts the same and there are no money totals. */
function averageCost(lots) {
  if (!lots.length) return null;
  const hasShares = lots.every((l) => l.shares > 0);
  const shares = hasShares ? lots.reduce((s, l) => s + l.shares, 0) : null;
  const invested = hasShares ? lots.reduce((s, l) => s + l.price * l.shares, 0) : null;
  const avg = hasShares ? invested / shares : lots.reduce((s, l) => s + l.price, 0) / lots.length;
  return { avg, shares, invested, hasShares, count: lots.length };
}

const cleanLots = (raw) => (Array.isArray(raw) ? raw : [])
  .map((l) => { const price = posNum(l && l.price), shares = posNum(l && l.shares); return price ? (shares ? { price, shares } : { price }) : null; })
  .filter(Boolean);

/* An order is { id, symbol, sellPrice (the take profit), entryPrice?, stopPrice?, lots? }. entryPrice is the average
   cost of the lots when there are some. Old data has only sellPrice, or sellPrice and an entry. */
function normalizeOrders(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((o) => o && typeof o.symbol === "string" && o.symbol.trim() && (typeof o.sellPrice === "number" || typeof o.targetPrice === "number"))
    .map((o) => {
      const order = {
        id: o.id || Clementine.uid("order"),
        symbol: o.symbol.toUpperCase().trim(),
        sellPrice: Number(o.sellPrice ?? o.targetPrice)
      };
      let entry = posNum(o.entryPrice ?? o.entry);
      const stop = posNum(o.stopPrice ?? o.stopLoss), lots = cleanLots(o.lots);
      if (lots.length) { order.lots = lots; entry = averageCost(lots).avg; }
      if (entry) order.entryPrice = entry;
      if (stop) order.stopPrice = stop;
      return order;
    })
    .filter((o) => SYMBOL_RE.test(o.symbol) && o.sellPrice > 0);
}

/* Long positions only, like the herbarium sandbox: stop loss < entry < take profit. Returns an error message or null.
   The stop loss is optional (pass null or NaN). */
function validateLevels(entry, stop, tp) {
  if (!(entry > 0)) return "Enter a valid entry price above 0";
  if (!(tp > 0)) return "Enter a valid take-profit price above 0";
  if (!(tp > entry)) return "Take profit must be above the entry price";
  if (stop != null && !Number.isNaN(stop)) {
    if (!(stop > 0)) return "Stop loss must be above 0";
    if (!(stop < entry)) return "Stop loss must be below the entry price";
  }
  return null;
}

/* The stop loss you can pick when readjusting: from the 52-week low (or half the entry, when that is missing or
   too far down) up to one cent under the entry. The saved stop is always inside the range. */
function stopRange(entry, low52, stop) {
  const max = Math.round((entry - 0.01) * 100) / 100;
  const floor = entry * 0.5;
  let min = typeof low52 === "number" && low52 > floor && low52 < max ? low52 : floor;
  if (stop > 0 && stop < min) min = stop;
  min = Math.max(0.01, Math.floor(min * 100) / 100);
  const step = Math.max(0.01, Math.round(((max - min) / 200) * 100) / 100);
  return { min, max, step, usesLow52: min === Math.floor(low52 * 100) / 100 };
}

/* The stop prices where the risk-to-reward ratio is 1 : 1 (tight) and 1 : 2 (healthy). Stops under tight are poor. */
function stopZones(entry, tp) {
  const reward = tp - entry;
  return { tight: entry - reward, healthy: entry - reward / 2 };
}

/* Risk and reward per share from the entry. Without a stop loss there is no risk, so risk, ratio and riskPct are null. */
function riskReward(entry, stop, tp) {
  if (!(entry > 0) || !(tp > 0)) return null;
  const reward = tp - entry, hasStop = stop > 0;
  const risk = hasStop ? entry - stop : null;
  return {
    risk, reward,
    ratio: hasStop && risk > 0 ? reward / risk : null,
    riskPct: hasStop ? (risk / entry) * 100 : null,
    rewardPct: (reward / entry) * 100
  };
}

/* The herbarium's verdict: 2 or better is healthy, under 1 means risking more than you can win. */
function rrVerdict(ratio) {
  if (ratio == null) return { label: "Add a stop loss to see your risk and the ratio.", cls: "cl-muted" };
  const r = ratio.toFixed(2);
  if (ratio >= 2) return { label: `Healthy risk-to-reward (1 : ${r}). Even if you win only half your trades, gains outpace losses.`, cls: "is-up" };
  if (ratio >= 1) return { label: `Tight risk-to-reward (1 : ${r}). The stop is wide compared to the target.`, cls: "is-warn" };
  return { label: `Poor risk-to-reward (1 : ${r}). You risk more than you can win.`, cls: "is-down" };
}

/* Where the price sits between the stop loss (or the entry, with no stop) and the take profit.
   pos: 0..100 along that track. toTp / toSl: percent of the current price still to travel (<= 0: reached).
   side: which one to show, the take profit unless a stop exists and the price is in the lower half. */
function progressToTarget(price, order) {
  const tp = order.sellPrice, stop = order.stopPrice || null, lo = stop || order.entryPrice || null;
  const toTp = ((tp - price) / price) * 100;
  const toSl = stop ? ((price - stop) / price) * 100 : null;
  if (!lo || !(tp > lo)) return { pos: null, toTp, toSl, side: "tp" };
  const pos = Math.max(0, Math.min(100, ((price - lo) / (tp - lo)) * 100));
  return { pos, toTp, toSl, side: stop && (price <= stop || pos < 50) ? "sl" : "tp" };
}

/* Direction and pace of today's move relative to the sell-at target (shown next to the ticker). */
function targetTrend(price, sell, dp) {
  if (Math.abs(deviationPct(price, sell)) <= 0.05) return { label: "Target reached", cls: "is-up", icon: "reached" };
  const abs = Math.abs(dp || 0);
  if (abs < 0.2) return { label: "Flat", cls: "cl-muted", icon: "flat" };
  const toward = (sell > price && dp > 0) || (sell < price && dp < 0);
  const fast = abs >= 1.5;
  const label = `${toward ? "Toward" : "Away"} (${fast ? "fast" : "slow"})`;
  if (toward) return { label, cls: "is-up", icon: fast ? "fastUp" : "up" };
  return { label, cls: "is-down", icon: fast ? "fastDown" : "down" };
}

/* Raw daily change (shown next to the price). */
function dailyTrend(dp) {
  const v = Number(dp || 0), s = `${v >= 0 ? "+" : ""}${v.toFixed(2)}% today`;
  if (v >= 2) return { label: `Surge: ${s}`, cls: "is-up", icon: "fastUp" };
  if (v >= 0.2) return { label: `Uptrend: ${s}`, cls: "is-up", icon: "up" };
  if (v > -0.2) return { label: `Flat: ${s}`, cls: "cl-muted", icon: "flat" };
  if (v > -2) return { label: `Downtrend: ${s}`, cls: "is-down", icon: "down" };
  return { label: `Sharp drop: ${s}`, cls: "is-down", icon: "fastDown" };
}

function compactPrice(v) {
  if (v >= 1000) return `${(v / 1000).toFixed(1)}k`;
  if (v >= 100) return String(Math.round(v));
  return v.toFixed(1);
}

/* Closest to target first; loading and failed quotes last. */
function sortedOrders(state) {
  const dev = (o) => {
    const q = state.quotes[o.symbol];
    return isValidQuote(q) ? Math.abs((q.currentPrice - o.sellPrice) / o.sellPrice) : Infinity;
  };
  return [...state.orders].sort((a, b) => {
    const da = dev(a), db = dev(b);
    return da !== db ? da - db : a.symbol.localeCompare(b.symbol);
  });
}

/* Helpers: constants and pure functions. Plain data in, plain data out. They never touch the notebook,
   the screen or the network. */

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const SYMBOL_RE = /^[A-Z0-9.\-^=]{1,12}$/;

const isValidQuote = (q) => !!q && !q.error && typeof q.currentPrice === "number";
const deviationPct = (price, sell) => ((price - sell) / sell) * 100;

function normalizeOrders(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((o) => o && typeof o.symbol === "string" && o.symbol.trim() && (typeof o.sellPrice === "number" || typeof o.targetPrice === "number"))
    .map((o) => ({
      id: o.id || Clementine.uid("order"),
      symbol: o.symbol.toUpperCase().trim(),
      sellPrice: Number(o.sellPrice ?? o.targetPrice)
    }))
    .filter((o) => SYMBOL_RE.test(o.symbol) && o.sellPrice > 0);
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

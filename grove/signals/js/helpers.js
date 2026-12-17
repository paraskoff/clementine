/* Helpers: constants and pure functions. Plain data in, plain data out. They never touch the notebook,
   the screen or the network.
   A series is what we keep for a ticker: { candles: { t, c, h, l, v }, fetchedAt, source }.
   The candles are parallel arrays (t: seconds since 1970, c: close, h: high, l: low, v: volume), oldest first. */

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const SYMBOL_RE = /^[A-Z0-9.\-^=]{1,12}$/;
const MIN_CANDLES = 30;                                         // fewer than this and no indicator means anything

const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const isValidSeries = (s) => !!s && !s.error && !!s.candles && Array.isArray(s.candles.c) && s.candles.c.length >= MIN_CANDLES;
const isFresh = (s, now) => isValidSeries(s) && now - s.fetchedAt < CACHE_TTL_MS;
const isStale = (s, now) => isValidSeries(s) && now - s.fetchedAt >= CACHE_TTL_MS;   // good history that could not be refreshed

/* The portfolio is [{ id, symbol }]. Keeps good rows, upper-cases symbols and drops duplicates. */
function normalizePortfolio(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  return raw
    .filter((o) => o && typeof o.symbol === "string")
    .map((o) => ({ id: o.id || Clementine.uid("stock"), symbol: o.symbol.toUpperCase().trim() }))
    .filter((o) => SYMBOL_RE.test(o.symbol) && !seen.has(o.symbol) && seen.add(o.symbol));
}

/* Candles from raw parallel arrays: rows without a time or a close are dropped (Yahoo sends nulls on holidays),
   a missing high or low becomes the close, a missing volume becomes 0, and rows are put in time order. */
function cleanCandles(raw) {
  const out = { t: [], c: [], h: [], l: [], v: [] };
  const t = (raw && raw.t) || [], c = (raw && raw.c) || [];
  const rows = [];
  for (let i = 0; i < t.length; i++) {
    if (!isNum(t[i]) || !isNum(c[i]) || c[i] <= 0) continue;
    rows.push([t[i], c[i], isNum(raw.h && raw.h[i]) ? raw.h[i] : c[i], isNum(raw.l && raw.l[i]) ? raw.l[i] : c[i], isNum(raw.v && raw.v[i]) ? raw.v[i] : 0]);
  }
  rows.sort((a, b) => a[0] - b[0]);
  for (const r of rows) { out.t.push(r[0]); out.c.push(r[1]); out.h.push(r[2]); out.l.push(r[3]); out.v.push(r[4]); }
  return out;
}

/* Yahoo's chart payload -> candles, or null when it is not one. */
function parseYahooChart(json) {
  const result = json && json.chart && json.chart.result && json.chart.result[0];
  if (!result || !Array.isArray(result.timestamp)) return null;
  const q = (result.indicators && result.indicators.quote && result.indicators.quote[0]) || {};
  return cleanCandles({ t: result.timestamp, c: q.close, h: q.high, l: q.low, v: q.volume });
}

/* Finnhub's /stock/candle payload -> candles, or null when it is not one (s is "no_data" for unknown symbols). */
function parseFinnhubCandles(json) {
  if (!json || json.s !== "ok" || !Array.isArray(json.t)) return null;
  return cleanCandles({ t: json.t, c: json.c, h: json.h, l: json.l, v: json.v });
}

/* Twelve Data's /time_series payload -> candles, or null when it is not one. Its values come as strings. */
function parseTwelveData(json) {
  if (!json || json.status === "error" || !Array.isArray(json.values)) return null;
  const num = (v) => (v == null || v === "" ? null : Number(v));
  const rows = json.values.map((r) => ({ t: Date.parse(`${String(r.datetime).slice(0, 10)}T00:00:00Z`) / 1000, c: num(r.close), h: num(r.high), l: num(r.low), v: num(r.volume) }));
  return cleanCandles({ t: rows.map((r) => r.t), c: rows.map((r) => r.c), h: rows.map((r) => r.h), l: rows.map((r) => r.l), v: rows.map((r) => r.v) });
}

const isoDate =(seconds) => new Date(seconds * 1000).toISOString().slice(0, 10);
const money = (v) => `$${v.toFixed(2)}`;
const pct = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`;

/* The last close and the move since the one before. */
function lastMove(candles) {
  const c = candles.c, n = c.length;
  const price = c[n - 1], prev = n > 1 ? c[n - 2] : price;
  return { price, dp: prev > 0 ? ((price - prev) / prev) * 100 : 0, date: candles.t[n - 1] };
}

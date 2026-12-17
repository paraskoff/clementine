/* Log: a record of how the signals of each ticker changed, kept so you can export it for analysis outside the app.
   Pure functions: they take plain data and return plain data. The actions decide when to call them.
   An entry is a flat row:
     { id, loggedAt, sessionDate, symbol, event, signalId, kind, title, direction, severity, signalDate, price, biasFrom, biasTo, detail, initial }
   event is "new" (a signal appeared), "expired" (it left its window) or "bias" (the ticker's overall lean changed).
   loggedAt is when the app noticed; sessionDate is the trading day it happened, and price is that day's close. They differ
   after a gap: open the app after a week and every session you missed is logged under its own date.
   A snapshot remembers what was standing the last time, per ticker:
     { bias, lastSession, signals: { id: { kind, title, direction, severity, date } } } */

const LOG_LIMIT = 5000;                                          // oldest entries go first
const LOG_BACKFILL_MAX = 60;                                     // sessions replayed after a gap, at most
const LOG_EVENTS = ["new", "expired", "bias"];
const LOG_COLUMNS = ["logged_at", "session_date", "symbol", "event", "signal", "signal_kind", "direction", "importance", "signal_date", "price", "bias_from", "bias_to", "detail"];

const round2 = (v) => Math.round(v * 100) / 100;
const entryDate = (e) => e.sessionDate || String(e.loggedAt).slice(0, 10);

/* What changed since `prev` (the snapshot from last time, or undefined the first time) for one ticker, session by session.
   Returns { entries, snapshot }. `now` is an ISO time. The first time, what is standing is logged as "new" with initial: true.
   Sessions newer than prev.lastSession are replayed one by one; with none (the same history again, or an older snapshot
   without lastSession) the last session is looked at once, so nothing is logged when nothing changed. */
function diffSignals(prev, candles, symbol, now, opts) {
  const hist = scanHistory(candles, opts), n = candles.c.length, lastSession = isoDate(candles.t[n - 1]);
  let steps = [];
  if (prev && prev.lastSession) {
    for (let j = n - 1; j >= 1 && isoDate(candles.t[j]) > prev.lastSession; j--) steps.push(j);
    steps.reverse();
    if (steps.length > LOG_BACKFILL_MAX) steps = steps.slice(-LOG_BACKFILL_MAX);
  }
  if (!steps.length) steps = [n - 1];

  let state = prev;
  const entries = [];
  for (const j of steps) {
    const standing = standingAt(hist, j), bias = summarize(standing).label;
    const snap = { bias, signals: {} };
    for (const s of standing) snap.signals[s.id] = { kind: s.kind, title: s.title, direction: s.direction, severity: s.severity, date: s.date };

    const base = { loggedAt: now, sessionDate: isoDate(candles.t[j]), symbol, price: round2(candles.c[j]) };
    for (const s of standing) {
      if (state && state.signals[s.id]) continue;
      entries.push({ ...base, event: "new", signalId: s.id, kind: s.kind, title: s.title, direction: s.direction, severity: s.severity, signalDate: s.date, detail: s.what, initial: !state });
    }
    if (state) {
      for (const id of Object.keys(state.signals)) {
        if (snap.signals[id]) continue;
        const p = state.signals[id];
        entries.push({ ...base, event: "expired", signalId: id, kind: p.kind, title: p.title, direction: p.direction, severity: p.severity, signalDate: p.date, detail: "No longer within its window", initial: false });
      }
      if (state.bias !== bias) entries.push({ ...base, event: "bias", biasFrom: state.bias, biasTo: bias, detail: `Overall lean changed from ${state.bias} to ${bias}`, initial: false });
    }
    state = snap;
  }
  return { entries, snapshot: { bias: state.bias, lastSession, signals: state.signals } };
}

const csvCell = (v) => {
  const s = v == null ? "" : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/* Oldest first or newest first: by the day it happened, then by when it was noticed. Entries that tie keep their order. */
const sortLog = (entries, newestFirst) => {
  const dir = newestFirst ? -1 : 1;
  return [...entries].sort((a, b) => {
    const da = entryDate(a), db = entryDate(b);
    if (da !== db) return da < db ? -dir : dir;
    return a.loggedAt === b.loggedAt ? 0 : a.loggedAt < b.loggedAt ? -dir : dir;
  });
};

/* Entries -> CSV text, oldest first, with a byte-order mark so spreadsheets read the accents and the × sign right. */
function logToCsv(entries) {
  const rows = sortLog(entries, false).map((e) => [
    e.loggedAt, e.sessionDate, e.symbol, e.event, e.title, e.kind, e.direction, e.severity ? IMPORTANCE[e.severity] : "", e.signalDate, e.price, e.biasFrom, e.biasTo, e.detail
  ]);
  return "\ufeff" + [LOG_COLUMNS, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

/* Entries -> JSON text with everything the app knows about each one. `portfolio` (a list of symbols) travels with a full
   export, so the file can bring a portfolio back as well as its log. */
const logToJson = (entries, scope, now, portfolio) => JSON.stringify({ app: "signals", exportedAt: now, scope, count: entries.length, portfolio, entries }, null, 2);

/* "signals-log-NVDA-2026-12-16" or "signals-log-all-2026-12-16" (no extension); "-filtered" when more than the stock narrows it. */
const logFileBase = (symbol, now, filtered) => `signals-log-${symbol ? symbol.replace(/[^A-Za-z0-9._-]/g, "_") : "all"}${filtered ? "-filtered" : ""}-${now.slice(0, 10)}`;

/* The log of one ticker, or of all (symbol is empty), newest first. */
const logFor = (entries, symbol) => sortLog(entries.filter((e) => !symbol || e.symbol === symbol), true);

/* The filters of the log screen, as set on the device: { symbol, event, severity, kind, from, to }. */
const logFilterOf = (d) => ({ symbol: d.logSymbol || "", event: d.logEvent || "", severity: Number(d.logImportance) || 0, kind: d.logKind || "", from: d.logFrom || "", to: d.logTo || "" });
const logIsFiltered = (f) => !!(f.event || f.severity || f.kind || f.from || f.to);   // the stock alone is the scope, not a filter

/* Entries that pass every filter that is set. Dates are "YYYY-MM-DD" and compare as text. */
function filterLog(entries, f) {
  f = f || {};
  return entries.filter((e) => (!f.symbol || e.symbol === f.symbol) && (!f.event || e.event === f.event) && (!f.severity || e.severity === f.severity)
    && (!f.kind || e.kind === f.kind) && (!f.from || entryDate(e) >= f.from) && (!f.to || entryDate(e) <= f.to));
}

/* One line for the top of the log: "14 new, 9 expired, 3 lean changes · 62% of new signals bullish". */
function logSummary(entries) {
  const count = (event) => entries.filter((e) => e.event === event).length;
  const news = entries.filter((e) => e.event === "new"), bull = news.filter((e) => e.direction === "bull").length;
  const flips = count("bias");
  let text = `${news.length} new, ${count("expired")} expired, ${flips} lean change${flips === 1 ? "" : "s"}`;
  if (news.length) text += ` · ${Math.round((bull / news.length) * 100)}% of new signals bullish`;
  return text;
}

/* ---- Import: the JSON this app exports, read back ------------------------------------------------------------------- */

/* One entry from a file, cleaned, or null when it is not an entry. Only the known fields are kept. */
function cleanEntry(e) {
  if (!e || typeof e !== "object" || typeof e.loggedAt !== "string" || Number.isNaN(Date.parse(e.loggedAt)) || typeof e.symbol !== "string") return null;
  const symbol = e.symbol.toUpperCase().trim();
  if (!SYMBOL_RE.test(symbol) || !LOG_EVENTS.includes(e.event)) return null;
  const text = (v) => (typeof v === "string" ? v : undefined), num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
  const severity = num(e.severity);
  const out = {
    id: text(e.id) || Clementine.uid("log"), loggedAt: e.loggedAt, sessionDate: /^\d{4}-\d{2}-\d{2}$/.test(e.sessionDate || "") ? e.sessionDate : undefined, symbol, event: e.event,
    signalId: text(e.signalId), kind: text(e.kind), title: text(e.title), direction: e.direction === "bull" || e.direction === "bear" ? e.direction : undefined,
    severity: severity >= 1 && severity <= 3 ? severity : undefined, signalDate: text(e.signalDate), price: num(e.price),
    biasFrom: text(e.biasFrom), biasTo: text(e.biasTo), detail: text(e.detail) || "", initial: !!e.initial
  };
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  return out;
}

/* Text of an exported file -> { entries, symbols, skipped } or { error }. Accepts the whole export or a bare list of entries. */
function parseLogJson(text) {
  let data;
  try { data = JSON.parse(text); } catch (e) { return { error: "That file is not valid JSON." }; }
  const list = Array.isArray(data) ? data : data && Array.isArray(data.entries) ? data.entries : null;
  if (!list) return { error: "No log entries found in that file." };
  const entries = list.map(cleanEntry).filter(Boolean);
  const symbols = [...new Set((data && Array.isArray(data.portfolio) ? data.portfolio : []).map((s) => String(s).toUpperCase().trim()).filter((s) => SYMBOL_RE.test(s)))];
  return { entries, symbols, skipped: list.length - entries.length };
}

const logEntryKey = (e) => [e.symbol, e.event, e.signalId || "", e.loggedAt, e.sessionDate || "", e.biasTo || ""].join("|");

/* The entries of `incoming` that `existing` does not have yet (same ticker, event, signal and time count as the same entry). */
function newLogEntries(existing, incoming) {
  const have = new Set(existing.map(logEntryKey)), out = [];
  for (const e of incoming) {
    const key = logEntryKey(e);
    if (have.has(key)) continue;
    have.add(key);
    out.push(e);
  }
  return out;
}

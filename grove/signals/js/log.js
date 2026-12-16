/* Log: a record of how the signals of each ticker changed, kept so you can export it for analysis outside the app.
   Pure functions: they take plain data and return plain data. The actions decide when to call them.
   An entry is a flat row:
     { id, loggedAt, symbol, event, signalId, kind, title, direction, severity, signalDate, price, biasFrom, biasTo, detail, initial }
   event is "new" (a signal appeared), "expired" (it left its window) or "bias" (the ticker's overall lean changed).
   A snapshot remembers what was standing the last time, per ticker: { bias, signals: { id: { kind, title, direction, severity, date } } }. */

const LOG_LIMIT = 5000;                                          // oldest entries go first
const LOG_COLUMNS = ["logged_at", "symbol", "event", "signal", "signal_kind", "direction", "importance", "signal_date", "price", "bias_from", "bias_to", "detail"];

/* The signals that are standing now: each within its own window (the seen/unseen rule is about the screen, not the log). */
const standingSignals = (candles) => detectSignals(candles).filter((s) => s.age <= WINDOW_BY_SEVERITY[s.severity]);

/* What changed since `prev` (the snapshot from last time, or undefined the first time) for one ticker.
   Returns { entries, snapshot }. `now` is an ISO time. The first time, standing signals are logged as "new" with initial: true. */
function diffSignals(prev, candles, symbol, now) {
  const standing = standingSignals(candles), price = lastMove(candles).price;
  const bias = summarize(standing).label;
  const snapshot = { bias, signals: {} };
  for (const s of standing) snapshot.signals[s.id] = { kind: s.kind, title: s.title, direction: s.direction, severity: s.severity, date: s.date };

  const base = { loggedAt: now, symbol, price: Math.round(price * 100) / 100 };
  const entries = [];
  for (const s of standing) {
    if (prev && prev.signals[s.id]) continue;
    entries.push({ ...base, event: "new", signalId: s.id, kind: s.kind, title: s.title, direction: s.direction, severity: s.severity, signalDate: s.date, detail: s.what, initial: !prev });
  }
  if (prev) {
    for (const id of Object.keys(prev.signals)) {
      if (snapshot.signals[id]) continue;
      const p = prev.signals[id];
      entries.push({ ...base, event: "expired", signalId: id, kind: p.kind, title: p.title, direction: p.direction, severity: p.severity, signalDate: p.date, detail: "No longer within its window", initial: false });
    }
    if (prev.bias !== bias) entries.push({ ...base, event: "bias", biasFrom: prev.bias, biasTo: bias, detail: `Overall lean changed from ${prev.bias} to ${bias}`, initial: false });
  }
  return { entries, snapshot };
}

const csvCell = (v) => {
  const s = v == null ? "" : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/* Entries -> CSV text, oldest first, with a byte-order mark so spreadsheets read the accents and the × sign right. */
function logToCsv(entries) {
  const rows = [...entries].sort((a, b) => (a.loggedAt < b.loggedAt ? -1 : a.loggedAt > b.loggedAt ? 1 : 0)).map((e) => [
    e.loggedAt, e.symbol, e.event, e.title, e.kind, e.direction, e.severity ? IMPORTANCE[e.severity] : "", e.signalDate, e.price, e.biasFrom, e.biasTo, e.detail
  ]);
  return "\ufeff" + [LOG_COLUMNS, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

/* Entries -> JSON text with everything the app knows about each one. */
const logToJson = (entries, scope, now) => JSON.stringify({ app: "signals", exportedAt: now, scope, count: entries.length, entries }, null, 2);

/* "signals-log-NVDA-2026-12-16" or "signals-log-all-2026-12-16" (no extension). */
const logFileBase = (symbol, now) => `signals-log-${symbol ? symbol.replace(/[^A-Za-z0-9._-]/g, "_") : "all"}-${now.slice(0, 10)}`;

/* The log of one ticker, or of all (symbol is empty), newest first. */
const logFor = (entries, symbol) => entries.filter((e) => !symbol || e.symbol === symbol).sort((a, b) => (a.loggedAt < b.loggedAt ? 1 : a.loggedAt > b.loggedAt ? -1 : 0));

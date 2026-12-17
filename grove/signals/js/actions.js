/* Actions: a button's job. Only actions write to the notebook. Three groups, merged in app.js:
   stockActions (add, remove, details, select), signalActions (views, refresh, explain) and keyActions (the API key). */

const findStock = (state, id) => state.portfolio.find((x) => x.id === id);

/* "Seen" is per signal: you opened its explanation. Opening a ticker marks nothing.
   device.seen is { SYMBOL: [signal ids] }. */
function setReviewed(state, symbol, sigId, reviewed) {
  const ids = (state.device.seen[symbol] || []).filter((x) => x !== sigId);
  state.device.seen[symbol] = reviewed ? [...ids, sigId] : ids;
}

/* The log is user data (backed up and synced). Old saved data has none, so make it when it is first needed. */
function ensureLog(state) {
  if (!state.log || !Array.isArray(state.log.entries)) state.log = { entries: [], snapshots: {} };
  if (!state.log.snapshots) state.log.snapshots = {};
  return state.log;
}

/* Compare the signals standing now with the ones standing last time, and log what changed (see js/log.js).
   Call it whenever a ticker's history has been replaced. Same history, same signals: nothing is logged. */
function logSignals(state, symbol) {
  const s = state.series[symbol];
  if (!isValidSeries(s)) return;
  const log = ensureLog(state);
  const { entries, snapshot } = diffSignals(log.snapshots[symbol], s.candles, symbol, new Date().toISOString());
  log.snapshots[symbol] = snapshot;
  if (!entries.length) return;
  log.entries.push(...entries.map((e) => ({ id: Clementine.uid("log"), ...e })));
  if (log.entries.length > LOG_LIMIT) log.entries.splice(0, log.entries.length - LOG_LIMIT);
}

const stockActions = {
  "stock.new": ({ app }) => {
    Clementine.forms.fill(app.$("#stock-form"), { symbol: "" });
    app.modal.open("stock-modal");
  },
  /* The ticker joins the portfolio only once its history has loaded, so a typo never leaves a dead row behind. */
  "stock.add": async ({ app, state, form, toast }) => {
    const symbol = form.symbol.trim().toUpperCase();
    if (!SYMBOL_RE.test(symbol)) return toast("Enter a valid ticker symbol", { tone: "danger" });
    if (state.portfolio.some((o) => o.symbol === symbol)) return toast(`${symbol} is already in your portfolio`, { tone: "danger" });
    if (state.device.adding) return;
    state.device.adding = true;
    try {
      const series = await loadSeries(symbol, keysOf(state.device));
      if (state.portfolio.some((o) => o.symbol === symbol)) return;
      state.series[symbol] = series;
      const stock = { id: Clementine.uid("stock"), symbol };
      state.portfolio.push(stock);
      logSignals(state, symbol);
      app.modal.close("stock-modal");
      toast(`Added ${symbol}`);
    } catch (err) {
      console.error(`Could not add ${symbol}:`, err);
      toast(noSourceHint(state.device, `No price history found for ${symbol}.`), { tone: "danger" });
    } finally {
      state.device.adding = false;
    }
  },
  "stock.detail": ({ app, state, id, data }) => {              // a row, or a signal in the feed (which also opens its explanation)
    const stock = findStock(state, id);
    if (!stock) return;
    state.device.detailId = id;
    state.device.openSig = (data && data.sig) || "";
    if (state.device.openSig) setReviewed(state, stock.symbol, state.device.openSig, true);   // its explanation is open: you are reading it
    app.$("#detail-modal-title").textContent = `${stock.symbol}: signals`;
    app.modal.open("detail-modal");
  },
  "stock.select": ({ state, id, value }) => {
    const sel = state.device.selected.filter((x) => x !== id);
    if (value) sel.push(id);
    state.device.selected = sel;
  },
  "stock.selectAll": ({ state, value }) => { state.device.selected = value ? state.portfolio.map((o) => o.id) : []; },
  "stocks.delete": ({ state, toast }) => {                     // data-confirm already asked
    const ids = new Set(state.device.selected);
    const gone = state.portfolio.filter((o) => ids.has(o.id));
    if (!gone.length) return;
    state.portfolio = state.portfolio.filter((o) => !ids.has(o.id));
    for (const o of gone) { delete state.series[o.symbol]; delete state.device.seen[o.symbol]; if (state.log) delete state.log.snapshots[o.symbol]; }   // the log's history stays
    state.device.selected = [];
    if (gone.some((o) => o.symbol === state.device.feedStock)) state.device.feedStock = "";
    toast(`Removed ${gone.length} ticker${gone.length > 1 ? "s" : ""}`);
  }
};

const signalActions = {
  "ui.tab": ({ state, data }) => { state.device.tab = data.tab === "portfolio" ? "portfolio" : "signals"; },
  "signals.refresh": ({ app }) => fetchSeries(app, true),
  "feed.stock": ({ state, el }) => { state.device.feedStock = el.value || ""; },
  "signal.toggle": ({ state, data }) => {                      // expand or collapse a signal in the popup; expanding it counts as reading it
    const opening = state.device.openSig !== data.sig, stock = findStock(state, state.device.detailId);
    state.device.openSig = opening ? data.sig : "";
    if (opening && stock) setReviewed(state, stock.symbol, data.sig, true);
  },
  "feed.sort": ({ state, data }) => { state.device.feedSort = data.sort === "newest" ? "newest" : "importance"; },
  "feed.filter": ({ state, data }) => {
    if (FEED_FILTERS.some(([key]) => key === data.filter)) { state.device.feedFilter = data.filter; }
  },
  "log.open": ({ app, state, data }) => {                      // from the toolbar (all tickers) or a ticker's popup (that ticker)
    state.device.logSymbol = (data && data.symbol) || activeStock(state.device, state.portfolio);   // the stock picked in the feed, if any
    app.modal.close("detail-modal");
    app.modal.open("log-modal");
  },
  "log.openForStock": ({ app, state }) => {
    const stock = findStock(state, state.device.detailId);
    state.device.logSymbol = stock ? stock.symbol : "";
    app.modal.close("detail-modal");
    app.modal.open("log-modal");
  },
  "log.scope": ({ state, el }) => { state.device.logSymbol = el.value || ""; },
  "log.export": ({ state, data, toast }) => {
    const symbol = state.device.logSymbol, rows = logFor((state.log && state.log.entries) || [], symbol);
    if (!rows.length) return toast("The log is empty, nothing to export yet", { tone: "danger" });
    const now = new Date().toISOString(), json = data.format === "json", base = logFileBase(symbol, now);
    const via = json ? saveTextFile(`${base}.json`, "application/json", logToJson(rows.slice().reverse(), symbol || "all", now))
                     : saveTextFile(`${base}.csv`, "text/csv", logToCsv(rows));
    toast(via === "hub" ? "Choose where to save the log" : `Exported ${rows.length} log entr${rows.length === 1 ? "y" : "ies"}`);
  },
  "log.clear": ({ state, toast }) => {                         // data-confirm already asked
    if (!state.log) return;
    const symbol = state.device.logSymbol, before = state.log.entries.length;
    state.log.entries = state.log.entries.filter((e) => symbol && e.symbol !== symbol);
    toast(`Cleared ${before - state.log.entries.length} log entries`);
  },
  "guide.open": ({ app }) => app.modal.open("guide-modal"),
  "guide.toggle": ({ state, data }) => { state.device.guideKind = state.device.guideKind === data.kind ? "" : data.kind; }
};

/* The API keys (shown in Settings). A blank field removes that key. */
const keyActions = {
  "keys.save": ({ app, state, form, toast }) => {
    state.device.twelveKey = (form.twelvekey || "").trim();
    state.device.apiKey = (form.apikey || "").trim();
    toast("API keys saved");
    if (state.device.twelveKey || state.device.apiKey) fetchSeries(app, true);
  }
};

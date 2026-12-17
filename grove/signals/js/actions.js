/* Actions: a button's job. Only actions write to the notebook. Four groups, merged in app.js:
   stockActions (add, remove, details, select), signalActions (views, feed, popup, chart), logActions (the log, its filters,
   export and import) and keyActions (the API keys and the rules in Settings). */

const findStock = (state, id) => state.portfolio.find((x) => x.id === id);

/* "Seen" is per signal: you opened its explanation. Opening a ticker marks nothing.
   device.seen is { SYMBOL: [signal ids] }. */
function setReviewed(state, symbol, sigId, reviewed) {
  const ids = (state.device.seen[symbol] || []).filter((x) => x !== sigId);
  state.device.seen[symbol] = reviewed ? [...ids, sigId] : ids;
}

/* Forget the seen ids of signals that have left the window altogether (they can never be listed again), so the list does not
   grow for ever. */
function pruneSeen(state, symbol, candles, opts) {
  const ids = state.device.seen[symbol];
  if (!ids || !ids.length) return;
  const live = new Set(detectSignals(candles, opts).map((s) => s.id));
  const keep = ids.filter((id) => live.has(id));
  if (keep.length !== ids.length) state.device.seen[symbol] = keep;
}

/* The log is user data (backed up and synced). Old saved data has none, so make it when it is first needed.
   snapshots: what was standing per ticker last time; scorecard: the track record per ticker (js/scorecard.js). */
function ensureLog(state) {
  if (!state.log || !Array.isArray(state.log.entries)) state.log = { entries: [], snapshots: {}, scorecard: {} };
  if (!state.log.snapshots) state.log.snapshots = {};
  if (!state.log.scorecard) state.log.scorecard = {};
  return state.log;
}

/* Compare the signals standing now with the ones standing last time, and log what changed (see js/log.js), session by session.
   Also keeps the track record of the ticker with the log, and drops seen ids that can no longer matter.
   Call it whenever a ticker's history has been replaced. Same history, same signals: nothing is logged. */
function logSignals(state, symbol) {
  const s = state.series[symbol];
  if (!isValidSeries(s)) return;
  const opts = signalOpts(state), log = ensureLog(state);
  const { entries, snapshot } = diffSignals(log.snapshots[symbol], s.candles, symbol, new Date().toISOString(), opts);
  log.snapshots[symbol] = snapshot;
  log.scorecard[symbol] = { asOf: snapshot.lastSession, ...trimScore(scoreHistory(s.candles, opts)) };   // so the track record outlives the saved history
  pruneSeen(state, symbol, s.candles, opts);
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
    state.device.popupTab = "signals";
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
    for (const o of gone) {                                    // the log's entries stay; what hangs on the ticker itself goes
      delete state.series[o.symbol];
      delete state.device.seen[o.symbol];
      if (state.log) { delete state.log.snapshots[o.symbol]; if (state.log.scorecard) delete state.log.scorecard[o.symbol]; }
    }
    state.device.selected = [];
    if (gone.some((o) => o.symbol === state.device.feedStock)) state.device.feedStock = "";
    toast(`Removed ${gone.length} ticker${gone.length > 1 ? "s" : ""}`);
  }
};

const CHART_RANGES = [30, 90, 150];

/* Go to one of the sections (Signals, Portfolio, Log, Learn) and start at the top of it. */
const SECTIONS = ["signals", "portfolio", "log", "learn"];
function goTo(state, tab) {
  state.device.tab = SECTIONS.includes(tab) ? tab : "signals";
  if (typeof window !== "undefined" && window.scrollTo) { try { window.scrollTo(0, 0); } catch (e) { /* not every page can scroll */ } }
}

const signalActions = {
  "ui.tab": ({ state, data }) => { goTo(state, data.tab); },
  "learn.tab": ({ state, data }) => { state.device.learnTab = data.tab === "dictionary" ? "dictionary" : "guide"; },
  "popup.tab": ({ state, data }) => { state.device.popupTab = ["chart", "history"].includes(data.tab) ? data.tab : "signals"; },
  "signals.refresh": ({ app }) => fetchSeries(app, true),
  "feed.stock": ({ state, el }) => { state.device.feedStock = el.value || ""; },
  "signal.toggle": ({ state, data }) => {                      // expand or collapse a signal in the popup; expanding it counts as reading it
    const opening = state.device.openSig !== data.sig, stock = findStock(state, state.device.detailId);
    state.device.openSig = opening ? data.sig : "";
    if (opening && stock) setReviewed(state, stock.symbol, data.sig, true);
  },
  "feed.sort": ({ state, el }) => { state.device.feedSort = el.value === "newest" ? "newest" : "importance"; },
  "feed.filter": ({ state, data }) => {
    if (FEED_FILTERS.some(([key]) => key === data.filter)) { state.device.feedFilter = data.filter; }
  },
  "chart.range": ({ state, data }) => { const r = Number(data.range); if (CHART_RANGES.includes(r)) state.device.chartRange = r; },
  "chart.toggle": ({ state, data }) => {                       // volume, rsi, bands
    const key = { volume: "chartVol", rsi: "chartRsi", bands: "chartBands" }[data.key];
    if (key) state.device[key] = !state.device[key];
  },
  "guide.toggle": ({ state, data }) => { state.device.guideKind = state.device.guideKind === data.kind ? "" : data.kind; },
  "dict.open": ({ app, state }) => {
    state.device.learnTab = "dictionary";
    for (const id of ["term-modal", "detail-modal"]) app.modal.close(id);
    goTo(state, "learn");
  },
  "dict.search": ({ state, el }) => { state.device.dictQuery = el.value; },
  "dict.alpha": ({ state, data }) => { state.device.dictAlpha = DICT_ALPHAS.includes(data.val) ? data.val : "ALL"; },
  "dict.cat": ({ state, data }) => { state.device.dictCat = data.val; },
  "term.open": ({ app, state, data }) => {                     // a link in a text, or a card in the dictionary
    const entry = DICTIONARY.find((e) => e.id === data.term);
    if (!entry) return;
    state.device.termId = entry.id;
    app.$("#term-modal-title").textContent = entry.term;
    app.modal.open("term-modal");
  },
  "term.save": ({ state, data }) => {
    const saved = state.device.dictSaved || [];
    state.device.dictSaved = saved.includes(data.term) ? saved.filter((id) => id !== data.term) : [...saved, data.term];
  },
  /* From a signal's explanation: the same signal in the guide, open, scrolled into view. */
  "guide.show": ({ app, state, data }) => {
    if (!SIGNAL_INFO[data.kind]) return;
    state.device.guideKind = data.kind;
    state.device.learnTab = "guide";
    for (const id of ["term-modal", "detail-modal"]) app.modal.close(id);                // whatever sent you here steps aside
    state.device.tab = "learn";
    setTimeout(() => {                                                                   // once it is drawn open, bring it into view
      const card = app.$(`#learn-page [data-guide="${data.kind}"]`);
      if (card && card.scrollIntoView) card.scrollIntoView({ block: "start" });
    }, 60);
  }
};

/* The log screen: which stock, which filters, how many rows, and what to export. */
const LOG_FILTER_KEYS = { event: "logEvent", importance: "logImportance", kind: "logKind", from: "logFrom", to: "logTo", sort: "logSort" };
const LOG_PAGE = 100;

const logActions = {
  "log.openForStock": ({ app, state }) => {                    // from a stock's popup: the Log, narrowed to that stock
    const stock = findStock(state, state.device.detailId);
    state.device.logSymbol = stock ? stock.symbol : "";
    state.device.logShown = LOG_PAGE;
    app.modal.close("detail-modal");
    goTo(state, "log");
  },
  "log.scope": ({ state, el }) => { state.device.logSymbol = el.value || ""; state.device.logShown = LOG_PAGE; },
  "log.set": ({ state, data, el }) => {                        // one filter changed
    const key = LOG_FILTER_KEYS[data.key];
    if (!key) return;
    state.device[key] = el.value || "";
    state.device.logShown = LOG_PAGE;
  },
  "log.filters": ({ state }) => { state.device.logFiltersOpen = !state.device.logFiltersOpen; },
  "log.reset": ({ state }) => {
    for (const key of Object.values(LOG_FILTER_KEYS)) state.device[key] = key === "logSort" ? "newest" : "";
    state.device.logShown = LOG_PAGE;
  },
  "log.more": ({ state }) => { state.device.logShown = (state.device.logShown || LOG_PAGE) + LOG_PAGE; },
  "log.export": ({ state, data, toast }) => {                  // what the screen shows: the stock and the filters
    const f = logFilterOf(state.device), rows = filterLog((state.log && state.log.entries) || [], f);
    if (!rows.length) return toast(logIsFiltered(f) ? "No log entries match the filters, nothing to export" : "The log is empty, nothing to export yet", { tone: "danger" });
    const now = new Date().toISOString(), json = data.format === "json", base = logFileBase(f.symbol, now, logIsFiltered(f));
    const withPortfolio = !f.symbol && !logIsFiltered(f) ? state.portfolio.map((o) => o.symbol) : undefined;   // a full export can bring the portfolio back too
    const via = json ? saveTextFile(`${base}.json`, "application/json", logToJson(sortLog(rows, false), f.symbol || "all", now, withPortfolio))
                     : saveTextFile(`${base}.csv`, "text/csv", logToCsv(rows));
    toast(via === "hub" ? "Choose where to save the log" : `Exported ${rows.length} log entr${rows.length === 1 ? "y" : "ies"}`);
  },
  /* Reads an exported JSON file: adds the entries the log does not have yet, and the tickers it lists that you do not have. */
  "log.import": async ({ app, state, el, toast }) => {
    const file = el.files && el.files[0];
    el.value = "";                                             // so choosing the same file again still counts
    if (!file) return;
    const parsed = parseLogJson(await file.text());
    if (parsed.error) return toast(parsed.error, { tone: "danger" });
    const log = ensureLog(state), fresh = newLogEntries(log.entries, parsed.entries);
    log.entries.push(...fresh);
    if (log.entries.length > LOG_LIMIT) log.entries.splice(0, log.entries.length - LOG_LIMIT);
    const missing = parsed.symbols.filter((s) => !state.portfolio.some((o) => o.symbol === s));
    for (const symbol of missing) state.portfolio.push({ id: Clementine.uid("stock"), symbol });
    toast(`Imported ${fresh.length} entr${fresh.length === 1 ? "y" : "ies"}${parsed.entries.length - fresh.length ? `, ${parsed.entries.length - fresh.length} already there` : ""}${missing.length ? `, added ${missing.length} ticker${missing.length === 1 ? "" : "s"}` : ""}${parsed.skipped ? `, skipped ${parsed.skipped}` : ""}`);
    if (missing.length) fetchSeries(app, false);               // load the history of the tickers that came with the file
  },
  /* Clears what the screen shows. Clearing a whole stock (or everything) also forgets what was standing, so the log starts
     clean: the next refresh logs what is standing as new, instead of logging signals that "expired" without ever appearing. */
  "log.clear": ({ state, toast }) => {                         // data-confirm already asked
    if (!state.log) return;
    const f = logFilterOf(state.device), gone = new Set(filterLog(state.log.entries, f).map((e) => e.id));
    state.log.entries = state.log.entries.filter((e) => !gone.has(e.id));
    if (!logIsFiltered(f)) {
      if (f.symbol) delete state.log.snapshots[f.symbol]; else state.log.snapshots = {};
    }
    toast(`Cleared ${gone.size} log entr${gone.size === 1 ? "y" : "ies"}`);
  }
};

/* The API keys and the rules (shown in Settings). A blank key field removes that key. */
const RULE_KEYS = ["confirmSma", "digest"];                    // confirmSma is saved and synced (it changes the signals); digest is only how this device draws the feed

const keyActions = {
  "keys.save": ({ app, state, form, toast }) => {
    state.device.twelveKey = (form.twelvekey || "").trim();
    state.device.apiKey = (form.apikey || "").trim();
    toast("API keys saved");
    if (state.device.twelveKey || state.device.apiKey) fetchSeries(app, true);
  },
  "rules.toggle": ({ state, data, value }) => {
    if (!RULE_KEYS.includes(data.key)) return;
    if (data.key === "confirmSma") state.prefs = { ...(state.prefs || {}), confirmSma: !!value };
    else state.device.digest = !!value;
  }
};

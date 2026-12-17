/* Signals: technical-analysis signals for the stocks in your portfolio, each explained in plain words.
   Read the files in this order (see manifest.json): helpers, indicators, signals, guide, dictionary, scorecard, log, icons, quotes, components, actions, then this one.
   There are no modules: a file can only use what the files before it made. So createApp comes last.
   State:  portfolio, log and prefs (synced data), series + device (device-local: the saved price history, API keys, what you have seen).
   Price history comes from Twelve Data, Finnhub or Yahoo Finance once a day per ticker; the signals are worked
   out from that saved history, so they cost no further calls. */

Clementine.createApp({
  id: "signals",
  name: "Signals",
  shell: { version: "v1.0", logo: Clementine.html.raw('<span class="app-logo"></span>') },

  state: {
    portfolio: [],                                               // [{ id, symbol }]
    log: { entries: [], snapshots: {}, scorecard: {} },          // how the signals changed, and the track record, per ticker (synced and backed up; see js/log.js, js/scorecard.js)
    prefs: { confirmSma: false },                                // the rules that change the signals (synced, so every device agrees)
    series: {},                                                  // symbol -> { candles, fetchedAt, source } (device-local cache)
    device: {
      tab: "signals", learnTab: "guide", popupTab: "signals", apiKey: "", twelveKey: "", keyEditing: false, selected: [], loading: false, adding: false, detailId: "", openSig: "", guideKind: "", dictQuery: "", dictAlpha: "ALL", dictCat: "ALL", dictSaved: [], termId: "",
      feedFilter: "all", feedSort: "importance", feedStock: "", digest: false,
      chartRange: 150, chartVol: false, chartRsi: false, chartBands: false, 
      logSymbol: "", logEvent: "", logImportance: "", logKind: "", logFrom: "", logTo: "", logSort: "newest", logShown: 100, logFiltersOpen: false,
      seen: {}
    }
  },

  // "series" and "device" stay on this device: never synced, never in backups (the API keys are secrets).
  persist: {
    key: "signals",
    version: 1,
    ephemeral: ["series", "device"]
  },

  onStart(app) {
    app.state.device.loading = false;                            // a fetch cannot survive a reload
    app.state.device.adding = false;
    if (app.state.portfolio.length) fetchSeries(app, false);
  },

  render: {
    toolbar({ state, html }) {
      const d = state.device, opts = signalOpts(state);
      return navBar(SECTIONS.includes(d.tab) ? d.tab : "signals", { signals: portfolioFeed(state.portfolio, state.series, d.seen, opts).length, portfolio: state.portfolio.length }, html);
    },
    feed({ state, html }) {
      const d = state.device, opts = signalOpts(state);
      if ((d.tab || "signals") !== "signals") return "";
      const fetched = state.portfolio.map((o) => state.series[o.symbol]).filter(isValidSeries).map((s) => s.fetchedAt);
      const view = {
        filter: d.feedFilter, sort: d.feedSort, stock: activeStock(d, state.portfolio), symbols: state.portfolio.map((o) => o.symbol).sort(), digest: !!d.digest,
        updated: fetched.length ? Math.max(...fetched) : 0,
        scoreAll: portfolioScore(state.portfolio, state.series, state.log && state.log.scorecard, opts)
      };
      return feedView(portfolioFeed(state.portfolio, state.series, d.seen, opts), view, state.portfolio.length > 0, d.loading, html);
    },
    list({ state, html }) {
      if (state.device.tab !== "portfolio") return "";
      return portfolioPage(portfolioRows(state.portfolio, state.series, state.device.seen, signalOpts(state)), new Set(state.device.selected), state.device.loading, Date.now(), html);
    },
    detail({ state, html }) {
      const d = state.device, stock = findStock(state, d.detailId), opts = signalOpts(state);
      return stockDetail(stock, stock && state.series[stock.symbol], {
        popupTab: d.popupTab, openSig: d.openSig, seenIds: stock && d.seen[stock.symbol], opts, now: Date.now(), range: d.chartRange, vol: d.chartVol, rsi: d.chartRsi, bands: d.chartBands,
        scoreAll: portfolioScore(state.portfolio, state.series, state.log && state.log.scorecard, opts)
      }, html);
    },
    log({ state, html }) { return state.device.tab === "log" ? logView((state.log && state.log.entries) || [], state.device, state.portfolio, html) : ""; },
    learn({ state, html }) {
      return state.device.tab === "learn" ? learnView(state.device, portfolioScore(state.portfolio, state.series, state.log && state.log.scorecard, signalOpts(state)), html) : "";
    },
    term({ state, html }) { return termView(state.device.termId, state.device, html); }
  },

  actions: Object.assign({}, stockActions, signalActions, logActions, keyActions),

  settings: ({ state, html }) => html`${keySettings(state.device, html)}${ruleSettings(state, html)}`
});

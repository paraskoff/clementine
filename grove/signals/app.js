/* Signals: technical-analysis signals for the stocks in your portfolio, each explained in plain words.
   Read the files in this order (see manifest.json): helpers, indicators, signals, icons, quotes, components, actions, then this one.
   There are no modules: a file can only use what the files before it made. So createApp comes last.
   State:  portfolio (synced data), series + device (device-local: the saved price history, API key, what you have seen).
   Price history comes from Yahoo Finance (or Finnhub, with a paid key) once a day per ticker; the signals are worked
   out from that saved history, so they cost no further calls. */

Clementine.createApp({
  id: "signals",
  name: "Signals",
  shell: { version: "v1.0", logo: Clementine.html.raw('<span class="app-logo"></span>') },

  state: {
    portfolio: [],                                               // [{ id, symbol }]
    log: { entries: [], snapshots: {} },                         // how the signals changed, per ticker (synced and backed up; see js/log.js)
    series: {},                                                  // symbol -> { candles, fetchedAt, source } (device-local cache)
    device: { tab: "signals", apiKey: "", twelveKey: "", keyEditing: false, selected: [], loading: false, adding: false, detailId: "", openSig: "", guideKind: "", feedFilter: "all", feedSort: "importance", feedStock: "", logSymbol: "", seen: {} }
  },

  // "series" and "device" stay on this device: never synced, never in backups (the API key is a secret).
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
      const d = state.device, n = d.selected.filter((id) => state.portfolio.some((o) => o.id === id)).length;
      const counts = { signals: portfolioFeed(state.portfolio, state.series, d.seen).length, portfolio: state.portfolio.length };
      return toolbarBar(d.tab || "signals", counts, n, d.loading, html);
    },
    feed({ state, html }) {
      const d = state.device;
      if ((d.tab || "signals") !== "signals") return "";
      return feedView(portfolioFeed(state.portfolio, state.series, d.seen), { filter: d.feedFilter, sort: d.feedSort, stock: activeStock(d, state.portfolio), symbols: state.portfolio.map((o) => o.symbol).sort() }, state.portfolio.length > 0, d.loading, html);
    },
    list({ state, html }) {
      if (state.device.tab !== "portfolio") return "";
      if (!state.portfolio.length) return emptyPortfolio(html);
      return stocksTable(portfolioRows(state.portfolio, state.series, state.device.seen), new Set(state.device.selected), state.device.loading, html);
    },
    detail({ state, html }) {
      const stock = findStock(state, state.device.detailId);
      return stockDetail(stock, stock && state.series[stock.symbol], state.device.openSig, stock && state.device.seen[stock.symbol], html);
    },
    log({ state, html }) { return logView((state.log && state.log.entries) || [], state.device.logSymbol, state.portfolio, html); },
    guide({ state, html }) { return guideView(state.device.guideKind, html); }
  },

  actions: Object.assign({}, stockActions, signalActions, keyActions),

  settings: ({ state, html }) => keySettings(state.device, html)
});

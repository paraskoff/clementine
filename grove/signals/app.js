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
    series: {},                                                  // symbol -> { candles, fetchedAt, source } (device-local cache)
    device: { apiKey: "", twelveKey: "", keyEditing: false, selected: [], loading: false, adding: false, detailId: "", openSig: "", guideKind: "", seen: {} }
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
      const n = state.device.selected.filter((id) => state.portfolio.some((o) => o.id === id)).length;
      return toolbarBar(n, state.device.loading, html);
    },
    feed({ state, html }) {
      return feedView(portfolioFeed(state.portfolio, state.series, state.device.seen), state.portfolio.length > 0, state.device.loading, html);
    },
    list({ state, html }) {
      if (!state.portfolio.length) return emptyPortfolio(html);
      return stocksTable(portfolioRows(state.portfolio, state.series), new Set(state.device.selected), state.device.loading, html);
    },
    detail({ state, html }) {
      const stock = findStock(state, state.device.detailId);
      return stockDetail(stock, stock && state.series[stock.symbol], state.device.openSig, html);
    },
    guide({ state, html }) { return guideView(state.device.guideKind, html); }
  },

  actions: Object.assign({}, stockActions, signalActions, keyActions),

  settings: ({ state, html }) => keySettings(state.device, html)
});

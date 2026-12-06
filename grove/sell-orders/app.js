/* Sell Orders: track how close each stock is to its "sell at" price.
   Read the files in this order (see manifest.json): helpers, icons, quotes, components, actions, then this one.
   There are no modules: a file can only use what the files before it made. So createApp comes last.
   State:  orders (synced data), quotes + device (device-local: price cache, API key, selection).
   Take profit, stop loss and entry price give each order its risk and reward (see the detail popup).
   Quotes come from Finnhub (needs a free API key, set in Settings) with a Yahoo Finance fallback. */

Clementine.createApp({
  id: "orders",
  name: "Sell Orders",
  shell: { version: "v1.1", logo: Clementine.html.raw('<span class="app-logo"></span>') },

  state: {
    orders: [],                                                  // [{ id, symbol, sellPrice (take profit), entryPrice?, stopPrice? }]
    quotes: {},                                                  // symbol -> quote (device-local cache)
    device: { apiKey: "", keyEditing: false, selected: [], loading: false, detailId: "", buysId: "", draftStop: null }
  },

  // "quotes" and "device" stay on this device: never synced, never in backups (the API key is a secret).
  persist: {
    key: "tickers",                                              // the key the original single-file page used
    version: 1,
    ephemeral: ["quotes", "device"],
    // Adopt data saved by the original page: a raw array under "tickers", plus "apiCache" and "finnhubKey".
    migrate(old) {
      const read = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
      const orders = normalizeOrders(Array.isArray(old) ? old : old && old.orders);
      if (!Array.isArray(old)) return { ...old, orders };
      let quotes = {};
      try { quotes = JSON.parse(read("apiCache") || "{}") || {}; } catch (e) { /* ignore */ }
      return { orders, quotes, device: { apiKey: read("finnhubKey") || "", keyEditing: false, selected: [], loading: false, detailId: "", buysId: "", draftStop: null } };
    }
  },

  onStart(app) {
    app.state.device.loading = false;                            // a fetch cannot survive a reload
    if (app.state.orders.length) fetchQuotes(app, false);
  },

  render: {
    toolbar({ state, html }) {
      const n = state.device.selected.filter((id) => state.orders.some((o) => o.id === id)).length;
      return toolbarBar(n, state.device.loading, html);
    },
    detail({ state, html }) {
      const o = state.orders.find((x) => x.id === state.device.detailId);
      return orderDetail(o, o && state.quotes[o.symbol], state.device.draftStop, html);
    },
    buys({ state, html }) {
      const o = state.orders.find((x) => x.id === state.device.buysId);
      return buysView(o, o && state.quotes[o.symbol], html);
    },
    list({ state, html }) {
      const rows = sortedOrders(state);
      if (!rows.length) return emptyOrders(html);
      return ordersTable(rows, state.quotes, new Set(state.device.selected), state.device.loading, html);
    }
  },

  actions: Object.assign({}, orderActions, keyActions),

  settings: ({ state, html }) => keySettings(state.device, html)
});

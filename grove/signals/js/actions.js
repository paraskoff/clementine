/* Actions: a button's job. Only actions write to the notebook. Three groups, merged in app.js:
   stockActions (add, remove, details, select), signalActions (refresh, explain, mark as seen) and keyActions (the API key). */

const findStock = (state, id) => state.portfolio.find((x) => x.id === id);

/* Remember that you have seen the signals of a ticker as they are now, so the feed stops calling them new. */
function markSeen(state, stock) {
  const s = state.series[stock.symbol];
  if (isValidSeries(s)) state.device.seen[stock.symbol] = detectSignals(s.candles).map((x) => x.id);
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
      markSeen(state, stock);                                  // what is already on the chart is not news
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
    markSeen(state, stock);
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
    for (const o of gone) { delete state.series[o.symbol]; delete state.device.seen[o.symbol]; }
    state.device.selected = [];
    toast(`Removed ${gone.length} ticker${gone.length > 1 ? "s" : ""}`);
  }
};

const signalActions = {
  "signals.refresh": ({ app }) => fetchSeries(app, true),
  "signals.seenAll": ({ state }) => { for (const o of state.portfolio) markSeen(state, o); },
  "signal.toggle": ({ state, data }) => { state.device.openSig = state.device.openSig === data.sig ? "" : data.sig; },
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

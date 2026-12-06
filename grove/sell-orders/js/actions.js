/* Actions: a button's job. Only actions write to the notebook. Three groups, merged in app.js:
   orderActions (add, edit, details, select, delete, refresh), keyActions (the API key). */

/* The buy fields of the form: shown when the order has at most one buy. With several, the popup edits them. */
function showBuyFields(app, on, label) {
  app.$("#buy-fields").hidden = !on;
  app.$("#buys-hint").hidden = on;
  app.$("#order-entry-label").firstChild.textContent = label || "Buy price ($) ";
}
const blank = (v) => String(v ?? "").trim() === "";

const orderActions = {
  "order.new": ({ app }) => {
    Clementine.forms.fill(app.$("#order-form"), { id: "", symbol: "", entryPrice: "", shares: "", stopPrice: "", sellPrice: "" });
    app.$("#order-symbol").readOnly = false;
    showBuyFields(app, true);
    app.$("#order-modal-title").textContent = "Add Sell Order";
    app.modal.open("order-modal");
  },
  "order.edit": ({ app, state, id }) => {                      // from a row, or from the popup (which has no id)
    const o = state.orders.find((x) => x.id === (id || state.device.detailId));
    if (!o) return;
    const lots = lotsOf(o), one = lots.length <= 1, lot = lots[0] || {};
    Clementine.forms.fill(app.$("#order-form"), { id: o.id, symbol: o.symbol, entryPrice: one ? lot.price || "" : "", shares: one ? lot.shares || "" : "", stopPrice: o.stopPrice || "", sellPrice: o.sellPrice });
    app.$("#order-symbol").readOnly = true;                    // the price levels are what you edit
    showBuyFields(app, one);
    app.$("#order-modal-title").textContent = `Edit ${o.symbol}`;
    app.modal.close("detail-modal");
    app.modal.open("order-modal");
  },
  "order.buys": ({ app, state, id }) => {                      // the "×3" pill of a row, or the toolbar button for the one selected ticker
    const sel = id ? [id] : state.device.selected.filter((x) => state.orders.some((o) => o.id === x));
    if (sel.length !== 1 || !state.orders.some((o) => o.id === sel[0])) return;
    state.device.buysId = sel[0];
    app.$("#buys-modal-title").textContent = `${state.orders.find((o) => o.id === sel[0]).symbol}: your buys`;
    app.modal.open("buys-modal");
  },
  "order.addBuy": ({ app, state }) => {                        // from the buys popup: the same form, one more buy for this ticker
    const o = state.orders.find((x) => x.id === state.device.buysId);
    if (!o) return;
    Clementine.forms.fill(app.$("#order-form"), { id: "", symbol: o.symbol, entryPrice: "", shares: "", stopPrice: o.stopPrice || "", sellPrice: o.sellPrice });
    app.$("#order-symbol").readOnly = true;
    showBuyFields(app, true, "Price of this buy ($) ");
    app.$("#order-modal-title").textContent = `Add a buy to ${o.symbol}`;
    app.modal.close("buys-modal");
    app.modal.open("order-modal");
  },
  "order.removeLot": ({ state, data, toast }) => {
    const o = state.orders.find((x) => x.id === state.device.buysId), lots = o ? [...lotsOf(o)] : [];
    const i = Number(data.index);
    if (lots.length < 2 || !(i >= 0 && i < lots.length)) return;
    lots.splice(i, 1);
    const avg = averageCost(lots).avg, problem = validateLevels(avg, o.stopPrice, o.sellPrice);
    if (problem) return toast(`Cannot remove that buy: the average would be $${avg.toFixed(2)}. ${problem}`, { tone: "danger" });
    o.lots = lots;
    o.entryPrice = avg;
    state.device.draftStop = null;
    toast(`Removed a buy. Average cost is now $${avg.toFixed(2)}`);
  },
  "order.detail": ({ app, state, id }) => {
    if (!state.orders.some((x) => x.id === id)) return;
    state.device.detailId = id;
    state.device.draftStop = null;                             // a fresh popup starts at the saved stop
    app.$("#detail-modal-title").textContent = `${state.orders.find((x) => x.id === id).symbol}: risk & reward`;
    app.modal.open("detail-modal");
  },
  "order.draftStop": ({ state, el, toast }) => {               // slider moved or value typed: try a stop, nothing is saved yet
    const o = state.orders.find((x) => x.id === state.device.detailId);
    const v = Math.round(parseFloat(el.value) * 100) / 100;
    const entry = o && (o.entryPrice || (state.quotes[o.symbol] || {}).currentPrice);
    if (!(v > 0)) return;
    if (entry && !(v < entry)) {
      toast("Stop loss must be below the entry price", { tone: "danger" });
      el.value = (state.device.draftStop ?? (o && o.stopPrice) ?? "");
      return;
    }
    state.device.draftStop = v;
  },
  "order.resetStop": ({ state }) => { state.device.draftStop = null; },
  "order.applyStop": ({ state, toast }) => {
    const o = state.orders.find((x) => x.id === state.device.detailId), v = state.device.draftStop;
    if (!o || !(v > 0)) return;
    const entry = o.entryPrice || (state.quotes[o.symbol] || {}).currentPrice;
    const problem = validateLevels(entry, v, o.sellPrice);
    if (problem) return toast(problem, { tone: "danger" });
    o.stopPrice = v;
    state.device.draftStop = null;
    toast(`${o.symbol} stop loss set to $${v.toFixed(2)}`);
  },
  "order.save": ({ app, state, form, toast }) => {
    const symbol = form.symbol.trim().toUpperCase(), sellPrice = parseFloat(form.sellPrice);
    let stopPrice = blank(form.stopPrice) ? null : parseFloat(form.stopPrice);
    if (!symbol || !SYMBOL_RE.test(symbol)) return toast("Enter a valid ticker symbol", { tone: "danger" });

    const existing = form.id ? state.orders.find((o) => o.id === form.id) : state.orders.find((o) => o.symbol === symbol);
    const adding = !!existing && !form.id;                     // a ticker we already have: this is one more buy
    let lots;
    if (existing && form.id && lotsOf(existing).length > 1) lots = lotsOf(existing);   // several buys: edited in the popup
    else {
      const price = parseFloat(form.entryPrice), shares = blank(form.shares) ? null : parseFloat(form.shares);
      if (!(price > 0)) return toast("Enter a valid buy price above 0", { tone: "danger" });
      if (shares !== null && !(shares > 0)) return toast("Shares must be above 0", { tone: "danger" });
      const lot = shares ? { price, shares } : { price };
      lots = adding ? [...lotsOf(existing), lot] : [lot];
    }
    if (adding && stopPrice === null) stopPrice = existing.stopPrice ?? null;      // a blank stop keeps the one you have
    const entryPrice = averageCost(lots).avg;
    const problem = validateLevels(entryPrice, stopPrice, sellPrice);
    if (problem) return toast(problem, { tone: "danger" });

    if (existing) {
      Object.assign(existing, { lots, entryPrice, sellPrice });
      if (stopPrice) existing.stopPrice = stopPrice; else delete existing.stopPrice;
      toast(adding ? `Added a buy to ${symbol}. Average cost $${entryPrice.toFixed(2)}` : `Updated ${symbol}`);
    } else {
      state.orders.push({ id: Clementine.uid("order"), symbol, lots, entryPrice, sellPrice, ...(stopPrice ? { stopPrice } : {}) });
      toast(`Added ${symbol}`);
    }
    state.device.draftStop = null;
    app.modal.close("order-modal");
    fetchQuotes(app, false);
  },
  "order.select": ({ state, id, value }) => {
    const sel = state.device.selected.filter((x) => x !== id);
    if (value) sel.push(id);
    state.device.selected = sel;
  },
  "order.selectAll": ({ state, value }) => { state.device.selected = value ? state.orders.map((o) => o.id) : []; },
  "orders.delete": ({ state, toast }) => {                     // data-confirm already asked
    const ids = new Set(state.device.selected);
    const count = state.orders.filter((o) => ids.has(o.id)).length;
    if (!count) return;
    state.orders = state.orders.filter((o) => !ids.has(o.id));
    state.device.selected = [];
    toast(`Deleted ${count} order${count > 1 ? "s" : ""}`);
  },
  "orders.refresh": ({ app }) => fetchQuotes(app, true)
};

/* Finnhub API key (shown in Settings) */
const keyActions = {
  "key.save": ({ app, state, form, toast }) => {
    const key = (form.apikey || "").trim();
    if (!key) return toast("Enter a Finnhub API key", { tone: "danger" });
    state.device.apiKey = key;
    state.device.keyEditing = false;
    toast("Finnhub API key saved");
    fetchQuotes(app, true);
  },
  "key.change": ({ state }) => { state.device.keyEditing = true; },
  "key.cancel": ({ state }) => { state.device.keyEditing = false; },
  "key.remove": ({ state, toast }) => { state.device.apiKey = ""; state.device.keyEditing = false; toast("API key removed"); }
};

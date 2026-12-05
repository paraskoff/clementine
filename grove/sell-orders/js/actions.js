/* Actions: a button's job. Only actions write to the notebook. Three groups, merged in app.js:
   orderActions (add, edit, select, delete), fileActions (refresh, export, import), keyActions (the API key). */

const orderActions = {
  "order.new": ({ app }) => {
    Clementine.forms.fill(app.$("#order-form"), { id: "", symbol: "", sellPrice: "" });
    app.$("#order-symbol").readOnly = false;
    app.$("#order-modal-title").textContent = "Add Sell Order";
    app.modal.open("order-modal");
  },
  "order.edit": ({ app, state, id }) => {
    const o = state.orders.find((x) => x.id === id);
    if (!o) return;
    Clementine.forms.fill(app.$("#order-form"), { id: o.id, symbol: o.symbol, sellPrice: o.sellPrice });
    app.$("#order-symbol").readOnly = true;                    // the price is what you edit
    app.$("#order-modal-title").textContent = `Edit ${o.symbol}`;
    app.modal.open("order-modal");
  },
  "order.save": ({ app, state, form, formEl, toast }) => {
    const symbol = form.symbol.trim().toUpperCase(), sellPrice = parseFloat(form.sellPrice);
    if (!symbol || !SYMBOL_RE.test(symbol)) return toast("Enter a valid ticker symbol", { tone: "danger" });
    if (!(sellPrice > 0)) return toast("Enter a valid sell-at price above 0", { tone: "danger" });

    const existing = form.id ? state.orders.find((o) => o.id === form.id) : state.orders.find((o) => o.symbol === symbol);
    if (existing) {
      existing.sellPrice = sellPrice;
      toast(form.id ? `Updated ${symbol} to $${sellPrice.toFixed(2)}` : `Updated ${symbol} target to $${sellPrice.toFixed(2)}`);
    } else {
      state.orders.push({ id: Clementine.uid("order"), symbol, sellPrice });
      toast(`Added ${symbol}`);
    }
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
  }
};

const fileActions = {
  "orders.refresh": ({ app }) => fetchQuotes(app, true),
  "orders.export": ({ state, toast }) => {
    if (!state.orders.length) return toast("No sell orders to export", { tone: "danger" });
    const payload = state.orders.map(({ symbol, sellPrice }) => ({ symbol, sellPrice }));
    saveJson(`sell-orders-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(payload, null, 2));
    toast("Exported sell orders JSON");
  },
  "orders.pick": ({ app }) => app.$("#import-file").click(),
  "orders.import": async ({ app, state, el, toast }) => {
    const file = el.files && el.files[0];
    if (!file) return;
    let items;
    try { items = normalizeOrders(JSON.parse(await file.text())); }
    catch (e) { el.value = ""; return toast("Invalid JSON file", { tone: "danger" }); }
    el.value = "";
    if (!items.length) return toast("No valid entries found in JSON", { tone: "danger" });
    items.forEach((imp) => {
      const existing = state.orders.find((o) => o.symbol === imp.symbol);
      if (existing) existing.sellPrice = imp.sellPrice;
      else state.orders.push(imp);
    });
    toast(`Imported ${items.length} order${items.length > 1 ? "s" : ""}`);
    fetchQuotes(app, false);
  }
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

// Run:  ./build.sh grove/sell-orders --tests && ./sour/sour.sh --headless out/sell-orders.test.html
function startOrders() {
  fakeStorage();
  const app = Clementine.lastApp;
  app.start(mount(""));
  Sour.cleanup(app.destroy);
  Sour.cleanup(Clementine.toast.clear);
  Sour.cleanup(Clementine.modal.closeAll);
  return app;
}
const quote = (c, dp, lo, hi) => ({ currentPrice: c, dp, low52: lo, high52: hi, timestamp: Date.now() });
const symbols = (app) => app.$$(".ticker-link").map((n) => n.textContent);

describe("orders", () => {
  it("shows an empty state", () => {
    const app = startOrders();
    expect(app.$(".cl-empty").textContent).toContain("No active sell orders");
    expect(app.$('[data-action="orders.delete"]').disabled).toBe(true);
  });

  it("adds an order through the modal and updates an existing symbol", async () => {
    fakeFetch({});                                   // every request fails: quotes end up as errors
    const app = startOrders();
    click(app.$('[data-action="order.new"]'));
    type(app.$("#order-symbol"), "msft");
    type(app.$("#order-entry"), "500");
    type(app.$("#order-stop"), "470");
    type(app.$("#order-sell"), "600");
    submit(app.$("#order-form"));
    await tick();
    expect(app.state.orders.map((o) => [o.symbol, o.entryPrice, o.stopPrice, o.sellPrice])).toEqual([["MSFT", 500, 470, 600]]);

    click(app.$('[data-action="order.new"]'));
    type(app.$("#order-symbol"), "MSFT");
    type(app.$("#order-entry"), "500");
    type(app.$("#order-sell"), "650");
    submit(app.$("#order-form"));
    await tick();
    expect(app.state.orders).toHaveLength(1);
    expect(app.state.orders[0].sellPrice).toBe(650);
    expect(app.state.orders[0].stopPrice).toBe(470);          // a blank stop keeps the one you have
  });

  it("adds more buys to the same ticker and averages them by shares", async () => {
    fakeFetch({});
    const app = startOrders();
    const buy = async (price, shares) => {
      click(app.$('[data-action="order.new"]'));
      type(app.$("#order-symbol"), "VWCE");
      type(app.$("#order-entry"), price);
      type(app.$("#order-shares"), shares);
      type(app.$("#order-stop"), "");
      type(app.$("#order-sell"), "100");
      submit(app.$("#order-form"));
      await tick();
    };
    await buy("50", "10");
    await buy("70", "30");
    expect(app.state.orders).toHaveLength(1);
    expect(app.state.orders[0].lots).toEqual([{ price: 50, shares: 10 }, { price: 70, shares: 30 }]);
    expect(app.state.orders[0].entryPrice).toBe(65);                  // (500 + 2100) / 40
  });

  it("shows the position, lists the buys and removes one", async () => {
    const app = startOrders();
    app.state.orders.push({ id: "a", symbol: "ETF", lots: [{ price: 50, shares: 10 }, { price: 70, shares: 10 }], entryPrice: 60, stopPrice: 50, sellPrice: 90 });
    app.state.quotes.ETF = quote(65, 1, 40, 80);
    await tick();
    expect(app.$('[data-action="order.buys"]').disabled).toBe(true);   // nothing selected yet
    click(app.$(".ticker-link"));
    await tick();
    const risk = app.$('[data-region="detail"]').textContent;
    expect(risk).toContain("average cost $60.00");
    expect(risk).toContain("lose $200");                              // (60 - 50) x 20
    expect(risk).toContain("gain $600");                              // (90 - 60) x 20
    expect(risk).not.toContain("Your buys");                          // the buys live in their own popup
    click(app.$('[data-action="order.select"]'));
    await tick();
    expect(app.$('[data-action="order.buys"]').disabled).toBe(false);
    click(app.$('[data-action="order.buys"]'));
    await tick();
    const text = () => app.$('[data-region="buys"]').textContent;
    expect(text()).toContain("Average cost $60.00");
    expect(text()).toContain("20 shares, $1,200.00 invested, worth $1,300.00 now");
    expect(app.$$(".lots-list li")).toHaveLength(2);
    click(app.$$('[data-action="order.removeLot"]')[1]);              // drop the $70 buy: the average would be $50, not above the $50 stop
    await tick();
    expect(app.state.orders[0].lots).toHaveLength(2);                 // refused
    click(app.$$('[data-action="order.removeLot"]')[0]);              // drop the $50 buy: the average becomes $70, between stop and target
    await tick();
    expect(app.state.orders[0].lots).toEqual([{ price: 70, shares: 10 }]);
    expect(app.state.orders[0].entryPrice).toBe(70);
    expect(app.$$('[data-action="order.removeLot"]')).toHaveLength(0); // the last buy cannot be removed
  });

  it("add a buy from the popup keeps the symbol and the levels", async () => {
    fakeFetch({});
    const app = startOrders();
    app.state.orders.push({ id: "a", symbol: "ETF", lots: [{ price: 50 }], entryPrice: 50, stopPrice: 40, sellPrice: 90 });
    app.state.quotes.ETF = quote(65, 1, 40, 80);
    await tick();
    click(app.$('[data-action="order.select"]'));
    await tick();
    click(app.$('[data-action="order.buys"]'));
    await tick();
    click(app.$('[data-action="order.addBuy"]'));
    await tick();
    expect(app.$("#order-symbol").value).toBe("ETF");
    expect(app.$("#order-sell").value).toBe("90");
    type(app.$("#order-entry"), "60");
    submit(app.$("#order-form"));
    await tick();
    expect(app.state.orders[0].entryPrice).toBe(55);
    expect(app.state.orders[0].stopPrice).toBe(40);
  });

  it("shows the risk-to-reward ratio under the ticker, only when there is a stop loss", async () => {
    const app = startOrders();
    app.state.orders.push({ id: "a", symbol: "AAA", entryPrice: 100, stopPrice: 90, sellPrice: 130 }, { id: "b", symbol: "BBB", entryPrice: 100, sellPrice: 130 });
    await tick();
    const chips = app.$$(".rr-chip");
    expect(chips).toHaveLength(1);
    expect(chips[0].textContent).toBe("R:R 1:3.0");
    expect(chips[0].className).toContain("is-up");
  });

  it("marks an order built from several buys with a pill that opens them", async () => {
    const app = startOrders();
    app.state.orders.push({ id: "a", symbol: "ETF", lots: [{ price: 50 }, { price: 60 }], entryPrice: 55, sellPrice: 90 }, { id: "b", symbol: "ONE", entryPrice: 10, sellPrice: 20 });
    await tick();
    const pills = app.$$(".buys-pill");
    expect(pills).toHaveLength(1);                                    // only the order with more than one buy
    expect(pills[0].textContent).toBe("×2");
    click(pills[0]);
    await tick();
    expect(app.$$(".lots-list li")).toHaveLength(2);
    expect(app.$("#buys-modal-title").textContent).toContain("ETF");
  });

  it("rejects levels in the wrong order", async () => {
    const app = startOrders();
    const add = async (entry, stop, tp) => {
      click(app.$('[data-action="order.new"]'));
      type(app.$("#order-symbol"), "AAA");
      type(app.$("#order-entry"), entry);
      type(app.$("#order-stop"), stop);
      type(app.$("#order-sell"), tp);
      submit(app.$("#order-form"));
      await tick();
    };
    await add("100", "110", "120");                  // stop above entry
    await add("100", "90", "95");                    // target below entry
    expect(app.state.orders).toHaveLength(0);
  });

  it("has no import or export buttons", () => {
    const app = startOrders();
    expect(app.$('[data-action="orders.export"]')).toBe(null);
    expect(app.$('[data-action="orders.pick"]')).toBe(null);
  });

  it("opens a risk and reward popup from the ticker", async () => {
    const app = startOrders();
    app.state.orders.push({ id: "a", symbol: "AAA", entryPrice: 100, stopPrice: 90, sellPrice: 130 });
    app.state.quotes.AAA = quote(105, 1, 80, 140);
    await tick();
    click(app.$(".ticker-link"));
    await tick();
    const text = app.$('[data-region="detail"]').textContent;
    expect(text).toContain("1 : 3.00");
    expect(text).toContain("Healthy");
  });

  it("readjusts the stop loss with the slider and saves it on Apply", async () => {
    const app = startOrders();
    app.state.orders.push({ id: "a", symbol: "AAA", entryPrice: 100, stopPrice: 90, sellPrice: 130 });
    app.state.quotes.AAA = quote(105, 1, 80, 140);
    await tick();
    click(app.$(".ticker-link"));
    await tick();
    const slider = app.$("#stop-slider");
    expect([slider.min, slider.max]).toEqual(["80", "99.99"]);
    expect(app.$('[data-action="order.applyStop"]')).toBe(null);   // unchanged: nothing to apply
    change(slider, "95");
    await tick();
    expect(app.$('[data-region="detail"]').textContent).toContain("1 : 6.00");   // risk 5, reward 30: previewed, not saved
    expect(app.state.orders[0].stopPrice).toBe(90);
    click(app.$('[data-action="order.applyStop"]'));
    await tick();
    expect(app.state.orders[0].stopPrice).toBe(95);
  });

  it("takes a typed stop loss, even one under the slider range, and refuses one above the entry", async () => {
    const app = startOrders();
    app.state.orders.push({ id: "a", symbol: "AAA", entryPrice: 100, stopPrice: 90, sellPrice: 130 });
    app.state.quotes.AAA = quote(105, 1, 80, 140);
    await tick();
    click(app.$(".ticker-link"));
    await tick();
    change(app.$("#stop-input"), "60");
    await tick();
    expect(app.state.device.draftStop).toBe(60);
    expect(app.$('[data-region="detail"]').textContent).toContain("1 : 0.75");
    change(app.$("#stop-input"), "120");
    await tick();
    expect(app.state.device.draftStop).toBe(60);               // refused: the draft is unchanged
  });

  it("shows large distances as a multiple and warns about a stop above the price", async () => {
    const app = startOrders();
    app.state.orders.push({ id: "a", symbol: "EVH", entryPrice: 28, sellPrice: 33 });
    app.state.quotes.EVH = quote(4, 0, 3, 20);
    await tick();
    expect(app.$$("tbody tr")[0].querySelectorAll("td")[3].textContent).toContain("8.3× to TP");
    click(app.$(".ticker-link"));
    await tick();
    const text = app.$('[data-region="detail"]').textContent;
    expect(text).toContain("-85.7% from your entry");
    expect(text).toContain("trigger straight away");
    expect(text).toContain("$25.50");
  });

  it("measures an order without a stop loss from reward only", async () => {
    const app = startOrders();
    app.state.orders.push({ id: "a", symbol: "AAA", sellPrice: 130 });
    app.state.quotes.AAA = quote(100, 0, 80, 140);
    await tick();
    click(app.$(".ticker-link"));
    await tick();
    expect(app.$('[data-region="detail"]').textContent).toContain("Add a stop loss");
  });

  it("rejects an invalid symbol", async () => {
    const app = startOrders();
    click(app.$('[data-action="order.new"]'));
    type(app.$("#order-symbol"), "bad symbol!");
    type(app.$("#order-entry"), "5");
    type(app.$("#order-sell"), "10");
    submit(app.$("#order-form"));
    await tick();
    expect(app.state.orders).toHaveLength(0);
  });

  it("sorts by closeness to target, unknown quotes last, and shows the progress to it", async () => {
    const app = startOrders();
    app.state.orders.push({ id: "a", symbol: "AAA", sellPrice: 100 }, { id: "b", symbol: "BBB", sellPrice: 100 }, { id: "c", symbol: "CCC", sellPrice: 100 });
    app.state.quotes.AAA = quote(50, 0, 40, 60);     // -50%
    app.state.quotes.BBB = quote(99, 1, 80, 120);    // -1%
    await tick();
    expect(symbols(app)).toEqual(["BBB", "AAA", "CCC"]);
    const cells = app.$$("tbody tr")[0].querySelectorAll("td");
    expect(cells[3].textContent).toContain("1.0% to TP");
  });

  it("shows the distance to the stop loss when the price is nearer to it", async () => {
    const app = startOrders();
    app.state.orders.push({ id: "a", symbol: "AAA", entryPrice: 100, stopPrice: 90, sellPrice: 130 });
    app.state.quotes.AAA = quote(92, -1, 80, 140);
    await tick();
    const cell = app.$$("tbody tr")[0].querySelectorAll("td")[3];
    expect(cell.textContent).toContain("to SL");
    expect(cell.innerHTML).toContain("is-down");
  });

  it("selects rows and deletes them after confirmation", async () => {
    const app = startOrders();
    app.state.orders.push({ id: "a", symbol: "AAA", sellPrice: 100 }, { id: "b", symbol: "BBB", sellPrice: 100 });
    await tick();
    click(app.$$('[data-action="order.select"]')[0]);
    await tick();
    expect(app.$('[data-action="orders.delete"]').disabled).toBe(false);
    click(app.$('[data-action="order.selectAll"]'));
    await tick();
    expect(app.state.device.selected).toHaveLength(2);
    click(app.$('[data-action="orders.delete"]'));
    await tick();
    const ok = Sour.$$("button").filter((b) => /^delete$/i.test(b.textContent.trim())).pop();
    click(ok);
    await tick();
    expect(app.state.orders).toHaveLength(0);
  });

  it("adopts data saved by the original single-file page", () => {
    fakeStorage();
    localStorage.setItem("tickers", JSON.stringify([{ symbol: "aapl", targetPrice: 250 }, { symbol: "", sellPrice: 1 }]));
    localStorage.setItem("finnhubKey", "KEY123");
    const app = Clementine.lastApp;
    app.start(mount(""));
    Sour.cleanup(app.destroy);
    expect(app.state.orders.map((o) => [o.symbol, o.sellPrice])).toEqual([["AAPL", 250]]);
    expect(app.state.device.apiKey).toBe("KEY123");
  });

  it("keeps the API key out of backups", () => {
    const app = startOrders();
    app.state.device.apiKey = "SECRET";
    expect(JSON.stringify(app.snapshot())).not.toContain("SECRET");
  });
});

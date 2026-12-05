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
    type(app.$("#order-sell"), "600");
    submit(app.$("#order-form"));
    await tick();
    expect(app.state.orders.map((o) => [o.symbol, o.sellPrice])).toEqual([["MSFT", 600]]);

    click(app.$('[data-action="order.new"]'));
    type(app.$("#order-symbol"), "MSFT");
    type(app.$("#order-sell"), "650");
    submit(app.$("#order-form"));
    await tick();
    expect(app.state.orders).toHaveLength(1);
    expect(app.state.orders[0].sellPrice).toBe(650);
  });

  it("rejects an invalid symbol", async () => {
    const app = startOrders();
    click(app.$('[data-action="order.new"]'));
    type(app.$("#order-symbol"), "bad symbol!");
    type(app.$("#order-sell"), "10");
    submit(app.$("#order-form"));
    await tick();
    expect(app.state.orders).toHaveLength(0);
  });

  it("sorts by closeness to target, unknown quotes last, and shows signed deviation", async () => {
    const app = startOrders();
    app.state.orders.push({ id: "a", symbol: "AAA", sellPrice: 100 }, { id: "b", symbol: "BBB", sellPrice: 100 }, { id: "c", symbol: "CCC", sellPrice: 100 });
    app.state.quotes.AAA = quote(50, 0, 40, 60);     // -50%
    app.state.quotes.BBB = quote(99, 1, 80, 120);    // -1%
    await tick();
    expect(symbols(app)).toEqual(["BBB", "AAA", "CCC"]);
    const cells = app.$$("tbody tr")[0].querySelectorAll("td");
    expect(cells[4].textContent.trim()).toBe("-1.00%");
    expect(cells[4].className).toContain("is-down");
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

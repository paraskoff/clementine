// Run:  ./build.sh grove/signals --tests && ./sour/sour.sh --headless out/signals.test.html
function startSignals() {
  fakeStorage();
  const app = Clementine.lastApp;
  app.start(mount(""));
  Sour.cleanup(app.destroy);
  Sour.cleanup(Clementine.toast.clear);
  Sour.cleanup(Clementine.modal.closeAll);
  return app;
}

/* A year of daily candles in Yahoo's format, ending with a jump to a new 52-week high. */
function yahooPayload(last) {
  const n = 220, close = Array.from({ length: n }, (_, i) => 100 + (i % 2));
  close[n - 1] = last;
  return { chart: { result: [{
    meta: { regularMarketPrice: last },
    timestamp: close.map((_, i) => 1700000000 + i * 86400),
    indicators: { quote: [{ close, high: close, low: close, volume: close.map(() => 1000) }] }
  }] } };
}
const YAHOO = "https://query1.finance.yahoo.com/*";
const yahooCalls = (ff) => ff.calls.filter((c) => c.url.includes("finance.yahoo.com")).length;
const goodSeries = (age) => ({ candles: candlesOf(wiggle(220, 100).concat([150])), fetchedAt: Date.now() - (age || 0), source: "test" });

describe("signals app", () => {
  it("shows an empty state with the explanation guide one tap away", async () => {
    fakeFetch({});
    const app = startSignals();
    expect(app.$(".cl-empty").textContent).toContain("portfolio is empty");
    expect(app.$('[data-action="stocks.delete"]').disabled).toBe(true);
    click(app.$('[data-action="guide.open"]'));
    expect(app.$$("#guide-modal .sig-card").length).toBe(KIND_ORDER.length);
    expect(app.$("#guide-modal .explain")).toBe(null);                // collapsed until tapped
    click(app.$('#guide-modal [data-kind="golden_cross"]'));
    await tick();
    expect(app.$("#guide-modal .explain").textContent).toContain("When can it mislead?");
    click(app.$('#guide-modal [data-kind="golden_cross"]'));
    await tick();
    expect(app.$("#guide-modal .explain")).toBe(null);
  });

  it("adds a ticker once its history loads, then lists its signal in the feed", async () => {
    const ff = fakeFetch({ ["GET " + YAHOO]: { json: yahooPayload(150) } });
    const app = startSignals();
    click(app.$('[data-action="stock.new"]'));
    type(app.$("#stock-symbol"), "msft");
    submit(app.$("#stock-form"));
    await tick();
    await tick();
    expect(app.state.portfolio.map((o) => o.symbol)).toEqual(["MSFT"]);
    expect(isValidSeries(app.state.series.MSFT)).toBe(true);
    expect(yahooCalls(ff)).toBe(1);
    expect(app.$$(".feed-item").length).toBeGreaterThan(0);
    expect(app.$(".feed").textContent).toContain("52-week high");
    expect(app.state.device.seen.MSFT.length).toBeGreaterThan(0);     // what is already on the chart is not news
    expect(app.$(".new-pill")).toBe(null);
  });

  it("does not keep a ticker whose history cannot be found", async () => {
    fakeFetch({ ["GET " + YAHOO]: { status: 404, json: {} }, });
    const app = startSignals();
    click(app.$('[data-action="stock.new"]'));
    type(app.$("#stock-symbol"), "zzzz");
    submit(app.$("#stock-form"));
    await tick();
    await tick();
    expect(app.state.portfolio).toEqual([]);
    expect(document.body.textContent).toContain("No price history found for ZZZZ");
  });

  it("refuses a duplicate or a bad symbol", async () => {
    const ff = fakeFetch({ ["GET " + YAHOO]: { json: yahooPayload(150) } });
    const app = startSignals();
    app.state.portfolio.push({ id: "a", symbol: "MSFT" });
    app.state.series.MSFT = goodSeries();
    for (const bad of ["msft", "no way!"]) {
      click(app.$('[data-action="stock.new"]'));
      type(app.$("#stock-symbol"), bad);
      submit(app.$("#stock-form"));
      await tick();
    }
    expect(app.state.portfolio).toHaveLength(1);
    expect(yahooCalls(ff)).toBe(0);
  });

  it("makes no calls for history that is under 24 hours old, one call per stale ticker after that", async () => {
    const ff = fakeFetch({ ["GET " + YAHOO]: { json: yahooPayload(150) } });
    const app = startSignals();
    app.state.portfolio.push({ id: "a", symbol: "AAA" }, { id: "b", symbol: "BBB" });
    app.state.series.AAA = goodSeries(60 * 60 * 1000);                // an hour old
    app.state.series.BBB = goodSeries(CACHE_TTL_MS + 1000);           // a day and a bit
    await fetchSeries(app, false);
    expect(yahooCalls(ff)).toBe(1);
    expect(ff.calls.some((c) => c.url.includes("/BBB?"))).toBe(true);
    ff.reset();
    await fetchSeries(app, false);
    expect(yahooCalls(ff)).toBe(0);                                   // everything is fresh now
    await fetchSeries(app, true);
    expect(yahooCalls(ff)).toBe(2);                                   // refresh bypasses the cache
  });

  it("keeps the old history when a refresh fails", async () => {
    fakeFetch({});                                                    // every request fails
    const app = startSignals();
    app.state.portfolio.push({ id: "a", symbol: "AAA" });
    app.state.series.AAA = goodSeries(CACHE_TTL_MS + 1000);
    const before = app.state.series.AAA.fetchedAt;
    await fetchSeries(app, false);
    expect(isValidSeries(app.state.series.AAA)).toBe(true);
    expect(app.state.series.AAA.fetchedAt).toBe(before);
  });

  it("tries Finnhub, then Twelve Data, then Yahoo, and says what each one said when all fail", async () => {
    const td = { status: "ok", values: yahooPayload(1).chart.result[0].timestamp.map((t, i) => ({ datetime: new Date(t * 1000).toISOString().slice(0, 10), close: String(100 + (i % 2)), high: "102", low: "99", volume: "5" })).reverse() };
    const ff = fakeFetch({
      "GET https://finnhub.io/*": { status: 403, json: {} },
      "GET https://api.twelvedata.com/time_series?symbol=OK*": { json: td },
      "GET https://api.twelvedata.com/*": { json: { status: "error", code: 400, message: "symbol not found" } }
    });
    const ok = await loadSeries("OK", { finnhub: "f", twelve: "t" });
    expect(ok.source).toBe("Twelve Data");
    expect(ok.candles.c.length).toBe(220);
    expect(ok.candles.t[0]).toBeLessThan(ok.candles.t[219]);          // oldest first, whatever the order sent
    let said = "";
    try { await loadSeries("NOPE", { finnhub: "f", twelve: "t" }); } catch (e) { said = e.message; }
    expect(said).toContain("Finnhub: HTTP 403");
    expect(said).toContain("Twelve Data: symbol not found");
    expect(said).toContain("Yahoo Finance");
    ff.reset();
    expect(ff.calls.length).toBe(0);
  });

  it("falls back to Yahoo when Finnhub fails, and uses Finnhub when it answers", async () => {
    const ff = fakeFetch({
      "GET https://finnhub.io/api/v1/stock/candle?*symbol=BAD*": { status: 403, json: {} },
      "GET https://finnhub.io/*": { json: { s: "ok", t: yahooPayload(1).chart.result[0].timestamp, c: Array(220).fill(50), h: Array(220).fill(50), l: Array(220).fill(50), v: Array(220).fill(1) } },
      ["GET " + YAHOO]: { json: yahooPayload(150) }
    });
    const bad = await loadSeries("BAD", { finnhub: "key" });
    expect(bad.source).toBe("Yahoo Finance");
    const ok = await loadSeries("GOOD", { finnhub: "key" });
    expect(ok.source).toBe("Finnhub");
    ff.reset();
    expect((await loadSeries("NOKEY", {})).source).toBe("Yahoo Finance");
    expect(ff.calls.some((c) => c.url.includes("finnhub.io"))).toBe(false);
  });

  it("opens a signal's explanation from the feed, and marks the ticker's signals as seen", async () => {
    fakeFetch({});
    const app = startSignals();
    app.state.portfolio.push({ id: "a", symbol: "AAA" });
    app.state.series.AAA = goodSeries();
    await tick();
    expect(app.$(".new-pill")).toBeTruthy();
    click(app.$(".feed-item"));
    await tick();
    expect(app.$("#detail-modal-title").textContent).toBe("AAA: signals");
    expect(app.$("#detail-modal .explain").textContent).toContain("When can it mislead?");
    expect(app.$(".new-pill")).toBe(null);
    click(app.$('#detail-modal [data-action="signal.toggle"]'));
    await tick();
    expect(app.$("#detail-modal .explain")).toBe(null);               // the same tap closes it
  });

  it("removes the selected tickers and their saved history", async () => {
    fakeFetch({});
    const app = startSignals();
    app.state.portfolio.push({ id: "a", symbol: "AAA" }, { id: "b", symbol: "BBB" });
    app.state.series.AAA = goodSeries();
    app.state.series.BBB = goodSeries();
    await tick();
    click(app.$('[data-action="stock.select"][data-id="a"]'));
    await tick();
    click(app.$('[data-action="stocks.delete"]'));
    await tick();
    click(Sour.$$("button").filter((b) => /^(delete|remove)$/i.test(b.textContent.trim())).pop());
    await tick();
    expect(app.state.portfolio.map((o) => o.symbol)).toEqual(["BBB"]);
    expect(app.state.series.AAA).toBe(undefined);
  });
});

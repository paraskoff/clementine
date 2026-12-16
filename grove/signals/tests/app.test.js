// Run:  ./build.sh grove/signals --tests && ./sour/sour.sh --headless out/signals.test.html
function startSignals(tab) {                          // tab: "portfolio" to start in that view; the default view is Signals
  fakeStorage();
  const app = Clementine.lastApp;
  app.start(mount(""));
  if (tab) app.state.device.tab = tab;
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
const showTab = async (app, tab) => { click(app.$(`[data-action="ui.tab"][data-tab="${tab}"]`)); await tick(); };
const YAHOO = "https://query1.finance.yahoo.com/*";
const yahooCalls = (ff) => ff.calls.filter((c) => c.url.includes("finance.yahoo.com")).length;
const goodSeries = (age) => ({ candles: candlesOf(wiggle(220, 100).concat([150])), fetchedAt: Date.now() - (age || 0), source: "test" });

describe("signals app", () => {
  it("shows an empty state with the explanation guide one tap away", async () => {
    fakeFetch({});
    const app = startSignals();
    expect(app.$(".cl-empty").textContent).toContain("portfolio is empty");     // the Signals view, the default
    expect(app.$('[data-action="ui.tab"][aria-selected="true"]').dataset.tab).toBe("signals");
    click(app.$('.cl-empty [data-action="ui.tab"]'));                         // "Go to Portfolio"
    await tick();
    expect(app.$(".cl-empty").textContent).toContain("portfolio is empty");
    expect(app.$('[data-action="stocks.delete"]').disabled).toBe(true);
    await showTab(app, "signals");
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
    const app = startSignals("portfolio");
    await tick();                                                     // draw the Portfolio view
    click(app.$('[data-action="stock.new"]'));
    type(app.$("#stock-symbol"), "msft");
    submit(app.$("#stock-form"));
    await tick();
    await tick();
    expect(app.state.portfolio.map((o) => o.symbol)).toEqual(["MSFT"]);
    expect(isValidSeries(app.state.series.MSFT)).toBe(true);
    expect(yahooCalls(ff)).toBe(1);
    expect(app.$$(".ticker-link").map((n) => n.textContent)).toEqual(["MSFT"]);   // still in the Portfolio view
    await showTab(app, "signals");
    expect(app.$$(".feed-item").length).toBeGreaterThan(0);
    expect(app.$(".feed").textContent).toContain("52-week high");
    expect(app.state.device.seen.MSFT.length).toBeGreaterThan(0);     // what is already on the chart is not news
    expect(app.$(".new-pill")).toBe(null);
  });

  it("does not keep a ticker whose history cannot be found", async () => {
    fakeFetch({ ["GET " + YAHOO]: { status: 404, json: {} }, });
    const app = startSignals("portfolio");
    await tick();                                                     // draw the Portfolio view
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
    const app = startSignals("portfolio");
    await tick();                                                     // draw the Portfolio view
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

  it("logs the signals of an added stock, logs the change when they go away, and exports the log", async () => {
    fakeFetch({ ["GET " + YAHOO]: { json: yahooPayload(150) } });
    const app = startSignals("portfolio");
    await tick();                                                     // draw the Portfolio view
    click(app.$('[data-action="stock.new"]'));
    type(app.$("#stock-symbol"), "msft");
    submit(app.$("#stock-form"));
    await tick();
    await tick();
    const first = app.state.log.entries.filter((e) => e.symbol === "MSFT");
    expect(first.length).toBeGreaterThan(0);
    expect(first.every((e) => e.event === "new" && e.initial)).toBe(true);

    // The history is replaced by one with no signals: what was standing is logged as expired.
    app.state.series.MSFT = { candles: candlesOf(Array(221).fill(100)), fetchedAt: Date.now(), source: "test" };
    logSignals(app.state, "MSFT");
    const expired = app.state.log.entries.filter((e) => e.event === "expired");
    expect(expired.length).toBe(first.length);
    const total = app.state.log.entries.length;
    logSignals(app.state, "MSFT");                                    // nothing changed: nothing logged
    expect(app.state.log.entries.length).toBe(total);

    await showTab(app, "signals");
    click(app.$('[data-action="log.open"]'));
    await tick();
    expect(app.$$("#log-modal .log-item").length).toBe(app.state.log.entries.length);
    expect(app.$("#log-modal").textContent).toContain("Expired");

    const saved = [], real = window.saveTextFile;
    window.saveTextFile = (name, mime, text) => { saved.push({ name, mime, text }); return "download"; };
    Sour.cleanup(() => { window.saveTextFile = real; });
    click(app.$('#log-modal [data-format="csv"]'));
    click(app.$('#log-modal [data-format="json"]'));
    expect(saved.map((s) => s.name.split("-2")[0])).toEqual(["signals-log-all", "signals-log-all"]);
    expect(saved[0].mime).toBe("text/csv");
    expect(saved[0].text.trim().split("\r\n").length).toBe(app.state.log.entries.length + 1);
    expect(JSON.parse(saved[1].text).count).toBe(app.state.log.entries.length);
  });

  it("exports the log of one stock only, and keeps its history when the stock is removed", async () => {
    fakeFetch({});
    const app = startSignals();
    app.state.portfolio.push({ id: "a", symbol: "AAA" }, { id: "b", symbol: "BBB" });
    app.state.series.AAA = goodSeries();
    app.state.series.BBB = goodSeries();
    logSignals(app.state, "AAA");
    logSignals(app.state, "BBB");
    const mine = app.state.log.entries.filter((e) => e.symbol === "AAA").length;
    await tick();
    click(app.$('[data-action="stock.detail"][data-id="a"]'));
    await tick();
    click(app.$('[data-action="log.openForStock"]'));
    await tick();
    expect(app.$("#log-scope").value).toBe("AAA");
    expect(app.$$("#log-modal .log-item").length).toBe(mine);
    const saved = [], real = window.saveTextFile;
    window.saveTextFile = (name, mime, text) => { saved.push({ name, text }); return "download"; };
    Sour.cleanup(() => { window.saveTextFile = real; });
    click(app.$('#log-modal [data-format="csv"]'));
    expect(saved[0].name).toContain("signals-log-AAA-");
    expect(saved[0].text).not.toContain(",BBB,");
    app.modal.close("log-modal");
    await showTab(app, "portfolio");
    app.state.device.selected = ["a"];
    await tick();
    click(app.$('[data-action="stocks.delete"]'));
    await tick();
    click(Sour.$$("button").filter((b) => /^(delete|remove)$/i.test(b.textContent.trim())).pop());
    await tick();
    expect(app.state.portfolio.map((o) => o.symbol)).toEqual(["BBB"]);
    expect(app.state.log.entries.filter((e) => e.symbol === "AAA").length).toBe(mine);
  });

  it("filters the feed with chips and shows every active signal", async () => {
    fakeFetch({});
    const app = startSignals();
    for (const s of ["AAA", "BBB", "CCC", "DDD"]) { app.state.portfolio.push({ id: s, symbol: s }); app.state.series[s] = goodSeries(); }
    app.state.device.seen.AAA = detectSignals(app.state.series.AAA.candles).map((x) => x.id);   // AAA has been looked at
    await tick();
    const total = portfolioFeed(app.state.portfolio, app.state.series, app.state.device.seen).length;
    expect(total).toBeGreaterThan(5);
    expect(app.$$(".feed-card").length).toBe(total);                  // no cap: every active signal is listed
    expect(app.$(".feed-all")).toBe(null);
    click(app.$('[data-filter="new"]'));
    await tick();
    expect(app.$$(".feed-card").every((c) => c.textContent.includes("NEW"))).toBe(true);
    expect(app.$$(".feed-card").some((c) => c.textContent.includes("AAA"))).toBe(false);
    click(app.$('[data-filter="bear"]'));
    await tick();
    expect(app.$$(".feed-card").length).toBeGreaterThan(0);
    expect(app.$$(".feed-card").length).toBe(app.$$(".feed-card.side-bear").length);
    expect(app.$('[data-filter="bear"]').getAttribute("aria-pressed")).toBe("true");
  });

  it("opens on the Signals view, and the two views show different things with different actions", async () => {
    fakeFetch({});
    const app = startSignals();
    app.state.portfolio.push({ id: "a", symbol: "AAA" });
    app.state.series.AAA = goodSeries();
    await tick();
    expect(app.$$('[role="tab"]').map((t) => t.dataset.tab)).toEqual(["signals", "portfolio"]);    // Signals first
    expect(app.$('[role="tab"][aria-selected="true"]').dataset.tab).toBe("signals");
    expect(app.$$(".feed-card").length).toBeGreaterThan(0);
    expect(app.$(".orders-table")).toBe(null);                        // no portfolio table here
    expect(app.$('[data-action="log.open"]')).toBeTruthy();
    expect(app.$('[data-action="stock.new"]')).toBe(null);            // adding and removing live in the Portfolio view
    expect(app.$('[data-action="stocks.delete"]')).toBe(null);
    expect(app.$('[role="tab"][data-tab="signals"] .sig-count').textContent).toBe(String(app.$$(".feed-card").length));
    expect(app.$('[role="tab"][data-tab="portfolio"] .sig-count').textContent).toBe("1");

    await showTab(app, "portfolio");
    expect(app.$('[role="tab"][aria-selected="true"]').dataset.tab).toBe("portfolio");
    expect(app.$(".orders-table")).toBeTruthy();
    expect(app.$(".feed-card")).toBe(null);
    expect(app.$('[data-action="stock.new"]')).toBeTruthy();
    expect(app.$('[data-action="stocks.delete"]')).toBeTruthy();
    expect(app.$('[data-action="log.open"]')).toBe(null);

    await showTab(app, "signals");
    expect(app.$$(".feed-card").length).toBeGreaterThan(0);
  });

  it("removes the selected tickers and their saved history", async () => {
    fakeFetch({});
    const app = startSignals("portfolio");
    await tick();                                                     // draw the Portfolio view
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

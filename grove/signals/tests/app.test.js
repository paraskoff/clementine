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
    expect(app.state.device.seen.MSFT).toBe(undefined);               // nothing is reviewed just because it was added
    expect(app.$(".new-pill")).toBeTruthy();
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

  it("reading a signal's explanation marks that signal, and only that one, as reviewed", async () => {
    fakeFetch({});
    const app = startSignals();
    app.state.portfolio.push({ id: "a", symbol: "AAA" });
    app.state.series.AAA = goodSeries();
    await tick();
    const all = portfolioFeed(app.state.portfolio, app.state.series, {}).length;
    expect(all).toBeGreaterThan(1);
    expect(app.$$(".feed-card.is-new").length).toBe(all);
    const first = app.$(".feed-card .feed-item").dataset.sig;
    click(app.$(".feed-card .feed-item"));                            // a card: opens the popup with its explanation
    await tick();
    expect(app.$("#detail-modal-title").textContent).toBe("AAA: signals");
    expect(app.$("#detail-modal .explain").textContent).toContain("When can it mislead?");
    expect(app.state.device.seen.AAA).toEqual([first]);
    expect(app.$$("#detail-modal .sig-card.is-new").length).toBe(all - 1);
    expect(app.$$("#detail-modal .sig-card.is-reviewed").length).toBe(1);
    click(app.$('#detail-modal [data-action="signal.toggle"][aria-expanded="true"]'));
    await tick();
    expect(app.$("#detail-modal .explain")).toBe(null);               // the same tap closes it
    expect(app.state.device.seen.AAA).toEqual([first]);               // and it stays reviewed
    const second = app.$$("#detail-modal .sig-card.is-new [data-action=\"signal.toggle\"]")[0].dataset.sig;
    click(app.$$('#detail-modal .sig-card.is-new .feed-item')[0]);    // expanding another one reviews it too
    await tick();
    expect(app.state.device.seen.AAA).toEqual([first, second]);
    expect(app.$$("#detail-modal .seen-pill").length).toBe(2);        // a green Seen pill on what you have read
    expect(app.$$("#detail-modal .new-pill").length).toBe(all - 2);   // NEW on the rest
    expect(app.$("#detail-modal .rev")).toBe(null);                   // no buttons for it: reading is what counts
  });

  it("opening a ticker from the portfolio table reviews nothing", async () => {
    fakeFetch({});
    const app = startSignals("portfolio");
    await tick();
    app.state.portfolio.push({ id: "a", symbol: "AAA" });
    app.state.series.AAA = goodSeries();
    await tick();
    click(app.$(".ticker-link"));
    await tick();
    expect(app.state.device.seen.AAA).toBe(undefined);
    expect(app.$$("#detail-modal .sig-card.is-reviewed").length).toBe(0);
    expect(app.$("#detail-modal .sig-hint")).toBeTruthy();            // says how a signal gets reviewed
  });

  it("the Signals page shows each signal's status, NEW or a green Seen", async () => {
    fakeFetch({});
    const app = startSignals();
    app.state.portfolio.push({ id: "a", symbol: "AAA" });
    app.state.series.AAA = goodSeries();
    await tick();
    const all = portfolioFeed(app.state.portfolio, app.state.series, {}).length;
    const card = () => app.$$(".feed-card")[0];
    expect(app.$(".feed-card button.rev")).toBe(null);                // a status only: nothing to tap but the card
    expect(app.$$(".feed-card .new-pill").length).toBe(all);
    expect(app.$$(".feed-card .seen-pill").length).toBe(0);
    app.state.device.seen.AAA = [card().querySelector(".feed-item").dataset.sig];   // as if its explanation had been opened
    await tick();
    expect(card().classList.contains("is-reviewed")).toBe(true);
    expect(card().querySelector(".seen-pill").textContent).toContain("Seen");
    expect(card().querySelector(".new-pill")).toBe(null);
    expect(app.$$(".feed-card .new-pill").length).toBe(all - 1);
    expect(app.$('[data-action="signals.seenAll"]')).toBe(null);      // no bulk button: reading is what counts
  });

  it("sorts by importance by default and by newest date on request", async () => {
    fakeFetch({});
    const app = startSignals();
    // BBB's history ends one session after AAA's, so its signals are a day newer.
    app.state.portfolio.push({ id: "a", symbol: "AAA" }, { id: "b", symbol: "BBB" });
    app.state.series.AAA = goodSeries();
    app.state.series.BBB = { candles: candlesOf(wiggle(220, 100).concat([150, 150])), fetchedAt: Date.now(), source: "test" };
    await tick();
    const dates = () => app.$$(".feed-card .feed-when").map((n) => n.textContent.split(" · ")[1]);
    const sevs = () => app.$$(".feed-card .imp").map((n) => ({ High: 3, Medium: 2, Low: 1 })[n.textContent]);
    expect(app.$('[data-sort="importance"]').getAttribute("aria-pressed")).toBe("true");
    const bySeverity = sevs();
    expect(bySeverity).toEqual([...bySeverity].sort((a, b) => b - a));
    click(app.$('[data-sort="newest"]'));
    await tick();
    expect(app.$('[data-sort="newest"]').getAttribute("aria-pressed")).toBe("true");
    const d = dates();
    expect(d.length).toBeGreaterThan(1);
    expect(d).toEqual([...d].sort().reverse());                       // newest on top
    expect(new Set(d).size).toBeGreaterThan(1);                       // and the data really has different dates
    click(app.$('[data-sort="importance"]'));
    await tick();
    expect(sevs()).toEqual(bySeverity);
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
    expect(app.$$("[data-filter]").map((b) => b.dataset.filter)).toEqual(["all", "bull", "bear"]);   // no "New" chip: every card carries its own status
    expect(app.$$(".feed-card .new-pill").length).toBeGreaterThan(0);
    expect(app.$$(".feed-card .seen-pill").length).toBeGreaterThan(0);                             // AAA's signals show as seen
    app.state.device.feedFilter = "new";                                                           // a filter saved by an older version means all
    await tick();
    expect(app.$$(".feed-card").length).toBe(total);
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

  it("a stock picker narrows the feed to one ticker once there are four or more", async () => {
    fakeFetch({});
    const app = startSignals();
    const names = ["AAA", "BBB", "CCC"];
    for (const s of names) { app.state.portfolio.push({ id: s, symbol: s }); app.state.series[s] = goodSeries(); }
    await tick();
    expect(app.$("#feed-stock")).toBe(null);                          // three tickers: nothing to pick
    app.state.portfolio.push({ id: "DDD", symbol: "DDD" });
    app.state.series.DDD = goodSeries();
    await tick();
    const select = app.$("#feed-stock");
    expect(select).toBeTruthy();
    expect([...select.options].map((o) => o.value)).toEqual(["", "AAA", "BBB", "CCC", "DDD"]);
    const feed = () => portfolioFeed(app.state.portfolio, app.state.series, app.state.device.seen);
    const forStock = (s) => feed().filter((x) => x.symbol === s).length;
    expect(select.options[0].textContent).toContain(`All stocks (${feed().length})`);
    expect(select.options[2].textContent).toContain(`BBB (${forStock("BBB")})`);
    expect(app.$$(".feed-card").length).toBe(feed().length);

    change(select, "BBB");
    await tick();
    expect(app.state.device.feedStock).toBe("BBB");
    expect(app.$$(".feed-card").length).toBe(forStock("BBB"));
    expect(app.$$(".feed-card").every((c) => c.textContent.includes("BBB"))).toBe(true);
    expect(app.$('[data-filter="all"] .chip-n').textContent).toBe(String(forStock("BBB")));   // the chips count within the stock
    expect(app.$('[role="tab"][data-tab="signals"] .sig-count').textContent).toBe(String(feed().length));   // the tab counts everything

    click(app.$('[data-action="log.open"]'));                         // the log opens on the same stock
    await tick();
    expect(app.$("#log-scope").value).toBe("BBB");
    app.modal.close("log-modal");

    app.state.portfolio.pop();                                        // down to three: the picker goes and so does the filter
    await tick();
    expect(app.$("#feed-stock")).toBe(null);
    expect(app.$$(".feed-card").length).toBe(feed().length);
  });

  it("removing the picked stock puts the picker back on all stocks", async () => {
    fakeFetch({});
    const app = startSignals("portfolio");
    await tick();
    for (const s of ["AAA", "BBB", "CCC", "DDD", "EEE"]) { app.state.portfolio.push({ id: s, symbol: s }); app.state.series[s] = goodSeries(); }
    app.state.device.feedStock = "EEE";
    app.state.device.selected = ["EEE"];
    await tick();
    click(app.$('[data-action="stocks.delete"]'));
    await tick();
    click(Sour.$$("button").filter((b) => /^(delete|remove)$/i.test(b.textContent.trim())).pop());
    await tick();
    expect(app.state.portfolio.length).toBe(4);
    expect(app.state.device.feedStock).toBe("");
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

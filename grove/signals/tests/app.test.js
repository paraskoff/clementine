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
const learnTab = async (app, tab) => { click(app.$(`[data-action="learn.tab"][data-tab="${tab}"]`)); await tick(); };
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
    await showTab(app, "learn");
    expect(app.$$("#learn-page .sig-card").length).toBe(KIND_ORDER.length);
    expect(app.$("#learn-page .explain")).toBe(null);                // collapsed until tapped
    click(app.$('#learn-page [data-kind="golden_cross"]'));
    await tick();
    expect(app.$("#learn-page .explain").textContent).toContain("When can it mislead?");
    click(app.$('#learn-page [data-kind="golden_cross"]'));
    await tick();
    expect(app.$("#learn-page .explain")).toBe(null);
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
    expect(app.$("#feed-sort").value).toBe("importance");
    const bySeverity = sevs();
    expect(bySeverity).toEqual([...bySeverity].sort((a, b) => b - a));
    change(app.$("#feed-sort"), "newest");
    await tick();
    expect(app.$("#feed-sort").value).toBe("newest");
    const d = dates();
    expect(d.length).toBeGreaterThan(1);
    expect(d).toEqual([...d].sort().reverse());                       // newest on top
    expect(new Set(d).size).toBeGreaterThan(1);                       // and the data really has different dates
    change(app.$("#feed-sort"), "importance");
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
    await showTab(app, "log");
    await tick();
    expect(app.$$("#log-page .log-item").length).toBe(app.state.log.entries.length);
    expect(app.$("#log-page").textContent).toContain("Expired");

    const saved = [], real = window.saveTextFile;
    window.saveTextFile = (name, mime, text) => { saved.push({ name, mime, text }); return "download"; };
    Sour.cleanup(() => { window.saveTextFile = real; });
    click(app.$('#log-page [data-format="csv"]'));
    click(app.$('#log-page [data-format="json"]'));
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
    click(app.$('[data-action="popup.tab"][data-tab="history"]'));            // the History tab points to the log
    await tick();
    click(app.$('[data-action="log.openForStock"]'));
    await tick();
    expect(app.$("#detail-modal.open")).toBe(null);                           // the popup steps aside
    expect(app.state.device.tab).toBe("log");
    expect(app.$("#log-scope").value).toBe("AAA");
    expect(app.$$("#log-page .log-item").length).toBe(mine);
    const saved = [], real = window.saveTextFile;
    window.saveTextFile = (name, mime, text) => { saved.push({ name, text }); return "download"; };
    Sour.cleanup(() => { window.saveTextFile = real; });
    click(app.$('#log-page [data-format="csv"]'));
    expect(saved[0].name).toContain("signals-log-AAA-");
    expect(saved[0].text).not.toContain(",BBB,");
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
    expect(app.$$("[data-filter]").map((b) => b.dataset.filter).slice(0, 3)).toEqual(["all", "bull", "bear"]);   // no "New" chip: every card carries its own status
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

  it("opens on the Signals section, and each of the four sections shows only its own page", async () => {
    fakeFetch({});
    const app = startSignals();
    app.state.portfolio.push({ id: "a", symbol: "AAA" });
    app.state.series.AAA = goodSeries();
    await tick();
    expect(app.$$('.sig-nav [role="tab"]').map((t) => t.dataset.tab)).toEqual(["signals", "portfolio", "log", "learn"]);    // Signals first
    expect(app.$("nav.sig-nav").getAttribute("role")).toBe("tablist");
    expect(app.$('[role="tab"][aria-selected="true"]').dataset.tab).toBe("signals");
    expect(app.$$(".feed-card").length).toBeGreaterThan(0);
    expect(app.$(".pf-list")).toBe(null);                             // no portfolio rows here
    expect(app.$('[data-action="stock.new"]')).toBe(null);            // adding and removing live in the Portfolio section
    expect(app.$('[data-action="stocks.delete"]')).toBe(null);
    expect(app.$("#log-page").innerHTML.trim()).toBe("");             // and the other pages draw nothing until you go there
    expect(app.$("#learn-page").innerHTML.trim()).toBe("");
    expect(app.$('[role="tab"][data-tab="signals"] .sig-count').textContent).toBe(String(app.$$(".feed-card").length));
    expect(app.$('[role="tab"][data-tab="portfolio"] .sig-count').textContent).toBe("1");

    await showTab(app, "portfolio");
    expect(app.$('[role="tab"][aria-selected="true"]').dataset.tab).toBe("portfolio");
    expect(app.$$(".pf-row").length).toBe(1);
    expect(app.$(".feed-card")).toBe(null);
    expect(app.$('[data-action="stock.new"]')).toBeTruthy();
    expect(app.$('[data-action="stocks.delete"]')).toBeTruthy();

    await showTab(app, "log");
    expect(app.$('[role="tab"][aria-selected="true"]').dataset.tab).toBe("log");
    expect(app.$("#log-scope")).toBeTruthy();
    expect(app.$(".pf-row")).toBe(null);

    await showTab(app, "learn");
    expect(app.$('[role="tab"][aria-selected="true"]').dataset.tab).toBe("learn");
    expect(app.$$("#learn-page .sig-card").length).toBe(KIND_ORDER.length);          // the Signal guide first
    expect(app.$("#log-scope")).toBe(null);

    await showTab(app, "signals");
    expect(app.$$(".feed-card").length).toBeGreaterThan(0);
  });

  it("a stock with several signals one way gets a Confluence badge and chip, offered only while there is some", async () => {
    fakeFetch({});
    const app = startSignals();
    app.state.portfolio.push({ id: "a", symbol: "AAA" });
    app.state.series.AAA = goodSeries();
    await tick();
    const inCluster = portfolioFeed(app.state.portfolio, app.state.series, {}).filter((s) => s.confluence);
    expect(inCluster.length).toBeGreaterThan(1);
    expect(app.$$(".feed-card .conf-badge").length).toBe(inCluster.length);
    expect(app.$(".conf-badge").textContent).toContain("Confluence ×");
    expect(app.$('[data-filter="conf"] .chip-n').textContent).toBe(String(inCluster.length));
    click(app.$('[data-filter="conf"]'));
    await tick();
    expect(app.$$(".feed-card").length).toBe(inCluster.length);
    expect(app.$$(".feed-card").every((c) => c.querySelector(".conf-badge"))).toBe(true);
    app.state.series.AAA = { candles: candlesOf(Array(60).fill(100)), fetchedAt: Date.now(), source: "t" };   // nothing fires: no confluence
    app.state.device.feedFilter = "all";
    await tick();
    expect(app.$('[data-filter="conf"]')).toBe(null);
  });

  it("each stock in the portfolio has a strip of its lean over the last ten sessions, and opens its popup", async () => {
    fakeFetch({});
    const app = startSignals("portfolio");
    await tick();
    expect(app.$(".pf-strip")).toBe(null);                            // nothing yet
    app.state.portfolio.push({ id: "a", symbol: "AAA" }, { id: "b", symbol: "BBB" });
    app.state.series.AAA = goodSeries();
    app.state.series.BBB = { candles: candlesOf(Array(60).fill(100)), fetchedAt: Date.now(), source: "t" };
    await tick();
    expect(app.$$(".pf-row").length).toBe(2);
    expect(app.$(".heat")).toBe(null);                                // the separate heat map is gone from the Signals page
    const row = app.$$(".pf-row").find((r) => r.textContent.includes("AAA"));
    const cells = row.querySelectorAll(".pf-strip .heat-cell");
    expect(cells.length).toBe(10);
    const expected = recentScores(app.state.series.AAA.candles, undefined, 10);
    expect([...cells].map((c) => c.textContent.trim())).toEqual(expected.map((e) => (e.score ? (e.score > 0 ? "+" : "") + e.score : "")));   // the number is the day's score
    expect(cells[9].className).toContain(heatClass(expected[9].score));
    expect(row.querySelector(".bias").textContent).toBe(summarize(activeSignals(detectSignals(app.state.series.AAA.candles), [])).label);
    click(row.querySelector(".ticker-link"));
    await tick();
    expect(app.$("#detail-modal-title").textContent).toBe("AAA: signals");
    expect(app.state.device.seen.AAA).toBe(undefined);                // looking at a row marks nothing
    expect(app.$$("#detail-modal .pop-tab").map((n) => n.dataset.tab)).toEqual(["signals", "chart", "history"]);
  });

  it("the popup chart has a range and optional volume, RSI and bands; the whole history can be listed", async () => {
    fakeFetch({});
    const app = startSignals("portfolio");
    await tick();
    const long = ramp(100, 70, 200).concat(ramp(70, 130, 110));
    app.state.portfolio.push({ id: "a", symbol: "AAA" });
    app.state.series.AAA = { candles: candlesOf(long), fetchedAt: Date.now(), source: "test" };
    await tick();
    click(app.$(".ticker-link"));
    await tick();
    expect(app.$("#detail-modal svg.ladder")).toBe(null);             // it opens on the Signals tab; the chart is one tap away
    const nSignals = app.$$("#detail-modal .sig-card").length;
    click(app.$('#detail-modal [data-action="popup.tab"][data-tab="chart"]'));
    await tick();
    expect(app.$('#detail-modal [data-action="popup.tab"][data-tab="chart"]').getAttribute("aria-selected")).toBe("true");
    expect(app.$("#detail-modal .sig-card")).toBe(null);
    const svgEl = () => app.$("#detail-modal svg.ladder");
    const pricePoints = () => [...svgEl().querySelectorAll("polyline")].find((p) => p.getAttribute("stroke") === "var(--primary)" && p.getAttribute("stroke-width") === "2").getAttribute("points").split(" ").length;
    expect(svgEl().getAttribute("viewBox")).toBe("0 0 360 160");
    expect(pricePoints()).toBe(150);
    click(app.$('[data-action="chart.range"][data-range="30"]'));
    await tick();
    expect(pricePoints()).toBe(30);
    expect(app.$('[data-range="30"]').getAttribute("aria-pressed")).toBe("true");
    expect(app.$('[data-range="150"]').getAttribute("aria-pressed")).toBe("false");
    click(app.$('[data-action="chart.toggle"][data-key="volume"]'));
    await tick();
    expect(svgEl().getAttribute("viewBox")).toBe("0 0 360 200");
    expect(svgEl().querySelectorAll("rect.vol-up, rect.vol-down").length).toBe(30);
    click(app.$('[data-action="chart.toggle"][data-key="rsi"]'));
    await tick();
    expect(svgEl().getAttribute("viewBox")).toBe("0 0 360 262");
    expect(svgEl().textContent).toContain("RSI 14");
    expect(svgEl().querySelector("polygon.band")).toBe(null);
    click(app.$('[data-action="chart.toggle"][data-key="bands"]'));
    await tick();
    expect(svgEl().querySelector("polygon.band")).toBeTruthy();
    expect(app.$('[data-key="bands"]').getAttribute("aria-pressed")).toBe("true");
    expect(svgEl().querySelectorAll("circle").length).toBeGreaterThan(0);         // Medium and High signals as dots
    click(app.$('[data-action="chart.toggle"][data-key="bands"]'));
    await tick();
    expect(svgEl().querySelector("polygon.band")).toBe(null);

    const hits = scanHistory(app.state.series.AAA.candles);
    expect(app.$("#detail-modal .hist-list")).toBe(null);             // only on the History tab
    click(app.$('#detail-modal [data-action="popup.tab"][data-tab="history"]'));
    await tick();
    expect(app.$("#detail-modal svg.ladder")).toBe(null);
    expect(app.$("#detail-modal .sig-hint").textContent).toContain(`${hits.length} signals in the ${long.length} saved sessions`);
    const rows = app.$$("#detail-modal .hist-row");
    expect(rows.length).toBe(Math.min(HISTORY_SHOWN, hits.length));
    expect(rows[0].textContent).toContain(hits[hits.length - 1].date);                 // newest first
    expect(hits.length).toBeGreaterThan(nSignals);                    // more than the active cards: the months the feed no longer shows
    expect(app.$('#detail-modal [data-action="log.openForStock"]').textContent).toContain("Open the log of AAA");   // and it points to the log
    click(app.$('#detail-modal [data-action="popup.tab"][data-tab="signals"]'));
    await tick();
    expect(app.$$("#detail-modal .sig-card").length).toBe(nSignals);  // back where it began
  });

  it("the explanation carries a track record, and so does the guide", async () => {
    fakeFetch({});
    const app = startSignals();
    app.state.portfolio.push({ id: "a", symbol: "AAA" });
    app.state.series.AAA = goodSeries();
    await tick();
    click(app.$(".feed-card .feed-item"));
    await tick();
    const text = app.$("#detail-modal .explain").textContent;
    expect(text).toContain("Track record");
    expect(text).toContain("AAA:");
    expect(text).toContain("All your stocks:");
    expect(text).toContain("Past results do not promise future ones");
    app.modal.close("detail-modal");
    const brief = app.$$(".feed-card .track");
    const all = portfolioScore(app.state.portfolio, app.state.series, undefined);
    const wanted = portfolioFeed(app.state.portfolio, app.state.series, {}).filter((s) => scoreBrief(all.kinds[s.kind], s.direction)).length;
    expect(brief.length).toBe(wanted);                                // the cards that have past cases say so
    await showTab(app, "learn");
    click(app.$('#learn-page [data-kind="sma20_up"]'));
    await tick();
    expect(app.$("#learn-page .explain").textContent).toContain("Your stocks:");
    expect(app.$("#learn-page").textContent).toContain("Confluence");
  });

  it("folds the Low signals of a stock into one row when asked, and the rule is in Settings", async () => {
    fakeFetch({});
    const app = startSignals();
    app.state.portfolio.push({ id: "a", symbol: "AAA" });
    app.state.series.AAA = { candles: candlesOf(Array(40).fill(100).concat([103, 99, 99, 99, 99])), fetchedAt: Date.now(), source: "t" };   // up through the 20-day average, then back
    await tick();
    const titles = () => app.$$(".feed-card .feed-sig").map((n) => n.textContent);
    expect(titles()).toContain("Price above 20-day average");
    expect(titles()).toContain("Price below 20-day average");
    expect(app.$(".feed-card.digest")).toBe(null);
    click(app.$('[data-action="settings.open"]'));
    const dlg = document.querySelector(".cl-backdrop.open");
    expect(dlg.textContent).toContain("Signal rules");
    click(dlg.querySelector('[data-action="rules.toggle"][data-key="digest"]'));
    await tick();
    expect(app.state.device.digest).toBe(true);
    Clementine.modal.closeAll();
    await tick();
    expect(app.$(".feed-card.digest").textContent).toContain("2 low-importance signals");
    expect(titles()).not.toContain("Price above 20-day average");
    click(app.$(".feed-card.digest .feed-item"));
    await tick();
    expect(app.$("#detail-modal-title").textContent).toBe("AAA: signals");
    expect(app.state.device.seen.AAA).toBe(undefined);                // folding hides nothing from the popup and marks nothing
  });

  it("the confirmation rule in Settings is saved with your data and changes what fires", async () => {
    fakeFetch({});
    const app = startSignals();
    app.state.portfolio.push({ id: "a", symbol: "AAA" });
    app.state.series.AAA = { candles: candlesOf(Array(40).fill(100).concat([103, 99, 99, 99, 99])), fetchedAt: Date.now(), source: "t" };
    await tick();
    const hasUp = () => app.$$(".feed-card .feed-sig").some((n) => n.textContent === "Price above 20-day average");
    expect(hasUp()).toBe(true);                                       // the poke through counts under the plain rule
    click(app.$('[data-action="settings.open"]'));
    click(document.querySelector('.cl-backdrop.open [data-action="rules.toggle"][data-key="confirmSma"]'));
    await tick();
    expect(app.state.prefs.confirmSma).toBe(true);
    Clementine.modal.closeAll();
    await tick();
    expect(hasUp()).toBe(false);                                      // it fell back at once: not a second close
  });

  it("marks history that could not be refreshed as stale, in the table and in the popup", async () => {
    fakeFetch({});
    const app = startSignals("portfolio");
    await tick();
    app.state.portfolio.push({ id: "a", symbol: "OLD" }, { id: "b", symbol: "NEW" });
    app.state.series.OLD = goodSeries(3 * CACHE_TTL_MS);
    app.state.series.NEW = goodSeries(60 * 1000);
    await tick();
    const rows = app.$$(".pf-row");
    expect(rows.length).toBe(2);
    expect(rows.map((r) => !!r.querySelector(".stale-tag"))).toEqual(rows.map((r) => r.textContent.includes("OLD")));   // only the old one is marked
    expect(app.$(".stale-tag").textContent).toContain("stale ·");
    click(rows.find((r) => r.textContent.includes("OLD")).querySelector(".ticker-link"));
    await tick();
    expect(app.$("#detail-modal .stale-note").textContent).toContain("Could not refresh");
    app.modal.close("detail-modal");
    click(rows.find((r) => r.textContent.includes("NEW")).querySelector(".ticker-link"));
    await tick();
    expect(app.$("#detail-modal .stale-note")).toBe(null);
  });

  it("forgets seen ids that can no longer matter, and a cleared log starts clean", async () => {
    fakeFetch({});
    const app = startSignals();
    app.state.portfolio.push({ id: "a", symbol: "AAA" });
    app.state.series.AAA = goodSeries();
    await tick();
    const live = detectSignals(app.state.series.AAA.candles)[0].id;
    app.state.device.seen.AAA = ["golden_cross@2001-01-01", live];
    logSignals(app.state, "AAA");
    expect(app.state.device.seen.AAA).toEqual([live]);                // the id of a signal long gone is dropped
    expect(Object.keys(app.state.log.snapshots)).toEqual(["AAA"]);
    expect(app.state.log.scorecard.AAA.kinds).toBeTruthy();           // the track record is kept with the log
    expect(app.state.log.scorecard.AAA.asOf).toBe(app.state.log.snapshots.AAA.lastSession);
    const before = app.state.log.entries.length;
    expect(before).toBeGreaterThan(0);

    await showTab(app, "log");
    await tick();
    click(app.$('#log-page [data-action="log.clear"]'));
    await tick();
    click(Sour.$$("button").filter((b) => /^(clear|delete)$/i.test(b.textContent.trim())).pop());
    await tick();
    expect(app.state.log.entries).toEqual([]);
    expect(app.state.log.snapshots).toEqual({});                      // nothing "expires" later without ever having appeared
    logSignals(app.state, "AAA");
    expect(app.state.log.entries.length).toBe(before);                // the next refresh logs what is standing, as new
    expect(app.state.log.entries.every((e) => e.event === "new" && e.initial)).toBe(true);
  });

  it("the log is filtered, paged, exported as filtered, and imported back without duplicates", async () => {
    fakeFetch({});
    const app = startSignals();
    const entries = Array.from({ length: 150 }, (_, i) => ({
      id: `e${i}`, loggedAt: "2026-03-01T09:00:00.000Z", sessionDate: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), symbol: i % 2 ? "BBB" : "AAA",
      event: i % 3 === 0 ? "expired" : "new", signalId: `golden_cross@d${i}`, kind: "golden_cross", title: "Golden cross", direction: i % 4 ? "bull" : "bear", severity: 3, price: 10 + i, detail: "d"
    }));
    app.state.portfolio.push({ id: "a", symbol: "AAA" }, { id: "b", symbol: "BBB" });
    app.state.log = { entries, snapshots: {}, scorecard: {} };
    await tick();
    await showTab(app, "log");
    await tick();
    expect(app.$$("#log-page .log-item").length).toBe(100);
    expect(app.$(".log-more").textContent).toContain("Show 50 more");
    click(app.$(".log-more"));
    await tick();
    expect(app.$$("#log-page .log-item").length).toBe(150);
    expect(app.$(".log-summary").textContent).toContain("expired");
    expect(app.$(".log-note").textContent).not.toContain("log is full");

    click(app.$('[data-action="log.filters"]'));
    await tick();
    change(app.$('[data-key="event"]'), "expired");
    await tick();
    const expired = entries.filter((e) => e.event === "expired");
    expect(app.$$("#log-page .log-item").length).toBe(expired.length);
    expect(app.$(".log-filter-toggle").textContent).toContain("Filters (1)");
    expect(app.$(".log-summary").textContent).toBe(`0 new, ${expired.length} expired, 0 lean changes`);
    change(app.$('[data-key="from"]'), "2026-03-01");
    await tick();
    const late = expired.filter((e) => e.sessionDate >= "2026-03-01");
    expect(app.$$("#log-page .log-item").length).toBe(late.length);
    change(app.$('[data-key="sort"]'), "oldest");
    await tick();
    expect(app.$(".log-item .log-when").textContent).toBe(late[0].sessionDate);

    const saved = [], real = window.saveTextFile;
    window.saveTextFile = (name, mime, text) => { saved.push({ name, mime, text }); return "download"; };
    Sour.cleanup(() => { window.saveTextFile = real; });
    click(app.$('#log-page [data-format="csv"]'));
    expect(saved[0].name).toContain("signals-log-all-filtered-");
    expect(saved[0].text.trim().split("\r\n").length).toBe(late.length + 1);   // header + what matches, not all 150
    click(app.$('#log-page [data-action="log.reset"]'));
    await tick();
    expect(app.$$("#log-page .log-item").length).toBe(100);
    click(app.$('#log-page [data-format="json"]'));
    const json = JSON.parse(saved[1].text);
    expect(saved[1].name).not.toContain("filtered");
    expect([json.count, json.entries.length, json.portfolio]).toEqual([150, 150, ["AAA", "BBB"]]);

    // Import the full export into a log that lost everything: all of it comes back, then nothing is added twice.
    app.state.log = { entries: [], snapshots: {}, scorecard: {} };
    app.state.portfolio.pop();
    await tick();
    // Reading a file takes a moment, and an async action commits its changes when it ends, a hair after its toast shows:
    // so wait for the message and for the state itself, not for a clock.
    const pick = async (text, message, done) => {
      const input = app.$('#log-page [data-action="log.import"]'), dt = new DataTransfer();
      dt.items.add(new File([text], "log.json", { type: "application/json" }));
      input.files = dt.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
      await waitFor(() => document.body.textContent.includes(message) && done(), 3000);
      await tick();
    };
    await pick(saved[1].text, "Imported 150 entries, added 1 ticker", () => app.state.log.entries.length === 150 && app.state.portfolio.length === 2);
    expect(app.state.log.entries.length).toBe(150);
    expect(app.state.portfolio.map((o) => o.symbol)).toEqual(["AAA", "BBB"]);     // the ticker that came with the file is back
    await pick(saved[1].text, "Imported 0 entries, 150 already there", () => true);
    expect(app.state.log.entries.length).toBe(150);
    await pick("{not json", "not valid JSON", () => true);
    expect(app.state.log.entries.length).toBe(150);
  });

  it("says when the log is full", async () => {
    fakeFetch({});
    const app = startSignals();
    app.state.log = { entries: Array.from({ length: LOG_LIMIT }, (_, i) => ({ id: `e${i}`, loggedAt: "2026-03-01T09:00:00.000Z", symbol: "AAA", event: "bias", biasFrom: "Quiet", biasTo: "Mixed", price: 1, detail: "d" })), snapshots: {}, scorecard: {} };
    await tick();
    await showTab(app, "log");
    await tick();
    expect(app.$(".log-note").textContent).toContain(`The log is full (${LOG_LIMIT})`);
  });

  it("calls to the free Twelve Data plan wait their turn: eight a minute, however they are made", async () => {
    const ft = fakeTimers();
    twelveCalls = [];
    let done = 0;
    const waits = Array.from({ length: 9 }, () => waitForTwelveSlot().then(() => { done++; }));
    await ft.flush();
    expect(done).toBe(8);                                             // the ninth has to wait
    await ft.advanceAsync(30000);
    expect(done).toBe(8);
    await ft.advanceAsync(31000);
    expect(done).toBe(9);
    await Promise.all(waits);
    twelveCalls = [];
  });

  it("the popup lists the newest signals on top", async () => {
    fakeFetch({});
    const app = startSignals();
    app.state.portfolio.push({ id: "a", symbol: "AAA" });
    app.state.series.AAA = { candles: candlesOf(wiggle(221, 100)), fetchedAt: Date.now(), source: "t" };   // flips across its averages day after day
    await tick();
    click(app.$(".feed-card .feed-item"));
    await tick();
    const dates = app.$$("#detail-modal .sig-card .feed-when").map((n) => n.textContent.split(" · ")[1].trim());
    expect(dates.length).toBeGreaterThan(2);
    expect(new Set(dates).size).toBeGreaterThan(1);
    expect(dates).toEqual([...dates].sort().reverse());               // newest first, whatever the importance
  });

  it("a card has the ticker, status and importance on its first row, the signal's name on the second", async () => {
    fakeFetch({});
    const app = startSignals();
    app.state.portfolio.push({ id: "a", symbol: "AAA" });
    app.state.series.AAA = { candles: candlesOf(Array(40).fill(100).concat([103, 99, 99, 99, 99])), fetchedAt: Date.now(), source: "t" };
    app.state.device.seen.AAA = [detectSignals(app.state.series.AAA.candles)[0].id];
    await tick();
    const card = app.$(".feed-card");
    const top = card.querySelector(".feed-top"), name = card.querySelector(".feed-sigrow");
    expect(top.querySelector(".feed-name strong").textContent).toBe("AAA");
    expect(top.querySelector(".feed-name .trend")).toBeTruthy();                       // the arrow
    expect(top.querySelector(".feed-name .new-pill, .feed-name .seen-pill")).toBeTruthy();
    expect(top.querySelector(".imp")).toBeTruthy();
    expect(top.querySelector(".feed-sig")).toBe(null);                                // the name is not crowding the first row
    expect(name.previousElementSibling).toBe(top);                                    // it is the second row
    expect(name.querySelector(".feed-sig").textContent.length).toBeGreaterThan(5);
    const meta = card.querySelector(".feed-meta");
    expect(meta.querySelector(".feed-when").textContent).toContain("session");
    expect(meta.querySelector(".feed-more").textContent).toContain("What does it mean");
    expect(card.querySelector(".feed-foot")).toBe(null);                              // nothing extra to say: no third strip
    click(card.querySelector(".feed-item"));                                          // the popup card follows the same layout
    await tick();
    const pop = app.$("#detail-modal .sig-card");
    expect(pop.querySelector(".feed-top .imp")).toBeTruthy();
    expect(pop.querySelector(".feed-top .new-pill, .feed-top .seen-pill")).toBeTruthy();
    expect(pop.querySelector(".feed-top .feed-sig")).toBe(null);
    expect(pop.querySelector(".feed-top").nextElementSibling.className).toContain("feed-sig");
  });

  it("an explanation links to the full guide for that signal, which opens on it", async () => {
    fakeFetch({});
    const app = startSignals();
    app.state.portfolio.push({ id: "a", symbol: "AAA" });
    app.state.series.AAA = goodSeries();
    await tick();
    click(app.$(".feed-card .feed-item"));
    await tick();
    const link = app.$('#detail-modal .explain [data-action="guide.show"]');
    expect(link).toBeTruthy();
    const kind = link.dataset.kind;
    expect(link.textContent).toContain(SIGNAL_INFO[kind].title);
    expect(app.state.device.tab).toBe("signals");
    click(link);
    await sleep(100);
    await tick();
    expect(app.$("#detail-modal.open")).toBe(null);                   // the popup steps aside
    expect(app.state.device.tab).toBe("learn");                       // and you are in the Learn section, on the guide
    expect(app.$('[role="tab"][data-tab="learn"]').getAttribute("aria-selected")).toBe("true");
    expect(app.state.device.guideKind).toBe(kind);
    const open = app.$(`#learn-page [data-guide="${kind}"]`);
    expect(open.querySelector(".guide-more")).toBeTruthy();           // the long version is already open
    expect(open.querySelector('[data-action="guide.show"]')).toBe(null);   // no link to itself
  });

  it("the guide opens a signal to its long version, and the dictionary is its sibling in Learn", async () => {
    fakeFetch({});
    const app = startSignals();
    await showTab(app, "learn");
    await tick();
    click(app.$("#learn-page .guide-dict-link"));                     // the words it uses have a dictionary
    await tick();
    expect(app.state.device.learnTab).toBe("dictionary");
    expect(app.$$("#learn-page .dict-card").length).toBe(DICTIONARY.length);
    expect(app.$('#learn-page [data-action="learn.tab"][aria-selected="true"]').dataset.tab).toBe("dictionary");
    await learnTab(app, "guide");                                     // and the two are sub-tabs of one page
    expect(app.$$("#learn-page .sig-card").length).toBe(KIND_ORDER.length);
    click(app.$('#learn-page [data-action="guide.toggle"][data-kind="rsi_oversold_exit"]'));
    await tick();
    const more = app.$('#learn-page [data-guide="rsi_oversold_exit"] .guide-more');
    expect(more.querySelector("h4").textContent).toContain("RSI (relative strength index), in plain words");
    expect(more.textContent).toContain("An example");
    expect(more.textContent).toContain("How people use it");
    expect(more.textContent).toContain("Check before you act");
    expect(more.textContent).toContain("Common mistakes");
    expect(more.textContent).toContain(GUIDE.rsi_oversold_exit.example);
    const g = GUIDE.rsi_oversold_exit;
    expect(more.querySelectorAll(".guide-list li").length).toBe(g.use.length + g.check.length + g.mistakes.length);
    expect(app.$$("#learn-page .guide-more").length).toBe(1);        // one open at a time
  });

  it("the dictionary: search, filters, a card per term, saved terms, and links from the texts open the card", async () => {
    fakeFetch({});
    const app = startSignals();
    await showTab(app, "learn"); await learnTab(app, "dictionary");
    await tick();
    const cards = () => app.$$("#learn-page .dict-card strong").map((n) => n.textContent);
    expect(cards().length).toBe(DICTIONARY.length);
    expect(cards()).toEqual([...cards()].sort((a, b) => a.replace(/^[^A-Za-z]+/, "").localeCompare(b.replace(/^[^A-Za-z]+/, ""))));   // A to Z, "50-day average" under D

    type(app.$("#learn-page .search-input"), "bollinger");
    await tick();
    expect(cards()).toEqual(["Bollinger bands"]);
    type(app.$("#learn-page .search-input"), "zzz");
    await tick();
    expect(app.$("#learn-page .cl-empty").textContent).toContain("No term matches");
    type(app.$("#learn-page .search-input"), "");
    await tick();

    click(app.$('#learn-page [data-action="dict.cat"][data-val="Volume"]'));
    await tick();
    expect(cards()).toEqual(["Volume", "Volume surge"]);
    click(app.$('#learn-page [data-action="dict.cat"][data-val="ALL"]'));
    click(app.$('#learn-page [data-action="dict.alpha"][data-val="N-Z"]'));
    await tick();
    expect(cards().length).toBeGreaterThan(3);
    expect(cards().every((t) => t.replace(/^[^A-Za-z]+/, "").charAt(0).toUpperCase() >= "N")).toBe(true);
    click(app.$('#learn-page [data-action="dict.alpha"][data-val="ALL"]'));
    await tick();

    click(app.$('#learn-page [data-action="term.save"][data-term="rsi"]'));
    await tick();
    expect(app.state.device.dictSaved).toEqual(["rsi"]);
    click(app.$('#learn-page [data-action="dict.cat"][data-val="SAVED"]'));
    await tick();
    expect(cards()).toEqual(["RSI (relative strength index)"]);
    click(app.$('#learn-page [data-action="term.save"][data-term="rsi"]'));          // tap again: not saved
    await tick();
    expect(app.state.device.dictSaved).toEqual([]);
    expect(app.$("#learn-page .cl-empty").textContent).toContain("No saved terms yet");
    click(app.$('#learn-page [data-action="dict.cat"][data-val="ALL"]'));
    await tick();

    click(app.$('#learn-page [data-action="term.open"][data-term="macd"]'));          // a card opens over the dictionary
    await tick();
    expect(app.$("#term-modal.open")).toBeTruthy();
    expect(app.$("#term-modal-title").textContent).toBe("MACD");
    const body = app.$("#term-modal").textContent;
    for (const part of ["In plain English", "Everyday analogy", "Common beginner trap", "Where the app uses it"]) expect(body).toContain(part);
    expect(app.$("#term-modal .term-diagram svg")).toBeTruthy();
    click(app.$('#term-modal [data-action="guide.show"][data-kind="macd_bull"]'));    // from a card to the guide
    await sleep(100);
    await tick();
    expect(app.$("#term-modal.open")).toBe(null);                     // the card steps aside
    expect(app.state.device.tab).toBe("learn");
    expect(app.state.device.learnTab).toBe("guide");                  // and you land in the guide, not the dictionary
    expect(app.state.device.guideKind).toBe("macd_bull");
    expect(app.$('#learn-page [data-guide="macd_bull"] .guide-more')).toBeTruthy();
  });

  it("a word in an explanation is a link to its dictionary card, once, and the card opens over the popup", async () => {
    fakeFetch({});
    const app = startSignals();
    app.state.portfolio.push({ id: "a", symbol: "AAA" });
    app.state.series.AAA = goodSeries();
    await tick();
    click(app.$(".feed-card .feed-item"));
    await tick();
    const links = app.$$("#detail-modal .explain .term-link");
    expect(links.length).toBeGreaterThan(0);
    const ids = links.map((l) => l.dataset.term);
    expect(new Set(ids).size).toBe(ids.length);                       // each word linked once
    expect(ids.every((id) => DICTIONARY.some((e) => e.id === id))).toBe(true);
    click(links[0]);
    await tick();
    expect(app.$("#term-modal.open")).toBeTruthy();
    expect(app.$("#detail-modal.open")).toBeTruthy();                 // the popup is still there underneath
    expect(app.$("#term-modal-title").textContent).toBe(DICTIONARY.find((e) => e.id === ids[0]).term);
    app.modal.close("term-modal");
    // The long guide links its words too, and its text is never turned into markup.
    await showTab(app, "learn");
    click(app.$('#learn-page [data-kind="rsi_oversold_exit"]'));
    await tick();
    expect(app.$$("#learn-page .guide-more .term-link").length).toBeGreaterThan(2);
    expect(app.$("#learn-page .guide-more script")).toBe(null);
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

    await showTab(app, "log");                                        // the Log has its own picker: it is not tied to the feed's
    expect(app.$("#log-scope").value).toBe("");
    await showTab(app, "signals");                                    // and coming back, the feed is still on the stock you picked
    expect(app.$("#feed-stock").value).toBe("BBB");
    expect(app.$$(".feed-card").length).toBe(forStock("BBB"));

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

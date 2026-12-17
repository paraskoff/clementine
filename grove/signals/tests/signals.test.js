// Run:  ./build.sh grove/signals --tests && ./sour/sour.sh --headless out/signals.test.html
// These call the pure functions (js/helpers.js, js/indicators.js, js/signals.js) directly. No app, no notebook, no network.

const DAY = 86400, START = 1700000000;
const candlesOf = (closes, volumes) => cleanCandles({
  t: closes.map((_, i) => START + i * DAY), c: closes, h: closes, l: closes, v: volumes || closes.map(() => 1000)
});
const wiggle = (n, base) => Array.from({ length: n }, (_, i) => base + (i % 2));          // 100, 101, 100, ...
const ramp = (from, to, n) => Array.from({ length: n }, (_, i) => from + ((to - from) * i) / (n - 1));
const kinds = (list) => list.map((s) => s.kind);
const match = (actual, expected) => { for (const k of Object.keys(expected)) expect(actual[k]).toEqual(expected[k]); };

describe("Signals: indicators", () => {
  it("sma is the mean of the last n values, null before that", () => {
    expect(sma([1, 2, 3, 4, 5], 3)).toEqual([null, null, 2, 3, 4]);
  });

  it("ema starts from the sma and weighs recent values more", () => {
    expect(ema([1, 2, 3, 4, 5], 3)).toEqual([null, null, 2, 3, 4]);
    const e = ema([1, 1, 1, 10], 3);
    expect(e[3]).toBeCloseTo(5.5, 6);                 // 10 * 0.5 + 1 * 0.5
  });

  it("rsi is 100 for a steady rise, 0 for a steady fall and 50 for nothing", () => {
    expect(rsi(ramp(1, 40, 40)).pop()).toBe(100);
    expect(rsi(ramp(40, 1, 40)).pop()).toBe(0);
    expect(rsi(Array(40).fill(7)).pop()).toBe(50);
    expect(rsi([1, 2, 3])).toEqual([null, null, null]);
  });

  it("bollinger bands collapse onto the average when the price never moves", () => {
    const b = bollinger(Array(30).fill(10));
    expect([b.mid[29], b.upper[29], b.lower[29]]).toEqual([10, 10, 10]);
    expect(b.upper[18]).toBe(null);
  });

  it("macd line is the fast ema minus the slow ema", () => {
    const m = macd(ramp(1, 100, 80));
    expect(m.line[24]).toBe(null);
    expect(m.line[25]).toBeGreaterThan(0);            // a rising price: fast average above slow average
    expect(m.signal[33]).not.toBe(null);
  });

  it("crossing reports the direction of a cross between two bars, or 0", () => {
    expect(crossing([1, 3], [2, 2], 1)).toBe(1);
    expect(crossing([3, 1], [2, 2], 1)).toBe(-1);
    expect(crossing([3, 4], [2, 2], 1)).toBe(0);
    expect(crossing([null, 4], [2, 2], 1)).toBe(0);
  });

  it("volumeRatio compares a day with the average of the 20 before it", () => {
    const v = Array(20).fill(100).concat([300]);
    expect(volumeRatio(v, 20)).toBe(3);
    expect(volumeRatio(v, 5)).toBe(null);
  });
});

describe("Signals: helpers", () => {
  it("cleanCandles drops rows without a time or a close, fills gaps and sorts", () => {
    const c = cleanCandles({ t: [3, 1, 2, null], c: [30, 10, null, 5], h: [31, null, 0, 0], l: [29, 9, 0, 0], v: [300, 100, 0, 0] });
    expect(c.t).toEqual([1, 3]);
    expect(c.c).toEqual([10, 30]);
    expect(c.h).toEqual([10, 31]);                    // a missing high is the close
    expect(c.v).toEqual([100, 300]);
  });

  it("parseYahooChart and parseFinnhubCandles read their payloads and refuse the rest", () => {
    const y = parseYahooChart({ chart: { result: [{ timestamp: [1, 2], indicators: { quote: [{ close: [5, null], high: [6, 6], low: [4, 4], volume: [9, 9] }] } }] } });
    expect(y.c).toEqual([5]);
    expect(parseYahooChart({ chart: { result: null } })).toBe(null);
    expect(parseFinnhubCandles({ s: "ok", t: [1, 2], c: [3, 4], h: [3, 4], l: [3, 4], v: [1, 1] }).c).toEqual([3, 4]);
    expect(parseFinnhubCandles({ s: "no_data" })).toBe(null);
  });

  it("parseTwelveData reads string values in any order and refuses an error payload", () => {
    const c = parseTwelveData({ status: "ok", values: [{ datetime: "2024-01-03", close: "11", high: "12", low: "9", volume: "50" }, { datetime: "2024-01-02", close: "10", high: "", low: "", volume: null }] });
    expect(c.c).toEqual([10, 11]);
    expect(c.t[0]).toBe(Date.UTC(2024, 0, 2) / 1000);
    expect([c.h[0], c.l[0], c.v[0]]).toEqual([10, 10, 0]);
    expect(parseTwelveData({ status: "error", code: 401, message: "bad key" })).toBe(null);
  });

  it("normalizePortfolio upper-cases, drops bad symbols and duplicates", () => {
    const rows = normalizePortfolio([{ id: "a", symbol: " msft " }, { symbol: "MSFT" }, { symbol: "bad symbol!" }, { symbol: "aapl" }, null]);
    expect(rows.map((r) => r.symbol)).toEqual(["MSFT", "AAPL"]);
    expect(rows[0].id).toBe("a");
    expect(normalizePortfolio("nope")).toEqual([]);
  });

  it("isFresh is true for a good series under 24 hours old", () => {
    const s = { candles: candlesOf(wiggle(40, 100)), fetchedAt: 1000 };
    expect(isFresh(s, 1000 + CACHE_TTL_MS - 1)).toBe(true);
    expect(isFresh(s, 1000 + CACHE_TTL_MS)).toBe(false);
    expect(isFresh({ error: true, fetchedAt: 1000 }, 1001)).toBe(false);
  });

  it("lastMove is the last close and the change since the one before", () => {
    const m = lastMove(candlesOf([100, 110]));
    expect([m.price, Math.round(m.dp)]).toEqual([110, 10]);
  });
});

describe("Signals: detection", () => {
  it("a series that does nothing has no signals", () => {
    expect(detectSignals(candlesOf(Array(260).fill(100)))).toEqual([]);
    expect(detectSignals(candlesOf([1, 2, 3]))).toEqual([]);          // too short to say anything
  });

  it("finds a golden cross when it happened in the last sessions, and not a month later", () => {
    const closes = ramp(100, 70, 200).concat(ramp(70, 130, 110));
    const full = candlesOf(closes), a = analyze(full);
    let at = -1;
    for (let i = 1; i < closes.length; i++) if (crossing(a.s50, a.s200, i) === 1) { at = i; break; }
    expect(at).toBeGreaterThan(0);
    const cut = (end) => candlesOf(closes.slice(0, end));
    const found = detectSignals(cut(at + 1)).find((s) => s.kind === "golden_cross");
    expect(found.direction).toBe("bull");
    expect(found.severity).toBe(3);
    expect(found.what).toContain("50-day average");
    expect(kinds(detectSignals(cut(at + 30)))).not.toContain("golden_cross");
  });

  it("finds a death cross the same way, bearish", () => {
    const closes = ramp(70, 100, 200).concat(ramp(100, 40, 110));
    const a = analyze(candlesOf(closes));
    let at = -1;
    for (let i = 1; i < closes.length; i++) if (crossing(a.s50, a.s200, i) === -1) { at = i; break; }
    expect(at).toBeGreaterThan(0);
    const found = detectSignals(candlesOf(closes.slice(0, at + 1))).find((s) => s.kind === "death_cross");
    expect(found.direction).toBe("bear");
  });

  it("finds a 52-week high, and notes strong volume", () => {
    const closes = wiggle(200, 100).concat([150]);
    const volumes = Array(200).fill(1000).concat([2000]);
    const s = detectSignals(candlesOf(closes, volumes)).find((x) => x.kind === "high_52w");
    expect(s.severity).toBe(3);
    expect(s.what).toContain("previous 200-session high of $101.00");        // honest about a history shorter than a year
    expect(s.what).toContain("2.0× the usual");
  });

  it("finds a 52-week low", () => {
    expect(kinds(detectSignals(candlesOf(wiggle(200, 100).concat([60]))))).toContain("low_52w");
  });

  it("finds RSI leaving oversold after a long fall", () => {
    const closes = ramp(200, 100, 120).concat([160]);
    const s = detectSignals(candlesOf(closes)).find((x) => x.kind === "rsi_oversold_exit");
    expect(s.direction).toBe("bull");
    expect(s.what).toContain("back above 30");
  });

  it("finds RSI leaving overbought after a long rise", () => {
    const closes = ramp(100, 200, 120).concat([140]);
    expect(kinds(detectSignals(candlesOf(closes)))).toContain("rsi_overbought_exit");
  });

  it("finds a volume surge with a 3% move, and ignores a surge without a move", () => {
    const base = wiggle(60, 100), vol = Array(60).fill(1000);
    const up = detectSignals(candlesOf(base.concat([106]), vol.concat([3000]))).find((s) => s.kind === "volume_surge_up");
    expect(up.what).toContain("3.0× the usual volume");
    expect(kinds(detectSignals(candlesOf(base.concat([101]), vol.concat([3000]))))).not.toContain("volume_surge_up");
  });

  it("a MACD cross that agrees with the trend is more important than one that does not", () => {
    // Rises, dips, then turns up again: MACD turns up while the price is back above its 50-day average.
    const agree = ramp(100, 160, 120).concat(ramp(160, 150, 15), ramp(150, 175, 25));
    const a = analyze(candlesOf(agree));
    let at = -1;
    for (let i = 100; i < agree.length; i++) if (crossing(a.macd.line, a.macd.signal, i) === 1) at = i;
    expect(at).toBeGreaterThan(0);
    const s = detectSignals(candlesOf(agree.slice(0, at + 1))).find((x) => x.kind === "macd_bull");
    expect(s.severity).toBe(3);
    expect(s.what).toContain("agrees with the trend");
  });

  it("keeps the newest signal of each kind and gives each an id with its date", () => {
    const list = detectSignals(candlesOf(wiggle(200, 100).concat([150])));
    expect(new Set(kinds(list)).size).toBe(list.length);
    expect(list[0].id).toBe(`${list[0].kind}@${list[0].date}`);
  });

  it("ranks by importance, then recency", () => {
    const list = rankSignals([
      { kind: "sma20_up", severity: 1, date: "2026-02-10" }, { kind: "sma50_up", severity: 2, date: "2026-02-06" },
      { kind: "bb_break_up", severity: 2, date: "2026-02-09" }, { kind: "golden_cross", severity: 3, date: "2026-02-01" }
    ]);
    expect(kinds(list)).toEqual(["golden_cross", "bb_break_up", "sma50_up", "sma20_up"]);
  });

  it("orders signals of different tickers by their real date, not by how many sessions ago", () => {
    const a = { symbol: "AAA", kind: "sma50_up", severity: 2, date: "2026-02-09", age: 1 };
    const b = { symbol: "BBB", kind: "sma50_up", severity: 2, date: "2026-02-10", age: 1 };   // same age, newer date (its history ends later)
    expect(rankSignals([a, b]).map((s) => s.symbol)).toEqual(["BBB", "AAA"]);
    const c = { symbol: "CCC", kind: "golden_cross", severity: 3, date: "2026-01-30", age: 9 };
    expect(rankSignals([b, c]).map((s) => s.symbol)).toEqual(["CCC", "BBB"]);                  // importance first
    expect(sortNewest([c, a, b]).map((s) => s.symbol)).toEqual(["BBB", "AAA", "CCC"]);          // newest first, whatever the importance
    expect(sortNewest([{ ...a, symbol: "ZZZ", severity: 1 }, a]).map((s) => s.symbol)).toEqual(["AAA", "ZZZ"]);   // same date: more important first
    expect(sortFeed([c, b], "newest")[0].symbol).toBe("BBB");
    expect(sortFeed([c, b], "importance")[0].symbol).toBe("CCC");
    expect(sortFeed([c, b])[0].symbol).toBe("CCC");
  });

  it("a signal's window depends on its importance, and an unseen one stays up to 20 sessions", () => {
    const closes = ramp(100, 70, 200).concat(ramp(70, 130, 110));
    const a = analyze(candlesOf(closes));
    let at = -1;
    for (let i = 1; i < closes.length; i++) if (crossing(a.s50, a.s200, i) === 1) { at = i; break; }
    const golden = (age) => detectSignals(candlesOf(closes.slice(0, at + 1 + age))).find((s) => s.kind === "golden_cross");
    expect(golden(0).age).toBe(0);
    expect(golden(12).age).toBe(12);
    expect(golden(20).age).toBe(20);
    expect(golden(21)).toBe(undefined);                                // too old even if unseen
    const sig = (age) => ({ ...golden(age) });
    expect(isActive(sig(10), [sig(10).id])).toBe(true);                // high importance: 10 sessions
    expect(isActive(sig(11), [sig(11).id])).toBe(false);               // seen and past its window
    expect(isActive(sig(11), [])).toBe(true);                          // not seen yet: still listed
    expect(isActive(sig(20), undefined)).toBe(true);
    expect(isActive({ severity: 1, age: 3, id: "x" }, ["x"])).toBe(true);
    expect(isActive({ severity: 1, age: 4, id: "x" }, ["x"])).toBe(false);
    expect(isActive({ severity: 2, age: 5, id: "x" }, ["x"])).toBe(true);
    expect(isActive({ severity: 2, age: 6, id: "x" }, ["x"])).toBe(false);
  });

  it("the picked stock counts only while the picker is shown and the ticker is still in the portfolio", () => {
    const folio = (n) => Array.from({ length: n }, (_, i) => ({ symbol: "S" + i }));
    expect(activeStock({ feedStock: "S1" }, folio(FEED_STOCK_MIN))).toBe("S1");
    expect(activeStock({ feedStock: "S1" }, folio(FEED_STOCK_MIN - 1))).toBe("");     // picker hidden: no stale filter
    expect(activeStock({ feedStock: "GONE" }, folio(FEED_STOCK_MIN + 2))).toBe("");   // removed ticker
    expect(activeStock({ feedStock: "" }, folio(6))).toBe("");
    expect(activeStock({}, folio(6))).toBe("");
  });

  it("ageLabel says how many sessions ago", () => {
    expect([ageLabel(0), ageLabel(1), ageLabel(7)]).toEqual(["latest session", "1 session ago", "7 sessions ago"]);
  });

  it("filterFeed narrows to bullish or bearish, and anything else means all", () => {
    const feed = [{ direction: "bull", isNew: true }, { direction: "bear", isNew: false }, { direction: "bull", isNew: false }];
    expect([filterFeed(feed, "all").length, filterFeed(feed, "bull").length, filterFeed(feed, "bear").length, filterFeed(feed, "new").length]).toEqual([3, 2, 1, 3]);
  });

  it("summarize leans bullish, bearish, mixed or quiet", () => {
    expect(summarize([]).label).toBe("Quiet");
    expect(summarize([{ direction: "bull", severity: 3 }, { direction: "bull", severity: 1 }]).bias).toBe("bull");
    expect(summarize([{ direction: "bear", severity: 2 }]).bias).toBe("bear");
    expect(summarize([{ direction: "bear", severity: 2 }, { direction: "bull", severity: 2 }]).label).toBe("Mixed");
  });

  it("portfolioFeed merges the portfolio's signals and flags the ones not seen yet", () => {
    const series = { UP: { candles: candlesOf(wiggle(200, 100).concat([150])), fetchedAt: 1, source: "t" } };
    const portfolio = [{ id: "a", symbol: "UP" }, { id: "b", symbol: "MISSING" }];
    const first = portfolioFeed(portfolio, series, {});
    expect(first.length).toBeGreaterThan(0);
    expect(first.every((s) => s.symbol === "UP" && s.isNew && s.stockId === "a")).toBe(true);
    const seen = { UP: first.map((s) => s.id) };
    expect(portfolioFeed(portfolio, series, seen).some((s) => s.isNew)).toBe(false);
  });
});

describe("Signals: the log", () => {
  const rising = ramp(100, 70, 200).concat(ramp(70, 130, 110));
  let goldenAt = -1;
  { const a = analyze(candlesOf(rising)); for (let i = 1; i < rising.length; i++) if (crossing(a.s50, a.s200, i) === 1) { goldenAt = i; break; } }
  const upTo = (end) => candlesOf(rising.slice(0, end));
  const T1 = "2026-01-01T10:00:00.000Z", T2 = "2026-01-02T10:00:00.000Z";

  it("the first look logs what is standing as initial, and the same history again logs nothing", () => {
    const first = diffSignals(undefined, upTo(goldenAt + 1), "AAA", T1);
    expect(first.entries.length).toBeGreaterThan(0);
    expect(first.entries.every((e) => e.event === "new" && e.initial && e.symbol === "AAA" && e.loggedAt === T1)).toBe(true);
    expect(first.entries.map((e) => e.kind)).toContain("golden_cross");
    expect(first.snapshot.signals[first.entries[0].signalId]).toBeTruthy();
    expect(diffSignals(first.snapshot, upTo(goldenAt + 1), "AAA", T2).entries).toEqual([]);
  });

  it("logs a signal that appears, and one that leaves its window", () => {
    const before = diffSignals(undefined, upTo(goldenAt), "AAA", T1);                  // the bar before the cross
    expect(before.entries.map((e) => e.kind)).not.toContain("golden_cross");
    const fired = diffSignals(before.snapshot, upTo(goldenAt + 1), "AAA", T2);
    const golden = fired.entries.find((e) => e.kind === "golden_cross");
    match(golden, { event: "new", initial: false, direction: "bull", severity: 3 });
    expect(golden.detail).toContain("50-day average");
    expect(golden.price).toBeGreaterThan(0);
    const later = diffSignals(fired.snapshot, upTo(goldenAt + 1 + 11), "AAA", "2026-01-20T10:00:00.000Z");   // 11 sessions on: past the 10 of a high signal
    match(later.entries.find((e) => e.kind === "golden_cross"), { event: "expired", signalDate: golden.signalDate });
  });

  it("logs a change of the overall lean", () => {
    const snap = { bias: "Bullish", signals: {} };
    const e = diffSignals(snap, candlesOf(Array(60).fill(100)), "AAA", T1).entries;
    expect(e).toHaveLength(1);
    match(e[0], { event: "bias", biasFrom: "Bullish", biasTo: "Quiet" });
  });

  it("logToCsv writes a header, escapes commas and quotes, and puts the oldest first", () => {
    const csv = logToCsv([
      { loggedAt: T2, symbol: "B", event: "new", title: 'Say "hi", ok', kind: "k", direction: "bull", severity: 3, signalDate: "2026-01-02", price: 12.5, detail: "line" },
      { loggedAt: T1, symbol: "A", event: "bias", biasFrom: "Quiet", biasTo: "Bullish", price: 10, detail: "lean" }
    ]);
    const lines = csv.replace("﻿", "").trim().split("\r\n");
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(lines[0]).toBe(LOG_COLUMNS.join(","));
    expect(lines[1].startsWith(`${T1},,A,bias`)).toBe(true);                   // logged_at, then the (here empty) session_date
    expect(lines[2]).toContain('"Say ""hi"", ok"');
    expect(lines[2]).toContain(",High,");
    expect(lines).toHaveLength(3);
  });

  it("logFor picks a ticker newest first, and the file name says what it holds", () => {
    const entries = [{ symbol: "A", loggedAt: T1 }, { symbol: "B", loggedAt: T2 }, { symbol: "A", loggedAt: T2 }];
    expect(logFor(entries, "A").map((e) => e.loggedAt)).toEqual([T2, T1]);
    expect(logFor(entries, "").length).toBe(3);
    expect(logFileBase("BRK.B", T1)).toBe("signals-log-BRK.B-2026-01-01");
    expect(logFileBase("", T1)).toBe("signals-log-all-2026-01-01");
    match(JSON.parse(logToJson([entries[0]], "A", T1)), { app: "signals", scope: "A", count: 1 });
  });
});

describe("Signals: history, confluence and the rules", () => {
  const rising = ramp(100, 70, 200).concat(ramp(70, 130, 110));
  const flatThen = (tail) => Array(40).fill(100).concat(tail);             // 40 quiet sessions, then the story

  it("scans the whole saved history, oldest first, remembered, and the feed is its recent end", () => {
    const c = candlesOf(rising), hist = scanHistory(c), n = rising.length, recent = detectSignals(c);
    expect(hist.length).toBeGreaterThan(recent.length);
    expect(hist.every((h, k) => k === 0 || hist[k - 1].index <= h.index)).toBe(true);
    expect(hist.every((h) => h.age === n - 1 - h.index && h.id === `${h.kind}@${h.date}`)).toBe(true);
    expect(hist.some((h) => h.age > UNSEEN_WINDOW)).toBe(true);        // the months the feed no longer shows
    expect(recent.every((s) => s.age <= UNSEEN_WINDOW)).toBe(true);
    expect(scanHistory(c)).toBe(scanHistory(c));                       // the same series is scanned once
    expect(scanHistory(candlesOf([1, 2, 3]))).toEqual([]);
    expect(scanHistory(null)).toEqual([]);
  });

  it("standingAt replays what was standing on any session", () => {
    const hist = scanHistory(candlesOf(rising)), g = hist.find((h) => h.kind === "golden_cross");
    expect(kinds(standingAt(hist, g.index - 1))).not.toContain("golden_cross");
    expect(standingAt(hist, g.index).find((s) => s.kind === "golden_cross").age).toBe(0);
    expect(kinds(standingAt(hist, g.index + 10))).toContain("golden_cross");         // a High signal lasts 10 sessions
    expect(kinds(standingAt(hist, g.index + 11))).not.toContain("golden_cross");
  });

  it("the 52-week label says how many sessions it really looked back", () => {
    const short = detectSignals(candlesOf(wiggle(200, 100).concat([150]))).find((s) => s.kind === "high_52w");
    expect(short.what).toContain("200-session high");
    const full = detectSignals(candlesOf(wiggle(300, 100).concat([150]))).find((s) => s.kind === "high_52w");
    expect(full.what).toContain("previous 52-week high");
  });

  it("confluence: several signals one way within five sessions, adding up to enough importance", () => {
    const s = (id, direction, severity, age) => ({ id, direction, severity, age });
    const one = confluenceClusters([s("a", "bull", 3, 1), s("b", "bull", 1, 3), s("c", "bear", 3, 2)]);
    expect(one).toHaveLength(1);
    match(one[0], { direction: "bull", count: 2, score: 4 });
    expect(one[0].ids).toEqual(["a", "b"]);
    expect(confluenceClusters([s("a", "bull", 1, 0), s("b", "bull", 1, 2)])).toEqual([]);        // two Low signals are not a conviction
    expect(confluenceClusters([s("a", "bull", 3, 0), s("b", "bull", 3, 7)])).toEqual([]);        // too far apart
    expect(confluenceClusters([s("a", "bull", 3, 0), s("b", "bull", 2, 4), s("c", "bull", 2, 8)])[0].count).toBe(3);   // chains: 0-4-8
    expect(confluenceClusters([{ id: "x", direction: "bull", severity: 3 }, { id: "y", direction: "bull", severity: 3 }])).toEqual([]);   // no ages, no clusters
  });

  it("a confluence cluster adds a point to the lean", () => {
    const base = [{ id: "a", direction: "bull", severity: 2, age: 0 }, { id: "b", direction: "bull", severity: 2, age: 9 }];   // far apart: 4 points
    expect(summarize(base).score).toBe(4);
    const near = [{ id: "a", direction: "bull", severity: 2, age: 0 }, { id: "b", direction: "bull", severity: 2, age: 2 }];
    expect(summarize(near).score).toBe(5);
    expect(summarize([{ id: "a", direction: "bear", severity: 2, age: 0 }, { id: "b", direction: "bear", severity: 2, age: 1 }]).score).toBe(-5);
  });

  it("portfolioFeed marks signals in a cluster, and filterFeed can pick just those", () => {
    const series = { UP: { candles: candlesOf(wiggle(200, 100).concat([150])), fetchedAt: 1, source: "t" } };
    const feed = portfolioFeed([{ id: "a", symbol: "UP" }], series, {});
    const inCluster = feed.filter((s) => s.confluence);
    expect(inCluster.length).toBeGreaterThan(1);
    expect(inCluster.every((s) => s.confluence.count >= 2 && s.confluence.score >= CONFLUENCE_MIN_SCORE)).toBe(true);
    expect(filterFeed(feed, "conf").length).toBe(inCluster.length);
  });

  it("the confirmation rule waits for a second close across the 20-day average", () => {
    const fake = flatThen([103, 99, 99, 99, 99]);                       // pokes through and falls back
    const real = flatThen([103, 104, 104, 104, 104]);                   // goes through and stays
    const has = (c, opts) => scanHistory(candlesOf(c), opts).filter((h) => h.kind === "sma20_up");
    expect(has(fake).length).toBe(1);                                   // the plain rule fires on the poke
    expect(has(fake, { confirmSma: true })).toEqual([]);                // the careful one does not
    expect(has(real).map((h) => h.index)).toEqual([40]);
    const confirmed = has(real, { confirmSma: true });
    expect(confirmed.map((h) => h.index)).toEqual([41]);                // one session later
    expect(confirmed[0].what).toContain("second close in a row");
    expect(scanHistory(candlesOf(real)) === scanHistory(candlesOf(real), { confirmSma: true })).toBe(false);   // not mixed up in the memory
    expect(signalOpts({ prefs: { confirmSma: true } })).toEqual({ confirmSma: true });
    expect(signalOpts({})).toEqual({ confirmSma: false });
  });

  it("digestFeed folds the Low signals of a stock when there are two or more", () => {
    const low = (symbol, kind) => ({ symbol, stockId: symbol.toLowerCase(), kind, severity: 1 });
    const out = digestFeed([{ symbol: "A", severity: 3, kind: "x" }, low("A", "sma20_up"), low("B", "sma20_up"), low("A", "macd_bear")]);
    expect(out.map((x) => (x.digest ? `digest:${x.symbol}:${x.signals.length}` : `${x.symbol}${x.severity}`))).toEqual(["A3", "digest:A:2", "B1"]);
    expect(out[1].stockId).toBe("a");
  });

  it("recentScores gives the lean of each of the last sessions, as it stood then", () => {
    const c = candlesOf(rising), cells = recentScores(c, undefined, 10), hist = scanHistory(c), n = rising.length;
    expect(cells).toHaveLength(10);
    expect(cells[9].date).toBe(isoDate(c.t[n - 1]));
    cells.forEach((cell, k) => { const j = n - 10 + k; expect(cell.score).toBe(summarize(standingAt(hist, j)).score); });
    expect(recentScores(candlesOf([1, 2, 3]), undefined, 10)).toEqual([]);
  });
});

describe("Signals: the scorecard", () => {
  const up = Array(40).fill(100).concat([103], ramp(104, 112, 10));    // a bullish poke through at bar 40, then it keeps going
  const down = Array(40).fill(100).concat([97], ramp(96, 88, 10));

  it("measures what the price did HORIZON sessions after each signal", () => {
    const bull = scoreHistory(candlesOf(up)).kinds.sma20_up;
    expect([bull.n, bull.wins]).toEqual([1, 1]);
    expect(bull.rets[0]).toBeCloseTo(((up[40 + SCORE_HORIZON] - 103) / 103) * 100, 2);
    const bear = scoreHistory(candlesOf(down)).kinds.sma20_down;
    expect([bear.n, bear.wins]).toEqual([1, 1]);                       // lower after a bearish signal is a win
    expect(bear.rets[0]).toBeLessThan(0);
  });

  it("a signal too recent to judge is pending, not counted", () => {
    const recent = scoreHistory(candlesOf(Array(40).fill(100).concat([103, 104, 104]))).kinds.sma20_up;
    expect([recent.n, recent.pending]).toEqual([0, 1]);
  });

  it("a signal that did the opposite is a case without a win", () => {
    const fail = scoreHistory(candlesOf(Array(40).fill(100).concat([103], ramp(102, 92, 10)))).kinds.sma20_up;
    expect([fail.n, fail.wins]).toEqual([1, 0]);
  });

  it("merges scores, trims what is saved, and falls back to the saved copy when the history is gone", () => {
    const a = scoreHistory(candlesOf(up)), b = scoreHistory(candlesOf(up));
    const both = mergeScores([a, b, null, {}]);
    expect([both.kinds.sma20_up.n, both.kinds.sma20_up.wins, both.kinds.sma20_up.rets.length]).toEqual([2, 2, 2]);
    const big = { kinds: { k: { n: 100, wins: 50, pending: 0, rets: Array.from({ length: 100 }, (_, i) => i) } } };
    expect(trimScore(big).kinds.k.rets).toHaveLength(SCORE_KEEP);
    expect(trimScore(big).kinds.k.rets[SCORE_KEEP - 1]).toBe(99);       // the newest are kept
    const portfolio = [{ symbol: "LIVE" }, { symbol: "GONE" }];
    const series = { LIVE: { candles: candlesOf(up), fetchedAt: 1 } };
    const all = portfolioScore(portfolio, series, { GONE: { asOf: "2026-01-01", ...trimScore(a) } });
    expect(all.kinds.sma20_up.n).toBe(2);                              // one live, one from the saved copy
    expect(portfolioScore(portfolio, series, undefined).kinds.sma20_up.n).toBe(1);
  });

  it("says it in plain words, with the number of cases, and warns about few", () => {
    const entry = { n: 12, wins: 8, pending: 0, rets: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] };
    const text = scoreText(entry, "bull", "All your stocks");
    expect(text).toContain("12 past cases");
    expect(text).toContain("higher 10 sessions later 8 of 12 times (67%)");
    expect(text).toContain("median move +6.5%");
    expect(text).not.toContain("Only a few");
    expect(scoreText({ n: 3, wins: 1, pending: 0, rets: [-2, 1, 4] }, "bear", "AAA")).toContain("Only a few cases");
    expect(scoreText({ n: 3, wins: 1, pending: 0, rets: [-2, 1, 4] }, "bear", "AAA")).toContain("lower 10 sessions later");
    expect(scoreText({ n: 0, pending: 2, rets: [], wins: 0 }, "bull", "AAA")).toContain("2 too recent");
    expect(scoreText(undefined, "bull", "AAA")).toContain("no past cases");
    expect(scoreBrief(entry, "bull")).toBe("Your stocks: 8 of 12 higher after 10 sessions");
    expect(scoreBrief({ n: 2, wins: 1, pending: 0, rets: [1, 2] }, "bear")).toContain("(few cases)");
    expect(scoreBrief({ n: 0 }, "bull")).toBe("");
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
    expect(median([])).toBe(null);
  });
});

describe("Signals: the log, session by session", () => {
  const rising = ramp(100, 70, 200).concat(ramp(70, 130, 110));
  const hist = scanHistory(candlesOf(rising)), g = hist.find((h) => h.kind === "golden_cross").index;
  const upTo = (end) => candlesOf(rising.slice(0, end));
  const dateOf = (i) => isoDate(upTo(rising.length).t[i]);
  const NOW = "2026-03-01T09:00:00.000Z";

  it("after a gap, every session is logged under its own date, with that day's price", () => {
    const before = diffSignals(undefined, upTo(g), "AAA", "2026-01-01T09:00:00.000Z");                   // last looked at the session before the cross
    expect(before.snapshot.lastSession).toBe(dateOf(g - 1));
    const gap = diffSignals(before.snapshot, upTo(g + 12), "AAA", NOW);                                  // away for 12 sessions
    const golden = gap.entries.filter((e) => e.kind === "golden_cross");
    expect(golden.map((e) => [e.event, e.sessionDate])).toEqual([["new", dateOf(g)], ["expired", dateOf(g + 11)]]);   // High: expires after 10 sessions
    expect(gap.entries.every((e) => e.loggedAt === NOW)).toBe(true);                                      // noticed now, happened on different days
    expect(new Set(gap.entries.map((e) => e.sessionDate)).size).toBeGreaterThan(2);
    const c = upTo(g + 12);
    for (const e of gap.entries) expect(e.price).toBeCloseTo(c.c[c.t.map(isoDate).indexOf(e.sessionDate)], 2);
    expect(gap.snapshot.lastSession).toBe(dateOf(g + 11));
  });

  it("looking again at the same history logs nothing, and an old snapshot without lastSession still works", () => {
    const first = diffSignals(undefined, upTo(g + 1), "AAA", NOW);
    expect(first.snapshot.lastSession).toBe(dateOf(g));
    expect(diffSignals(first.snapshot, upTo(g + 1), "AAA", NOW).entries).toEqual([]);
    const old = { bias: first.snapshot.bias, signals: first.snapshot.signals };                          // saved by an older version
    expect(diffSignals(old, upTo(g + 1), "AAA", NOW).entries).toEqual([]);
    const later = diffSignals(old, upTo(g + 2), "AAA", NOW);
    expect(later.snapshot.lastSession).toBe(dateOf(g + 1));
  });

  it("replays at most LOG_BACKFILL_MAX sessions after a very long gap", () => {
    const first = diffSignals(undefined, upTo(80), "AAA", NOW);
    const gap = diffSignals(first.snapshot, upTo(80 + LOG_BACKFILL_MAX + 40), "AAA", NOW);
    const days = new Set(gap.entries.map((e) => e.sessionDate));
    expect(days.size <= LOG_BACKFILL_MAX).toBe(true);
    expect(gap.snapshot.lastSession).toBe(isoDate(candlesOf(rising.slice(0, 80 + LOG_BACKFILL_MAX + 40)).t[80 + LOG_BACKFILL_MAX + 39]));
  });

  const E = (over) => ({ id: "x", loggedAt: "2026-02-10T10:00:00.000Z", sessionDate: "2026-02-09", symbol: "AAA", event: "new", kind: "golden_cross", title: "Golden cross", direction: "bull", severity: 3, price: 10, detail: "d", ...over });

  it("filters the log by stock, event, importance, signal and dates", () => {
    const all = [E({ id: "1" }), E({ id: "2", event: "expired", symbol: "BBB", severity: 2, kind: "bb_break_up", sessionDate: "2026-02-20" }),
      E({ id: "3", event: "bias", symbol: "AAA", kind: undefined, severity: undefined, direction: undefined, sessionDate: "2026-03-01", biasFrom: "Quiet", biasTo: "Bullish" }), E({ id: "4", sessionDate: undefined, loggedAt: "2026-02-15T10:00:00.000Z" })];
    const ids = (f) => filterLog(all, f).map((e) => e.id);
    expect(ids({})).toEqual(["1", "2", "3", "4"]);
    expect(ids({ symbol: "AAA" })).toEqual(["1", "3", "4"]);
    expect(ids({ event: "expired" })).toEqual(["2"]);
    expect(ids({ severity: 3 })).toEqual(["1", "4"]);
    expect(ids({ kind: "bb_break_up" })).toEqual(["2"]);
    expect(ids({ from: "2026-02-15" })).toEqual(["2", "3", "4"]);       // an entry without a session date counts on the day it was logged
    expect(ids({ to: "2026-02-14" })).toEqual(["1"]);
    expect(ids({ from: "2026-02-10", to: "2026-02-20", symbol: "AAA" })).toEqual(["4"]);
    expect(logFilterOf({ logSymbol: "A", logEvent: "new", logImportance: "2", logKind: "k", logFrom: "f", logTo: "t" })).toEqual({ symbol: "A", event: "new", severity: 2, kind: "k", from: "f", to: "t" });
    expect(logFilterOf({})).toEqual({ symbol: "", event: "", severity: 0, kind: "", from: "", to: "" });
    expect(logIsFiltered({ symbol: "AAA", event: "", severity: 0, kind: "", from: "", to: "" })).toBe(false);   // the stock is the scope, not a filter
    expect(logIsFiltered({ symbol: "", event: "", severity: 0, kind: "", from: "", to: "2026-01-01" })).toBe(true);
  });

  it("sorts newest or oldest first by the day it happened, and summarises in one line", () => {
    const rows = [E({ id: "a", sessionDate: "2026-02-01" }), E({ id: "b", sessionDate: "2026-02-03" }), E({ id: "c", sessionDate: "2026-02-02", loggedAt: "2026-02-09T00:00:00.000Z" })];
    expect(sortLog(rows, true).map((e) => e.id)).toEqual(["b", "c", "a"]);
    expect(sortLog(rows, false).map((e) => e.id)).toEqual(["a", "c", "b"]);
    expect(logFor(rows, "").map((e) => e.id)).toEqual(["b", "c", "a"]);
    const text = logSummary([E({ direction: "bull" }), E({ direction: "bull" }), E({ direction: "bear" }), E({ event: "expired" }), E({ event: "bias" }), E({ event: "bias" })]);
    expect(text).toBe("3 new, 1 expired, 2 lean changes · 67% of new signals bullish");
    expect(logSummary([E({ event: "expired" })])).toBe("0 new, 1 expired, 0 lean changes");
  });

  it("an export carries the session date, the portfolio when asked, and says when it is filtered", () => {
    const csv = logToCsv([E({ id: "a" })]).replace("﻿", "").trim().split("\r\n");
    expect(csv[0]).toBe(LOG_COLUMNS.join(","));
    expect(LOG_COLUMNS[1]).toBe("session_date");
    expect(csv[1].split(",")[1]).toBe("2026-02-09");
    expect(JSON.parse(logToJson([E()], "all", NOW, ["AAA", "BBB"])).portfolio).toEqual(["AAA", "BBB"]);
    expect("portfolio" in JSON.parse(logToJson([E()], "AAA", NOW))).toBe(false);
    expect(logFileBase("AAA", NOW, true)).toBe("signals-log-AAA-filtered-2026-03-01");
    expect(logFileBase("", NOW, false)).toBe("signals-log-all-2026-03-01");
  });

  it("reads an exported file back: whole export or bare list, bad rows skipped, duplicates ignored", () => {
    const exported = logToJson([E({ id: "a" }), E({ id: "b", event: "expired", signalId: "golden_cross@2026-02-09" })], "all", NOW, ["AAA", "msft", "bad symbol!"]);
    const back = parseLogJson(exported);
    expect(back.entries).toHaveLength(2);
    expect(back.symbols).toEqual(["AAA", "MSFT"]);
    expect(back.skipped).toBe(0);
    expect(back.entries[0]).toEqual(E({ id: "a", initial: false }));
    const bare = parseLogJson(JSON.stringify([E({ id: "a" }), { nonsense: true }, E({ symbol: "no way", id: "z" }), E({ event: "weird", id: "w" }), E({ loggedAt: "not a date", id: "d" })]));
    expect(bare.entries.map((e) => e.id)).toEqual(["a"]);
    expect(bare.skipped).toBe(4);
    expect(parseLogJson("{nope").error).toContain("not valid JSON");
    expect(parseLogJson(JSON.stringify({ hello: 1 })).error).toContain("No log entries");
    const have = [back.entries[0]];
    expect(newLogEntries(have, back.entries).map((e) => e.id)).toEqual(["b"]);                          // the one it has is not added again
    expect(newLogEntries([], [back.entries[0], back.entries[0]])).toHaveLength(1);
    const clean = cleanEntry({ loggedAt: NOW, symbol: "aaa", event: "new", severity: 9, direction: "sideways", price: "12", evil: "<script>" });
    expect(clean.symbol).toBe("AAA");
    expect("severity" in clean || "direction" in clean || "price" in clean || "evil" in clean).toBe(false);   // only known, valid fields survive
    expect(clean.id).toContain("log");
  });
});

describe("Signals: small helpers", () => {
  it("isStale is good history that is a day old or more", () => {
    const s = { candles: candlesOf(wiggle(40, 100)), fetchedAt: 1000 };
    expect(isStale(s, 1000 + CACHE_TTL_MS - 1)).toBe(false);
    expect(isStale(s, 1000 + CACHE_TTL_MS)).toBe(true);
    expect(isStale({ error: true, fetchedAt: 1 }, 1e12)).toBe(false);       // an error is not stale history, it is none
    expect(isStale(undefined, 1e12)).toBe(false);
  });
});

describe("Signals: every signal is explained", () => {
  it("every signal has the long guide: an indicator, an example, how it is used, what to check, the usual mistakes", () => {
    for (const kind of KIND_ORDER) {
      const g = GUIDE[kind];
      expect(!!g).toBe(true);
      expect(!!INDICATORS[g.indicator]).toBe(true);
      expect(g.example.length > 80).toBe(true);
      for (const part of ["use", "check", "mistakes"]) {
        expect(Array.isArray(g[part]) && g[part].every((t) => typeof t === "string" && t.length > 20)).toBe(true);
        expect(g[part].length >= (part === "mistakes" ? 2 : 3)).toBe(true);
      }
    }
    expect(Object.keys(GUIDE).sort()).toEqual([...KIND_ORDER].sort());                            // nothing missing, nothing left over
    for (const id of Object.keys(INDICATORS)) expect(INDICATORS[id].name.length > 3 && INDICATORS[id].plain.length >= 1 && INDICATORS[id].plain.every((t) => t.length > 60)).toBe(true);
  });

  it("the dictionary is complete: every card has its meaning, analogy and trap, and links only to real signals", () => {
    expect(DICTIONARY.length >= 25).toBe(true);
    expect(new Set(DICTIONARY.map((e) => e.id)).size).toBe(DICTIONARY.length);                  // ids are unique
    for (const e of DICTIONARY) {
      expect(DICT_CATEGORIES).toContain(e.cat);
      expect(e.term.length > 2 && e.role.length > 3).toBe(true);
      for (const part of ["summary", "analogy", "trap"]) expect(e[part].length > 30).toBe(true);
      for (const k of e.signals || []) expect(!!SIGNAL_INFO[k]).toBe(true);
      if (e.diagram) expect(e.diagram.startsWith("<svg") && e.diagram.endsWith("</svg>") && e.diagram.includes("aria-label")).toBe(true);
    }
    for (const c of DICT_CATEGORIES) expect(DICTIONARY.some((e) => e.cat === c)).toBe(true);     // no empty category
    expect(DICTIONARY.map((e) => e.term)).toContain("Moving average");
    // every signal of the app is reachable from at least one card, and every indicator word has a card
    for (const k of KIND_ORDER) expect(DICTIONARY.some((e) => (e.signals || []).includes(k))).toBe(true);
  });

  it("splitTerms turns the words that have a card into links, once each, and leaves the rest alone", () => {
    const seen = new Set();
    const parts = splitTerms("The RSI shows overbought markets; a moving average lags, and the RSI again.", seen);
    expect(parts.filter((p) => typeof p !== "string").map((p) => [p.id, p.text])).toEqual([["rsi", "RSI"], ["overbought", "overbought"], ["moving_average", "moving average"]]);
    expect(parts.map((p) => (typeof p === "string" ? p : p.text)).join("")).toBe("The RSI shows overbought markets; a moving average lags, and the RSI again.");   // nothing lost, nothing added
    expect(splitTerms("RSI again", seen).filter((p) => typeof p !== "string")).toEqual([]);      // already linked in this block
    const longer = splitTerms("A volume surge, then volume.", new Set()).filter((p) => typeof p !== "string").map((p) => p.id);
    expect(longer).toEqual(["volume_surge", "volume"]);                                          // the longer word wins
    expect(splitTerms("downtrend and uptrends", new Set()).filter((p) => typeof p !== "string").map((p) => p.id)).toEqual(["trend"]);   // "downtrend" is a word of its own; "uptrends" is not listed
    expect(splitTerms("the 50-day average and a 200-day average", new Set()).filter((p) => typeof p !== "string").map((p) => p.id)).toEqual(["avg50", "avg200"]);
    expect(splitTerms("nothing here", new Set())).toEqual(["nothing here"]);
    expect(splitTerms("<b>RSI</b>", new Set())[0]).toBe("<b>");                                  // markup stays text: it is escaped when drawn
    expect(splitTerms("", new Set())).toEqual([]);
  });

  it("the dictionary search needs every word of the query to appear somewhere in the card", () => {
    const rsi = DICTIONARY.find((e) => e.id === "rsi");
    expect(dictMatches(rsi, "rsi")).toBe(true);
    expect(dictMatches(rsi, "RSI gauge")).toBe(true);
    expect(dictMatches(rsi, "momentum 70")).toBe(true);
    expect(dictMatches(rsi, "bollinger")).toBe(false);
    expect(dictMatches(rsi, "")).toBe(true);
  });

  const fields = ["title", "about", "meaning", "action", "caveat"];

  it("every kind in the catalogue has a direction, an importance and all four explanations", () => {
    for (const kind of KIND_ORDER) {
      const info = SIGNAL_INFO[kind];
      expect(["bull", "bear"]).toContain(info.direction);
      expect([1, 2, 3]).toContain(info.severity);
      for (const f of fields) expect(typeof info[f] === "string" && info[f].length > (f === "title" ? 5 : 20)).toBe(true);
    }
  });

  it("every detected signal carries its explanation and the numbers of this time", () => {
    const samples = [
      candlesOf(wiggle(200, 100).concat([150])), candlesOf(wiggle(200, 100).concat([60])),
      candlesOf(ramp(200, 100, 120).concat([160])), candlesOf(ramp(100, 200, 120).concat([140]))
    ];
    let count = 0;
    for (const c of samples) for (const s of detectSignals(c)) {
      count++;
      expect(SIGNAL_INFO[s.kind]).toBeTruthy();
      for (const f of fields) expect(s[f]).toBe(SIGNAL_INFO[s.kind][f]);
      expect(s.what).toMatch(/\d/);
    }
    expect(count).toBeGreaterThan(3);
  });
});

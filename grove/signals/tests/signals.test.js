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
    expect(s.what).toContain("previous 52-week high of $101.00");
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
    expect(lines[1].startsWith(`${T1},A,bias`)).toBe(true);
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

describe("Signals: every signal is explained", () => {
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

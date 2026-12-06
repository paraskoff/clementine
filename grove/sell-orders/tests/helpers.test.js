// Run:  ./build.sh grove/sell-orders --tests && ./sour/sour.sh --headless out/sell-orders.test.html
// These call the pure helpers (js/helpers.js) and one component directly. No app, no notebook, no network.
describe("Orders: helpers (plain functions, called directly)", () => {
  it("isValidQuote wants a number and no error", () => {
    expect(isValidQuote({ currentPrice: 10 })).toBe(true);
    expect(isValidQuote({ error: true })).toBe(false);
    expect(isValidQuote({ currentPrice: "10" })).toBe(false);
    expect(isValidQuote(undefined)).toBe(false);
  });

  it("deviationPct is how far the price is from the sell-at price, in percent", () => {
    expect(deviationPct(90, 100)).toBe(-10);
    expect(deviationPct(110, 100)).toBeCloseTo(10, 6);
    expect(deviationPct(100, 100)).toBe(0);
  });

  it("normalizeOrders keeps good rows, upper-cases symbols and adopts targetPrice", () => {
    expect(normalizeOrders("nope")).toEqual([]);
    const rows = normalizeOrders([
      { id: "a", symbol: " msft ", sellPrice: 600 },
      { symbol: "aapl", targetPrice: 250 },
      { symbol: "", sellPrice: 1 },
      { symbol: "bad symbol!", sellPrice: 1 },
      { symbol: "zero", sellPrice: 0 }
    ]);
    expect(rows.map((r) => [r.symbol, r.sellPrice])).toEqual([["MSFT", 600], ["AAPL", 250]]);
    expect(rows[0].id).toBe("a");
    expect(rows[1].id).toContain("order");
  });

  it("normalizeOrders keeps a positive entry and stop loss and ignores the rest", () => {
    const [a, b] = normalizeOrders([
      { symbol: "a", sellPrice: 130, entry: 100, stopLoss: 90 },
      { symbol: "b", sellPrice: 130, entryPrice: -1, stopPrice: "x" }
    ]);
    expect([a.entryPrice, a.stopPrice]).toEqual([100, 90]);
    expect("entryPrice" in b || "stopPrice" in b).toBe(false);
  });

  it("averageCost weights by shares, so a fixed monthly amount averages below the plain mean", () => {
    const c = averageCost([{ price: 50, shares: 10 }, { price: 40, shares: 12.5 }, { price: 60, shares: 500 / 60 }]);
    expect(c.avg).toBeCloseTo(48.649, 2);
    expect(c.shares).toBeCloseTo(30.833, 2);
    expect(c.invested).toBeCloseTo(1500, 6);
    expect(c.hasShares).toBe(true);
  });

  it("averageCost is the plain mean, with no money totals, when a buy has no shares", () => {
    const c = averageCost([{ price: 50, shares: 10 }, { price: 40 }]);
    expect([c.avg, c.hasShares, c.invested]).toEqual([45, false, null]);
    expect(averageCost([])).toBe(null);
  });

  it("lotsOf falls back to the entry price of an order saved before lots", () => {
    expect(lotsOf({ entryPrice: 28 })).toEqual([{ price: 28 }]);
    expect(lotsOf({ lots: [{ price: 5 }], entryPrice: 9 })).toEqual([{ price: 5 }]);
    expect(lotsOf({})).toEqual([]);
  });

  it("normalizeOrders keeps good lots and sets the entry to their average", () => {
    const [o] = normalizeOrders([{ symbol: "etf", sellPrice: 80, lots: [{ price: 50, shares: 10 }, { price: 70, shares: 10 }, { price: -1 }, "x"] }]);
    expect(o.lots).toEqual([{ price: 50, shares: 10 }, { price: 70, shares: 10 }]);
    expect(o.entryPrice).toBe(60);
  });

  it("validateLevels wants stop < entry < take profit, with the stop optional", () => {
    expect(validateLevels(100, 90, 130)).toBe(null);
    expect(validateLevels(100, null, 130)).toBe(null);
    expect(validateLevels(100, NaN, 130)).toBe(null);
    expect(validateLevels(NaN, null, 130)).toContain("entry");
    expect(validateLevels(100, null, 100)).toContain("above the entry");
    expect(validateLevels(100, 100, 130)).toContain("below the entry");
  });

  it("riskReward gives per-share risk, reward and ratio", () => {
    const r = riskReward(100, 90, 130);
    expect([r.risk, r.reward, r.ratio]).toEqual([10, 30, 3]);
    expect(r.riskPct).toBe(10);
    const none = riskReward(100, undefined, 130);
    expect([none.risk, none.ratio, none.reward]).toEqual([null, null, 30]);
    expect(riskReward(0, 90, 130)).toBe(null);
  });

  it("stopRange runs from the 52-week low (or half the entry) to a cent under the entry", () => {
    const r = stopRange(100, 80, 90);
    expect([r.min, r.max, r.usesLow52]).toEqual([80, 99.99, true]);
    expect(stopRange(100, 20, 90).min).toBe(50);       // low too far down: half the entry
    expect(stopRange(100, null, null).min).toBe(50);
    expect(stopRange(100, 80, 70).min).toBe(70);       // a saved stop below the low stays reachable
  });

  it("stopZones gives the stops where the ratio is 1 : 1 and 1 : 2", () => {
    expect(stopZones(28, 33)).toEqual({ tight: 23, healthy: 25.5 });
  });

  it("rrVerdict is healthy from 2, tight from 1, poor below", () => {
    expect(rrVerdict(2).cls).toBe("is-up");
    expect(rrVerdict(1.5).cls).toBe("is-warn");
    expect(rrVerdict(0.5).cls).toBe("is-down");
    expect(rrVerdict(null).label).toContain("Add a stop loss");
  });

  it("progressToTarget places the price between the stop (or entry) and the take profit", () => {
    const order = { entryPrice: 100, stopPrice: 90, sellPrice: 130 };
    const mid = progressToTarget(110, order);
    expect(mid.pos).toBe(50);
    expect(mid.side).toBe("tp");
    expect(mid.toTp).toBeCloseTo(18.18, 1);
    expect(progressToTarget(92, order).side).toBe("sl");
    expect(progressToTarget(85, order).pos).toBe(0);
    expect(progressToTarget(140, order).pos).toBe(100);
    expect(progressToTarget(110, { sellPrice: 130 }).pos).toBe(null);
    expect(progressToTarget(110, { entryPrice: 100, sellPrice: 130 }).side).toBe("tp");
  });

  it("targetTrend says toward or away from the sell-at price", () => {
    expect(targetTrend(100.02, 100, 3).icon).toBe("reached");
    expect(targetTrend(90, 100, 0.1).label).toBe("Flat");
    expect(targetTrend(90, 100, 1).label).toBe("Toward (slow)");
    expect(targetTrend(90, 100, 2).icon).toBe("fastUp");
    expect(targetTrend(90, 100, -2).label).toBe("Away (fast)");
    expect(targetTrend(90, 100, -0.5).icon).toBe("down");
  });

  it("dailyTrend picks an arrow for today's change", () => {
    expect(dailyTrend(2.5).icon).toBe("fastUp");
    expect(dailyTrend(0.5).label).toBe("Uptrend: +0.50% today");
    expect(dailyTrend(0).icon).toBe("flat");
    expect(dailyTrend(undefined).icon).toBe("flat");
    expect(dailyTrend(-1).icon).toBe("down");
    expect(dailyTrend(-3).label).toBe("Sharp drop: -3.00% today");
  });

  it("compactPrice shortens a price for the meter", () => {
    expect(compactPrice(1500)).toBe("1.5k");
    expect(compactPrice(123.4)).toBe("123");
    expect(compactPrice(9.87)).toBe("9.9");
  });

  it("sortedOrders puts the closest to target first, failed and loading last, and keeps the notebook as it was", () => {
    const state = {
      orders: [{ id: "c", symbol: "CCC", sellPrice: 100 }, { id: "a", symbol: "AAA", sellPrice: 100 },
               { id: "b", symbol: "BBB", sellPrice: 100 }, { id: "d", symbol: "DDD", sellPrice: 100 }],
      quotes: { AAA: { currentPrice: 50 }, BBB: { currentPrice: 99 }, DDD: { error: true } }
    };
    expect(sortedOrders(state).map((o) => o.symbol)).toEqual(["BBB", "AAA", "CCC", "DDD"]);
    expect(state.orders.map((o) => o.symbol)).toEqual(["CCC", "AAA", "BBB", "DDD"]);
  });
});

describe("Orders: components (call one, check its markup)", () => {
  const html = Clementine.html;

  it("rangeMeter puts the marker where the price sits and draws nothing without a range", () => {
    const markup = String(rangeMeter(120, 80, 160, html));
    expect(markup).toContain("left: 50.0%");
    expect(markup).toContain("52W range: $80.00 – $160.00 (50%)");
    expect(String(rangeMeter(120, null, null, html))).toBe("");
    expect(String(rangeMeter(120, 160, 80, html))).toBe("");
  });
});

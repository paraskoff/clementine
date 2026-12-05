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

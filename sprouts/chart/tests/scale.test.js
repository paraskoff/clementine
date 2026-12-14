// Run:  sour/sour.sh --headless sprouts/chart/tests

describe("tickStep", () => {
  it("snaps to 1, 2, 5 or 10 times a power of ten (scales.md section 4.1)", () => {
    expect(tickStep(1, 4)).toBe(0.5);
    expect(tickStep(100, 4)).toBe(50);
    expect(tickStep(100, 5)).toBe(20);
    expect(tickStep(100, 10)).toBe(10);
  });

  it("is always 1, 2 or 5 times a power of ten across magnitudes", () => {
    for (const range of [1, 0.3, 100, 7000, 1e-6, 1e9]) {
      for (const count of [3, 4, 5, 8]) {
        const step = tickStep(range, count);
        const mantissa = step / Math.pow(10, Math.floor(Math.log10(step)));
        expect([1, 2, 5, 10]).toContain(Number(mantissa.toPrecision(6)));
      }
    }
  });
});

describe("formatTick", () => {
  it("abbreviates with units and uses as many decimals as the step needs", () => {
    expect(formatTick(30000)).toBe("30K");
    expect(formatTick(1500)).toBe("1.5K");
    expect(formatTick(2500000)).toBe("2.5M");
    expect(formatTick(0.3)).toBe("0.3");
    expect(formatTick(40000, 20000)).toBe("40K");
    expect(formatTick(0.5, 0.5)).toBe("0.5");
    expect(formatTick(0.02, 0.02)).toBe("0.02");
  });

  it("never prints negative zero", () => {
    expect(formatTick(-0, 0.5)).toBe("0.0");
    expect(formatTick(-0)).toBe("0");
  });
});

describe("LinearScale", () => {
  it("maps values linearly, including an inverted range", () => {
    const s = new LinearScale([0, 100], [200, 0]);
    expect(s.map(0)).toBe(200);
    expect(s.map(50)).toBe(100);
    expect(s.map(100)).toBe(0);
  });

  it("is immutable: withRange returns a new scale", () => {
    const a = new LinearScale([0, 1]);
    const b = a.withRange([0, 10]);
    expect(a.range).toBe(null);
    expect(b.map(0.5)).toBe(5);
    expect(() => a.map(0.5)).toThrow(Error);
  });

  it("rejects an empty or non-finite domain", () => {
    expect(() => new LinearScale([1, 1])).toThrow(Error);
    expect(() => new LinearScale([0, NaN])).toThrow(Error);
  });

  it("produces nice ticks with positions and labels", () => {
    const ticks = new LinearScale([0, 100], [0, 200]).ticks(5);
    expect(ticks.map(t => t.value)).toEqual([0, 20, 40, 60, 80, 100]);
    expect(ticks.map(t => t.position)).toEqual([0, 40, 80, 120, 160, 200]);
    expect(ticks[5].label).toBe("100");
  });

  it("handles fractions, negative domains and offsets without float noise", () => {
    expect(new LinearScale([0, 1]).ticks(4).map(t => t.value)).toEqual([0, 0.5, 1]);
    expect(new LinearScale([-3, 42]).ticks(5).map(t => t.value)).toEqual([0, 10, 20, 30, 40]);
    expect(new LinearScale([0.05, 0.35]).ticks(3).map(t => t.value)).toEqual([0.1, 0.2, 0.3]);
  });

  it("gives ticks without positions while there is no range", () => {
    expect(new LinearScale([0, 10]).ticks(5)[0].position).toBe(undefined);
  });
});

describe("BandScale", () => {
  it("looks up a category by name first, then by index", () => {
    expect(categoryIndex(["a", "b"], "b")).toBe(1);
    expect(categoryIndex(["a", "b"], 0)).toBe(0);
    expect(categoryIndex(["a", "b"], 2)).toBe(-1);
    expect(categoryIndex(["a", "b"], "z")).toBe(-1);
    expect(categoryIndex([2020, 2021], 2021)).toBe(1);        // a name, not index 2021
  });

  it("maps to band centers, also for numeric names", () => {
    const s = new BandScale([2020, 2021], [0, 100]);
    expect(s.map(2021)).toBe(75);
    expect(s.ticks().map(t => t.label)).toEqual([2020, 2021]);
  });

  it("rejects an empty category list", () => {
    expect(() => new BandScale([])).toThrow(Error);
  });
});

describe("resolveDomain", () => {
  it("returns an explicit domain and refuses to guess otherwise", () => {
    expect(resolveDomain({ min: 0, max: 5 }, null, "left")).toEqual([0, 5]);
    expect(() => resolveDomain({ min: 0 }, null, "left")).toThrow(Error);
  });
});

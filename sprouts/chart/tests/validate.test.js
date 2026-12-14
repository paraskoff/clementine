// Run:  sour/sour.sh --headless sprouts/chart/tests

function validSpec() {
  const spec = new ChartSpec();
  spec.axes.bottom = new AxisSpec("bottom", "linear", { min: 0, max: 10 });
  spec.axes.left = new AxisSpec("left", "linear", { min: 0, max: 100 });
  return spec;
}

function messageOf(fn) {
  try { fn(); } catch (e) { return e.message; }
  return null;
}

describe("validateSpec", () => {
  it("accepts a complete spec, including gaps in the data", () => {
    const spec = validSpec();
    spec.series.push(new SeriesSpec("a", [{ x: 1, y: 2 }, { x: 2, y: null }, { x: 3 }]));
    expect(() => validateSpec(spec)).not.toThrow();
  });

  it("rejects a bad size or margin", () => {
    const spec = validSpec();
    spec.width = NaN;
    expect(() => validateSpec(spec)).toThrow(RangeError);
    const m = validSpec();
    m.margin = { left: -1 };
    expect(messageOf(() => validateSpec(m))).toContain("'left'");
  });

  it("names the series, the point and the axis when x does not fit", () => {
    const spec = validSpec();
    spec.series.push(new SeriesSpec("Web", [{ x: 1, y: 1 }, { x: "2026-01", y: 2 }]));
    const msg = messageOf(() => validateSpec(spec));
    expect(msg).toContain("Web");
    expect(msg).toContain("data[1]");
    expect(msg).toContain("2026-01");
    expect(msg).toContain("bottom");
  });

  it("rejects a non-numeric y, but not a null one", () => {
    const spec = validSpec();
    spec.series.push(new SeriesSpec("a", [{ x: 1, y: "5" }]));
    expect(() => validateSpec(spec)).toThrow(TypeError);
  });

  it("rejects a series on an axis that does not exist", () => {
    const spec = validSpec();
    spec.series.push(new SeriesSpec("a", [], { axes: { y: "bottom", x: "bottom" } }));
    delete spec.axes.left;
    spec.series[0].options.axes.y = "left";
    expect(messageOf(() => validateSpec(spec))).toContain('"left"');
  });

  it("checks categories on a band axis", () => {
    const spec = validSpec();
    spec.axes.bottom = new AxisSpec("bottom", "band", { labels: ["Q1", "Q2"] });
    spec.series.push(new SeriesSpec("a", [{ x: "Q1", y: 1 }, { x: 1, y: 1 }]));
    expect(() => validateSpec(spec)).not.toThrow();            // a name and an index are both fine
    spec.series[0].data.push({ x: "Q9", y: 1 });
    expect(() => validateSpec(spec)).toThrow(TypeError);
  });

  it("needs a numeric level value and a left axis for levels", () => {
    const spec = validSpec();
    spec.levels.a = new LevelSpec("A", NaN, {});
    expect(() => validateSpec(spec)).toThrow(TypeError);
    const noLeft = validSpec();
    delete noLeft.axes.left;
    noLeft.levels.a = new LevelSpec("A", 5, {});
    expect(messageOf(() => validateSpec(noLeft))).toContain("left");
  });

  it("checks band and zone ranges against the axis", () => {
    const spec = validSpec();
    spec.axes.bottom = new AxisSpec("bottom", "linear", { min: 0, max: 10, zones: [{ range: [1, "x"] }] });
    expect(() => validateSpec(spec)).toThrow(TypeError);
  });

  it("is run by the synthesizer before any layout", () => {
    const spec = validSpec();
    spec.series.push(new SeriesSpec("a", [{ x: "oops", y: 1 }]));
    expect(() => new SvgSynthesizer().synthesize(spec)).toThrow(TypeError);
  });
});

describe("SeriesSpec and Chart input checks", () => {
  it("rejects data entries that are not { x, y } objects", () => {
    expect(messageOf(() => new SeriesSpec("s", [{ x: 1, y: 1 }, null]))).toContain("data[1]");
    expect(() => new SeriesSpec("s", [5])).toThrow(TypeError);
  });

  it("setSize rejects non-positive and non-finite sizes", () => {
    expect(() => new Chart().setSize(NaN, 100)).toThrow(RangeError);
    expect(() => new Chart().setSize(100, 0)).toThrow(RangeError);
    expect(new Chart().setSize(200, 100).spec.width).toBe(200);
  });
});

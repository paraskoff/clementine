// Run:  sour/sour.sh --headless sprouts/chart/tests

function messageOf(fn) {
  try { fn(); } catch (e) { return e.message; }
  return null;
}

describe("ChartAxis", () => {
  it("builds an AxisSpec from the options that were set", () => {
    const spec = new ChartAxis().setPosition("left").setRange(0, 100).setTitle("Users").setUnits("k")
      .setGridlines().setTicks(false).setTickCount(3).setVisible(false).build();
    expect(spec instanceof AxisSpec).toBe(true);
    expect(spec.position).toBe("left");
    expect(spec.options.min).toBe(0);
    expect(spec.options.max).toBe(100);
    expect(spec.title).toBe("Users (k)");
    expect(spec.grid).toBe(true);
    expect(spec.showTicks).toBe(false);
    expect(spec.tickCount).toBe(3);
    expect(spec.visible).toBe(false);
  });

  it("keeps AxisSpec defaults for anything not set", () => {
    const spec = new ChartAxis().setPosition("bottom").setRange(0, 1).build();
    expect(spec.visible).toBe(true);
    expect(spec.tickCount).toBe(5);
    expect(spec.options.bands).toEqual([]);
  });

  it("builds a band axis from labels", () => {
    const spec = new ChartAxis("band").setPosition("bottom").setLabels(["Q1", "Q2"]).build();
    expect(spec.scaleType).toBe("band");
    expect(spec.options.labels).toEqual(["Q1", "Q2"]);
  });

  it("collects bands and zones, as builders or as plain values", () => {
    const spec = new ChartAxis().setPosition("left").setRange(0, 100)
      .addBand(new ChartBand(10, 20).setColor("red"))
      .addBand(30, 40, "blue")
      .addZone(new ChartZone(1, 2))
      .addZone(5, 6)
      .build();
    expect(spec.options.bands).toEqual([{ range: [10, 20], color: "red" }, { range: [30, 40], color: "blue" }]);
    expect(spec.options.zones).toEqual([{ range: [1, 2], color: undefined }, { range: [5, 6], color: undefined }]);
  });

  it("does not share state between build() calls", () => {
    const axis = new ChartAxis().setPosition("left").setRange(0, 1).addBand(0, 1);
    const first = axis.build();
    axis.addBand(2, 3);
    expect(first.options.bands.length).toBe(1);
    expect(axis.build().options.bands.length).toBe(2);
  });

  it("fails with a clear message when the position or range is missing", () => {
    expect(messageOf(() => new ChartAxis().setRange(0, 1).build())).toContain("setPosition");
    expect(messageOf(() => new ChartAxis().setPosition("left").build())).toContain("'min'");
    expect(() => new ChartAxis().setPosition("middle").setRange(0, 1).build()).toThrow(TypeError);
  });
});

describe("ChartSeries and ChartLevel", () => {
  it("builds a SeriesSpec", () => {
    const spec = new ChartSeries("Web").addPoint(0, 1).addPoint(1, null).setColor("red").setStrokeWidth(3)
      .setDashStyle("dashed").setShowPoints(false).setAxes("top", "right").build();
    expect(spec instanceof SeriesSpec).toBe(true);
    expect(spec.data).toEqual([{ x: 0, y: 1 }, { x: 1, y: null }]);
    expect(spec.options).toEqual({ color: "red", strokeWidth: 3, dashStyle: "dashed", showPoints: false, axes: { x: "top", y: "right" } });
  });

  it("copies its data, so later changes do not leak into a built spec", () => {
    const data = [{ x: 0, y: 1 }];
    const series = new ChartSeries("a", data);
    data.push({ x: 1, y: 2 });
    expect(series.build().data.length).toBe(1);
  });

  it("surfaces SeriesSpec validation at build time", () => {
    expect(() => new ChartSeries("a").setDashStyle("wavy").build()).toThrow(TypeError);
  });

  it("builds a LevelSpec", () => {
    const spec = new ChartLevel("Entry", 15000).setColor("green").setStrokeSize(2).setDashArray("2 2")
      .setShowValue(false).setVisible(false).build();
    expect(spec instanceof LevelSpec).toBe(true);
    expect(spec.name).toBe("Entry");
    expect(spec.value).toBe(15000);
    expect(spec.options).toEqual({ visible: false, color: "green", dasharray: "2 2", strokeSize: 2, showValue: false });
  });
});

describe("Chart", () => {
  const plain = () => new Chart()
    .setTitle("T")
    .configureAxis("bottom", "linear", { min: 0, max: 10, zones: [{ range: [2, 4], color: "green" }] })
    .configureAxis("left", "linear", { min: 0, max: 100, title: "Users", gridlines: true, bands: [{ range: [10, 20] }] })
    .addSeries("a", [{ x: 0, y: 5 }, { x: 10, y: 50 }], { color: "red" })
    .configureLevel("L", 70, { color: "blue" });

  const fluent = () => new Chart()
    .setTitle("T")
    .configureAxis(new ChartAxis().setPosition("bottom").setRange(0, 10).addZone(new ChartZone(2, 4).setColor("green")))
    .configureAxis(new ChartAxis().setPosition("left").setRange(0, 100).setTitle("Users").setGridlines().addBand(10, 20))
    .addSeries(new ChartSeries("a").addPoint(0, 5).addPoint(10, 50).setColor("red"))
    .configureLevel(new ChartLevel("L", 70).setColor("blue"));

  it("renders the same SVG whether it is configured with builders or with plain arguments", () => {
    expect(fluent().render()).toBe(plain().render());
  });

  it("stores axes by position, levels by name, and appends series", () => {
    const chart = fluent();
    expect(Object.keys(chart.spec.axes).sort()).toEqual(["bottom", "left"]);
    expect(Object.keys(chart.spec.levels)).toEqual(["L"]);
    expect(chart.spec.series.length).toBe(1);
    chart.configureAxis(new ChartAxis().setPosition("left").setRange(0, 5));
    expect(chart.spec.axes.left.options.max).toBe(5);        // replaced, not duplicated
  });

  it("is chainable and has render and synthesize give the same result", () => {
    const chart = plain();
    expect(chart.setMargins({ left: 20 })).toBe(chart);
    expect(chart.synthesize()).toBe(chart.render());
  });

  it("accepts a custom synthesizer", () => {
    expect(plain().render({ synthesize: spec => `axes:${Object.keys(spec.axes).length}` })).toBe("axes:2");
  });

  it("toJSON returns plain data", () => {
    const json = plain().toJSON();
    expect(json.title).toBe("T");
    expect(json.series[0].name).toBe("a");
  });
});

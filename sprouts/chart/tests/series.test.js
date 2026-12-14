// Run:  sour/sour.sh --headless sprouts/chart/tests

function chartSpec() {
  const spec = new ChartSpec();
  spec.axes.bottom = new AxisSpec("bottom", "linear", { min: 0, max: 10 });
  spec.axes.left = new AxisSpec("left", "linear", { min: 0, max: 100 });
  return spec;
}

describe("toPath", () => {
  it("joins points and rounds", () => {
    expect(toPath([[1, 2], [3.456, 4]])).toBe("M1 2L3.46 4");
  });

  it("breaks the line at gaps", () => {
    expect(toPath([[1, 1], null, [2, 2], [3, NaN], [4, 4]])).toBe("M1 1M2 2M4 4");
    expect(toPath([])).toBe("");
  });
});

describe("BandScale.extent", () => {
  it("returns the edges of a band, by name or index", () => {
    const s = new BandScale(["a", "b", "c", "d"], [0, 100]);
    expect(s.extent("b")).toEqual([25, 50]);
    expect(s.extent(3)).toEqual([75, 100]);
    expect(() => s.extent("zz")).toThrow(Error);
  });

  it("handles an inverted range", () => {
    expect(new BandScale(["a", "b"], [100, 0]).extent("a")).toEqual([100, 50]);
  });
});

describe("SeriesSpec", () => {
  it("applies defaults, merges a partial axis binding, rejects bad input", () => {
    const s = new SeriesSpec("s", [], { axes: { y: "bottom" } });
    expect(s.options.axes).toEqual({ x: "bottom", y: "bottom" });
    expect(s.options.showPoints).toBe(true);
    expect(() => new SeriesSpec("s", [], { dashStyle: "wavy" })).toThrow(TypeError);
    expect(() => new SeriesSpec("s", null)).toThrow(TypeError);
  });
});

describe("seriesLayer", () => {
  const parts = group => ({ clip: group.children[0], line: group.children[0].children[0], markers: group.children.slice(1) });

  it("maps data through the layout's scales, one group per series, line clipped to the plot", () => {
    const spec = chartSpec();
    spec.series.push(new SeriesSpec("a", [{ x: 0, y: 0 }, { x: 10, y: 100 }], { color: "red" }));
    const layout = computeLayout(spec);
    const { plot } = layout;
    const groups = seriesLayer(spec, layout);
    expect(groups.length).toBe(1);

    const { clip, line, markers } = parts(groups[0]);
    expect(clip.tag).toBe("svg");
    expect(clip.attrs.width).toBe(String(plot.width));
    expect(line.attrs.d).toBe(`M${plot.x} ${plot.y + plot.height}L${plot.x + plot.width} ${plot.y}`);
    expect(markers.length).toBe(2);
    expect(groups[0].attrs.style).toContain("--series-color: red");
  });

  it("keeps a marker on the plot edge whole, and draws none outside the plot", () => {
    const spec = chartSpec();
    spec.series.push(new SeriesSpec("a", [{ x: 0, y: 50 }, { x: 5, y: 500 }, { x: 10, y: 50 }]));
    const { markers, clip } = parts(seriesLayer(spec, computeLayout(spec))[0]);
    expect(markers.map(m => m.attrs["data-index"])).toEqual(["0", "2"]);
    expect(markers.every(m => m.tag === "circle")).toBe(true);   // not inside the clipping <svg>
    expect(clip.children.length).toBe(1);                          // only the line is clipped
  });

  it("leaves a gap for a null y and draws no marker for it", () => {
    const spec = chartSpec();
    spec.series.push(new SeriesSpec("a", [{ x: 0, y: 1 }, { x: 5, y: null }, { x: 10, y: 3 }]));
    const { line, markers } = parts(seriesLayer(spec, computeLayout(spec))[0]);
    expect((line.attrs.d.match(/M/g) ?? []).length).toBe(2);
    expect(markers.map(p => p.attrs["data-index"])).toEqual(["0", "2"]);
  });

  it("returns [] without series, and names the missing axis", () => {
    const spec = chartSpec();
    expect(seriesLayer(spec, computeLayout(spec))).toEqual([]);
    spec.series.push(new SeriesSpec("a", []));
    delete spec.axes.left;
    expect(() => seriesLayer(spec, computeLayout(spec))).toThrow(Error);
  });

  it("plots a series on a band axis at category centers", () => {
    const spec = chartSpec();
    spec.axes.bottom = new AxisSpec("bottom", "band", { labels: ["Q1", "Q2"] });
    spec.series.push(new SeriesSpec("a", [{ x: "Q1", y: 50 }, { x: "Q2", y: 50 }]));
    const layout = computeLayout(spec);
    const { line } = parts(seriesLayer(spec, layout)[0]);
    expect(line.attrs.d.startsWith(`M${layout.plot.x + layout.plot.width / 4} `)).toBe(true);
  });
});

describe("bandsLayer", () => {
  it("draws a horizontal strip for a band on a vertical axis and a vertical strip for a zone on a horizontal one", () => {
    const spec = chartSpec();
    spec.axes.left = new AxisSpec("left", "linear", { min: 0, max: 100, bands: [{ range: [20, 40], color: "green" }] });
    spec.axes.bottom = new AxisSpec("bottom", "linear", { min: 0, max: 10, zones: [{ range: [2, 4] }] });
    const layout = computeLayout(spec);
    const rects = bandsLayer(spec, layout)[0].children;
    const band = rects.find(r => r.attrs.class === "cl-chart-band");
    const zone = rects.find(r => r.attrs.class === "cl-chart-zone");
    const { plot, scales } = layout;

    expect(Number(band.attrs.x)).toBe(plot.x);
    expect(Number(band.attrs.width)).toBeCloseTo(plot.width, 1);
    expect(Number(band.attrs.y)).toBeCloseTo(scales.left.map(40), 1);       // higher value = smaller y
    expect(Number(band.attrs.height)).toBeCloseTo(scales.left.map(20) - scales.left.map(40), 1);
    expect(band.attrs.style).toBe("--band-color: green");

    expect(Number(zone.attrs.y)).toBe(plot.y);
    expect(Number(zone.attrs.x)).toBeCloseTo(scales.bottom.map(2), 1);
    expect(zone.attrs.style).toBeUndefined();
  });

  it("covers whole categories for a zone on a band axis", () => {
    const spec = chartSpec();
    spec.axes.bottom = new AxisSpec("bottom", "band", { labels: ["a", "b", "c", "d"], zones: [{ range: ["b", "c"] }] });
    const layout = computeLayout(spec);
    const [zone] = bandsLayer(spec, layout)[0].children;
    expect(Number(zone.attrs.x)).toBeCloseTo(layout.plot.x + layout.plot.width / 4, 1);
    expect(Number(zone.attrs.width)).toBeCloseTo(layout.plot.width / 2, 1);
  });

  it("is empty with no ranges, and AxisSpec rejects a malformed one", () => {
    const spec = chartSpec();
    expect(bandsLayer(spec, computeLayout(spec))).toEqual([]);
    expect(() => new AxisSpec("left", "linear", { min: 0, max: 1, bands: [{ range: [1] }] })).toThrow(TypeError);
  });
});

describe("layer order with data", () => {
  it("paints bands < grid < series < levels < axes", () => {
    const spec = chartSpec();
    spec.axes.left = new AxisSpec("left", "linear", { min: 0, max: 100, gridlines: true, bands: [{ range: [0, 10] }] });
    spec.series.push(new SeriesSpec("a", [{ x: 1, y: 1 }]));
    spec.levels.m = new LevelSpec("M", 50, {});
    const svg = new SvgSynthesizer().synthesize(spec);
    const at = n => svg.indexOf(`cl-chart-layer-${n}`);
    const order = ["bands", "grid", "series", "levels", "axes"].map(at);
    expect(order.includes(-1)).toBe(false);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });
});

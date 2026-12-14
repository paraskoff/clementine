// Run:  sour/sour.sh --headless sprouts/chart/tests

function makeSpec({ title = "", margin = {}, bottom = true, left = true, levels = {} } = {}) {
  const spec = new ChartSpec();
  spec.title = title;
  spec.margin = margin;
  if (bottom) spec.axes.bottom = new AxisSpec("bottom", "linear", { min: 0, max: 4, title: "Time" });
  if (left) spec.axes.left = new AxisSpec("left", "linear", { min: 0, max: 100, title: "Users" });
  spec.levels = levels;
  return spec;
}

describe("computeLayout", () => {
  it("computes margins from the axes and the title, and the plot from the margins", () => {
    const layout = computeLayout(makeSpec({ title: "T" }));
    const left = axisExtent(makeSpec().axes.left, buildScale(makeSpec().axes.left), AXIS_GEOMETRY.left);
    const bottom = axisExtent(makeSpec().axes.bottom, buildScale(makeSpec().axes.bottom), AXIS_GEOMETRY.bottom);

    expect(layout.margin).toEqual({ top: TITLE_BAND, right: DEFAULT_PAD, bottom: bottom + OUTER_PAD, left: left + OUTER_PAD });
    expect(layout.plot).toEqual({
      x: layout.margin.left, y: layout.margin.top,
      width: 360 - layout.margin.left - layout.margin.right,
      height: 180 - layout.margin.top - layout.margin.bottom
    });
  });

  it("lets an explicit margin win, including 0", () => {
    const layout = computeLayout(makeSpec({ margin: { left: 0, top: 5 } }));
    expect(layout.margin.left).toBe(0);
    expect(layout.margin.top).toBe(5);
  });

  it("gives hidden axes no room", () => {
    const spec = makeSpec();
    spec.axes.left.options.visible = false;
    expect(computeLayout(spec).margin.left).toBe(DEFAULT_PAD);
  });

  it("sets pixel ranges: x left to right, y inverted", () => {
    const { plot, scales } = computeLayout(makeSpec());
    expect(scales.bottom.map(0)).toBe(plot.x);
    expect(scales.bottom.map(4)).toBe(plot.x + plot.width);
    expect(scales.left.map(0)).toBe(plot.y + plot.height);
    expect(scales.left.map(100)).toBe(plot.y);
  });

  it("binds each axis to the same ranged scale the layout exposes", () => {
    const layout = computeLayout(makeSpec());
    expect(layout.axes.left.scale).toBe(layout.scales.left);
  });

  it("returns a frozen layout and rejects a chart too small for its margins", () => {
    expect(Object.isFrozen(computeLayout(makeSpec()))).toBe(true);
    const spec = makeSpec();
    spec.width = 30;
    expect(() => computeLayout(spec)).toThrow(Error);
  });
});

describe("SvgSynthesizer", () => {
  const pos = (svg, name) => svg.indexOf(`cl-chart-layer-${name}`);

  it("renders layers in z-order and omits empty ones", () => {
    const svg = new SvgSynthesizer().synthesize(makeSpec({ title: "A <b>" }));
    const names = ["background", "plot", "grid", "axes", "title"];
    expect(pos(svg, "grid")).toBe(-1);            // no axis has gridlines on
    expect(pos(svg, "levels")).toBe(-1);          // no levels defined
    const order = ["background", "plot", "axes", "title"].map(n => pos(svg, n));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order.includes(-1)).toBe(false);
    expect(svg).toContain("A &lt;b&gt;");         // title is escaped
    expect(svg).toContain('viewBox="0 0 360 180"');
  });

  it("draws gridlines under levels and levels under axes", () => {
    const spec = makeSpec({ levels: { max: new LevelSpec("Max", 80, {}) } });
    spec.axes.left.options.gridlines = true;
    const svg = new SvgSynthesizer().synthesize(spec);
    expect(pos(svg, "grid")).toBeLessThan(pos(svg, "levels"));
    expect(pos(svg, "levels")).toBeLessThan(pos(svg, "axes"));
  });
});

describe("layout details", () => {
  it("takes the plot size away from NaN margins too", () => {
    const spec = makeSpec();
    spec.width = NaN;
    expect(() => computeLayout(spec)).toThrow(Error);
  });

  it("centers the title in the top band, or in less when the user shrinks the margin", () => {
    const title = margin => titleLayer(makeSpec({ title: "T", margin }), computeLayout(makeSpec({ title: "T", margin })))[0];
    expect(title({}).attrs.y).toBe(String(TITLE_BAND / 2));
    expect(title({ top: 6 }).attrs.y).toBe("3");
  });

  it("escapes text exactly once, and labels the svg for assistive technology", () => {
    const svg = new SvgSynthesizer().synthesize(makeSpec({ title: "R&D" }));
    expect(svg).toContain("R&amp;D");
    expect(svg).not.toContain("&amp;amp;");
    expect(svg).toContain('aria-label="R&amp;D"');
  });

  it("puts no stroke on the root so text is not drawn bold", () => {
    const svg = new SvgSynthesizer().synthesize(makeSpec());
    expect(svg.startsWith('<svg viewBox="0 0 360 180" role="img" class="cl-chart-svg"')).toBe(true);
  });
});

describe("layout with four axes", () => {
  function fourAxes(options = {}) {
    const spec = makeSpec(options);
    spec.axes.top = new AxisSpec("top", "linear", { min: 0, max: 4, title: "Top" });
    spec.axes.right = new AxisSpec("right", "linear", { min: 0, max: 1000, title: "Right" });
    return spec;
  }

  it("reserves room on every side and puts a top axis below the title band", () => {
    const spec = fourAxes({ title: "T" });
    const layout = computeLayout(spec);
    const ext = layout.axes;
    expect(layout.margin.right).toBe(ext.right.extent + OUTER_PAD);
    expect(layout.margin.top).toBe(TITLE_BAND + ext.top.extent + OUTER_PAD);
    expect(computeLayout(fourAxes()).margin.top).toBe(ext.top.extent + OUTER_PAD);   // no title: no band
  });

  it("maps the right axis like the left one (inverted y) and the top like the bottom", () => {
    const { plot, scales } = computeLayout(fourAxes());
    expect(scales.right.map(0)).toBe(plot.y + plot.height);
    expect(scales.right.map(1000)).toBe(plot.y);
    expect(scales.top.map(0)).toBe(plot.x);
    expect(scales.top.map(4)).toBe(plot.x + plot.width);
  });

  it("draws one group per axis, wrapped in a position class, and a series can use the right axis", () => {
    const spec = fourAxes();
    spec.series.push(new SeriesSpec("r", [{ x: 0, y: 1000 }], { axes: { x: "top", y: "right" } }));
    const svg = new SvgSynthesizer().synthesize(spec);
    for (const p of ["top", "right", "bottom", "left"]) {
      expect(svg).toContain(`cl-chart-axis-at-${p}`);
    }
    expect(svg).toContain("cl-chart-series-point");
  });
});

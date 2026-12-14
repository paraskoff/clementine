// Run:  sour/sour.sh --headless sprouts/chart/tests

// sour has no toMatchObject: every expected key must be equal in the actual object
function expectSubset(actual, expected) {
  for (const [key, value] of Object.entries(expected)) {
    expect(actual[key]).toBe(value);
  }
}

const PLOT = { x: 40, y: 20, width: 300, height: 120 };

function rangedScale(position, domain = [0, 4]) {
  return new LinearScale(domain).withRange(rangeFor(position, PLOT));
}

describe("axisLine", () => {
  it("runs along the plot edge for a bottom and a left axis", () => {
    expect(axisLine(PLOT, AXIS_GEOMETRY.bottom).attrs).toEqual({ class: "cl-chart-axis-line", x1: "40", y1: "140", x2: "340", y2: "140" });
    expect(axisLine(PLOT, AXIS_GEOMETRY.left).attrs).toEqual({ class: "cl-chart-axis-line", x1: "40", y1: "20", x2: "40", y2: "140" });
  });
});

describe("axisTicks", () => {
  it("draws a tick and a label per tick value, outward from the axis", () => {
    const nodes = axisTicks(PLOT, rangedScale("bottom"), AXIS_GEOMETRY.bottom);
    expect(nodes.length).toBe(10);                           // 0..4 step 1: five ticks, two nodes each
    expectSubset(nodes[0].attrs, { x1: "40", y1: "140", x2: "40", y2: String(140 + TICK_LEN) });
    expectSubset(nodes[1].attrs, { x: "40", y: String(140 + TICK_LEN + LABEL_GAP) });
    expect(nodes[1].children).toEqual(["0"]);
  });

  it("goes left on a left axis", () => {
    const [tick, label] = axisTicks(PLOT, rangedScale("left", [0, 100]), AXIS_GEOMETRY.left, 5);
    expectSubset(tick.attrs, { x1: "40", x2: String(40 - TICK_LEN), y1: "140" });
    expect(label.attrs.x).toBe(String(40 - TICK_LEN - LABEL_GAP));
  });

  it("honours the requested tick count", () => {
    const scale = rangedScale("left", [0, 100]);
    expect(axisTicks(PLOT, scale, AXIS_GEOMETRY.left, 5).length / 2).toBe(6);    // step 20
    expect(axisTicks(PLOT, scale, AXIS_GEOMETRY.left, 4).length / 2).toBe(3);    // step 50
  });
});

describe("axisTitle", () => {
  it("keeps raw text in the node; escaping happens once, in serialize", () => {
    const node = axisTitle(PLOT, { title: "R&D" }, AXIS_GEOMETRY.bottom, 30);
    expect(node.children).toEqual(["R&D"]);
    expect(serialize(node)).toContain(">R&amp;D</text>");
    expect(serialize(node)).not.toContain("&amp;amp;");
  });

  it("is centered on the plot, and rotated on a vertical axis", () => {
    const bottom = axisTitle(PLOT, { title: "T" }, AXIS_GEOMETRY.bottom, 30);
    expectSubset(bottom.attrs, { x: "190", y: "170" });
    expect(bottom.attrs.transform).toBeUndefined();
    const left = axisTitle(PLOT, { title: "T" }, AXIS_GEOMETRY.left, 30);
    expectSubset(left.attrs, { x: "10", y: "80", transform: "rotate(-90 10 80)" });
  });
});

describe("axisGrid", () => {
  it("spans the plot from each tick", () => {
    const lines = axisGrid(PLOT, rangedScale("left", [0, 100]), AXIS_GEOMETRY.left, 5);
    expect(lines.length).toBe(6);
    expectSubset(lines[0].attrs, { x1: "40", x2: "340", y1: "140", y2: "140" });
    const vertical = axisGrid(PLOT, rangedScale("bottom"), AXIS_GEOMETRY.bottom);
    expectSubset(vertical[0].attrs, { x1: "40", x2: "40", y1: "140", y2: "20" });
  });
});

describe("axisExtent", () => {
  const spec = (options = {}) => new AxisSpec("left", "linear", { min: 0, max: 100, ...options });
  const extent = (s, position = "left") => axisExtent(s, buildScale(s), AXIS_GEOMETRY[position]);

  it("adds up tick, gap, widest label and, when there is one, the title", () => {
    const labelW = estimateTextWidth("100");
    expect(extent(spec())).toBe(TICK_LEN + LABEL_GAP + labelW);
    expect(extent(spec({ title: "Users" }))).toBe(TICK_LEN + LABEL_GAP + labelW + TITLE_GAP + TITLE_H);
  });

  it("grows with longer labels on a vertical axis, not on a horizontal one", () => {
    const wide = new AxisSpec("left", "linear", { min: 0, max: 1000000 });
    expect(extent(wide)).toBeGreaterThan(extent(spec()));
    const bottom = new AxisSpec("bottom", "linear", { min: 0, max: 1000000 });
    expect(extent(bottom, "bottom")).toBe(TICK_LEN + LABEL_GAP + LABEL_H);
  });

  it("takes no room for hidden ticks", () => {
    expect(extent(spec({ ticks: false }))).toBe(0);
    expect(extent(spec({ ticks: false, title: "T" }))).toBe(TITLE_GAP + TITLE_H);
  });

  it("measures numeric category names", () => {
    const band = new AxisSpec("left", "band", { labels: [2020, 2021] });
    expect(Number.isFinite(extent(band))).toBe(true);
  });
});

describe("Axis", () => {
  const make = options => {
    const s = new AxisSpec("left", "linear", { min: 0, max: 100, title: "Users", gridlines: true, ...options });
    return new Axis(s, rangedScale("left", [0, 100]), AXIS_GEOMETRY.left, PLOT);
  };

  it("renders line, ticks and title; grid is separate", () => {
    const axis = make({});
    expect(axis.render().length).toBe(1 + 12 + 1);
    expect(axis.grid().length).toBe(6);
  });

  it("draws nothing but the grid when invisible", () => {
    const axis = make({ visible: false });
    expect(axis.render()).toEqual([]);
    expect(axis.grid().length).toBe(6);
  });

  it("hides ticks and their labels with ticks: false", () => {
    const axis = make({ ticks: false });
    expect(axis.ticks()).toEqual([]);
    expect(axis.render().length).toBe(2);
  });

  it("extent equals the margin the layout reserved minus OUTER_PAD", () => {
    const spec = new ChartSpec();
    spec.axes.left = new AxisSpec("left", "linear", { min: 0, max: 100, title: "U" });
    const layout = computeLayout(spec);
    expect(layout.axes.left.extent).toBe(layout.margin.left - OUTER_PAD);
  });
});

describe("AxisSpec", () => {
  it("builds the title from title and units without stray spaces", () => {
    const title = o => new AxisSpec("left", "linear", { min: 0, max: 1, ...o }).title;
    expect(title({})).toBe("");
    expect(title({ title: "Users" })).toBe("Users");
    expect(title({ units: "kg" })).toBe("(kg)");
    expect(title({ title: "Mass", units: "kg" })).toBe("Mass (kg)");
  });

  it("exposes showTicks and tickCount with defaults", () => {
    const s = new AxisSpec("left", "linear", { min: 0, max: 1 });
    expect(s.showTicks).toBe(true);
    expect(s.tickCount).toBe(5);
    expect(new AxisSpec("left", "linear", { min: 0, max: 1, ticks: false, tickCount: 3 }).showTicks).toBe(false);
  });

  it("explains what is wrong, with the axis position and the real option name", () => {
    expect(() => new AxisSpec("left", "linear", { max: 1 })).toThrow(TypeError);
    try { new AxisSpec("left", "linear", { max: 1 }); } catch (e) { expect(e.message).toContain("'min'"); expect(e.message).toContain("left"); }
    try { new AxisSpec("left", "linear", { min: "a", max: 1 }); } catch (e) { expect(e.message).not.toContain("${"); }
    expect(() => new AxisSpec("left", "linear", { min: 5, max: 5 })).toThrow(RangeError);
    expect(() => new AxisSpec("left", "linear")).toThrow(TypeError);
  });
});

describe("top and right axes", () => {
  it("derive their orientation from the geometry table", () => {
    expect(new AxisSpec("top", "linear", { min: 0, max: 1 }).orientation).toBe(AxisOrientation.X);
    expect(new AxisSpec("right", "linear", { min: 0, max: 1 }).orientation).toBe(AxisOrientation.Y);
    expect(new AxisSpec("left", "linear", { min: 0, max: 1 }).orientation).toBe(AxisOrientation.Y);
    expect(new AxisSpec("bottom", "linear", { min: 0, max: 1 }).orientation).toBe(AxisOrientation.X);
  });

  it("sit on the opposite plot edge and point outward", () => {
    expectSubset(axisLine(PLOT, AXIS_GEOMETRY.top).attrs, { x1: "40", y1: "20", x2: "340", y2: "20" });
    expectSubset(axisLine(PLOT, AXIS_GEOMETRY.right).attrs, { x1: "340", y1: "20", x2: "340", y2: "140" });

    const [topTick, topLabel] = axisTicks(PLOT, rangedScale("top"), AXIS_GEOMETRY.top);
    expectSubset(topTick.attrs, { y1: "20", y2: String(20 - TICK_LEN) });
    expect(Number(topLabel.attrs.y)).toBeLessThan(20 - TICK_LEN);

    const [rightTick, rightLabel] = axisTicks(PLOT, rangedScale("right", [0, 100]), AXIS_GEOMETRY.right, 5);
    expectSubset(rightTick.attrs, { x1: "340", x2: String(340 + TICK_LEN), y1: "140" });
    expect(Number(rightLabel.attrs.x)).toBe(340 + TICK_LEN + LABEL_GAP);
  });

  it("grid lines span the whole plot", () => {
    const [g] = axisGrid(PLOT, rangedScale("right", [0, 100]), AXIS_GEOMETRY.right, 5);
    expectSubset(g.attrs, { x1: "340", x2: "40" });
    const [h] = axisGrid(PLOT, rangedScale("top"), AXIS_GEOMETRY.top);
    expectSubset(h.attrs, { y1: "20", y2: "140" });
  });
});

// Run:  sour/sour.sh --headless sprouts/chart/tests

describe("svgEl", () => {
  it("builds a node, dropping empty attrs and normalizing children", () => {
    const n = svgEl("rect", { width: 10.456, fill: undefined, hidden: false }, ["a", [1, null]]);
    expect(n).toEqual({ tag: "rect", attrs: { width: "10.46" }, children: ["a", "1"] });
  });

  it("rejects bad tag and attribute names", () => {
    expect(() => svgEl("a b")).toThrow(TypeError);
    expect(() => svgEl("g", { "on click": "x" })).toThrow(TypeError);
  });
});

describe("attrValue", () => {
  it("handles numbers, strings, class arrays and style objects", () => {
    expect(attrValue("g", "x", 1.005)).toBe("1");
    expect(attrValue("g", "id", "a")).toBe("a");
    expect(attrValue("g", "class", ["a", "", "b"])).toBe("a b");
    expect(attrValue("g", "style", { fill: "red" })).toBe("fill: red");
  });

  it("throws on unsupported values", () => {
    expect(() => attrValue("g", "x", {})).toThrow(TypeError);
  });
});

describe("formatNumber", () => {
  it("rounds to two decimals and normalizes -0", () => {
    expect(formatNumber(1.236, "x")).toBe("1.24");
    expect(formatNumber(-0, "x")).toBe("0");
    expect(() => formatNumber(NaN, "x")).toThrow(/finite/);
  });
});

describe("styleString", () => {
  it("joins declarations, skipping empty values", () => {
    expect(styleString("g", { fill: "red", stroke: null, opacity: 0.5 })).toBe("fill: red; opacity: 0.5");
  });

  it("rejects unsafe CSS", () => {
    expect(() => styleString("g", { fill: "url(#x)" })).toThrow(/Unsafe/);
    expect(() => styleString("g", { fill: "red; x" })).toThrow(/Unsafe/);
  });
});

describe("normalizeChildren", () => {
  it("flattens, drops empties, formats numbers and keeps nodes", () => {
    const node = svgEl("g");
    expect(normalizeChildren("g", [["a", [2.5]], null, false, node])).toEqual(["a", "2.5", node]);
  });

  it("throws on unsupported children", () => {
    expect(() => normalizeChildren("g", [true])).toThrow(TypeError);
  });
});

describe("escapeAttr", () => {
  it("escapes & < > and both quote kinds", () => {
    expect(escapeAttr(`a&b<c>"d'`)).toBe("a&amp;b&lt;c&gt;&quot;d&#39;");
  });
});

describe("escapeText", () => {
  it("escapes & < > but leaves quotes", () => {
    expect(escapeText(`a&b<c>"d'`)).toBe(`a&amp;b&lt;c&gt;"d'`);
  });
});

describe("serialize", () => {
  it("renders nested nodes, self-closing empty ones, and escapes", () => {
    const tree = svgEl("g", { class: "a" }, [svgEl("line", { x1: 1 }), svgEl("text", { title: `"q"` }, ["a<b"])]);
    expect(serialize(tree)).toBe('<g class="a"><line x1="1"/><text title="&quot;q&quot;">a&lt;b</text></g>');
  });
});

describe("levelNodes", () => {
  const layout = {
    plot: { x: 30, y: 10, width: 160, height: 100 },
    scales: { left: { type: "linear", domain: [0, 100], map: v => 100 - v } }
  };
  const render = (spec) => levelNodes(layout, spec).map(serialize).join("");

  it("draws the line and the name, colored by stroke and fill", () => {
    const out = render({ name: "Max", value: 40, options: { color: "red", showValue: false } });
    expect(out).toContain('<line class="cl-chart-level" x1="30" y1="60" x2="190" y2="60" stroke="red"/>');
    expect(out).toContain('<text class="cl-chart-level-text" x="32" y="58" fill="red">Max</text>');
    expect(out).not.toContain("tick");
  });

  it("adds a tick and a label formatted like the axis when showValue is set", () => {
    const out = render({ name: "M", value: 30, options: { showValue: true, color: "red" } });
    expect(out).toContain("cl-chart-level-tick-label");
    expect(out).toContain(">30</text>");
    expect(levelNodes({ ...layout, scales: { left: { ...layout.scales.left, domain: [0, 5000] } } },
      { name: "M", value: 2000, options: { showValue: true } }).map(serialize).join("")).toContain(">2K</text>");
  });

  it("draws nothing for a hidden level, a level outside the domain, or without a left axis", () => {
    expect(render({ name: "h", value: 10, options: { visible: false } })).toBe("");
    expect(render({ name: "o", value: 500, options: {} })).toBe("");
    expect(levelNodes({ ...layout, scales: {} }, { name: "n", value: 10, options: {} })).toEqual([]);
  });
});

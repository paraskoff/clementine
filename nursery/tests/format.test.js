/* Tests for the Nursery's formatters and CSS check. They are plain functions, so no app needs to start. */

describe("nursery: formatters", function () {
  it("formats CSS and keeps the declarations", function () {
    var out = formatCss(".a{color:red;margin:0}.b{padding:1px}");
    expect(out).toContain("color");
    expect(out).toContain(".b");
    expect(out.split("\n").length).toBeGreaterThan(2);
  });

  it("is idempotent on the starter component (JS, CSS, props)", function () {
    ["js", "css"].forEach(function (kind) {
      var once = formatStructuredSource(DEFAULTS[kind], kind);
      expect(formatStructuredSource(once, kind)).toBe(once);
    });
    var props = JSON.stringify(DEFAULTS.props, null, 2);
    var fmt = formatStructuredSource(props, "props");
    expect(JSON.parse(fmt)).toEqual(DEFAULTS.props);
  });

  it("keeps ${} template expressions intact when formatting HTML", function () {
    var out = formatHtmlFragment("<ul><li>${a}</li><li>${b.c}</li></ul>");
    expect(out).toContain("${a}");
    expect(out).toContain("${b.c}");
  });
});

describe("nursery: CSS validation", function () {
  it("accepts balanced CSS", function () {
    expect(validateCSS(".a { color: red; }")).toBeFalsy();
  });
  it("reports an unclosed block", function () {
    expect(validateCSS(".a { color: red;")).toMatch(/Unclosed/);
  });
});

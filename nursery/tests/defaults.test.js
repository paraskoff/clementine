/* The starter component must itself be a valid component: this is what a new visitor sees first. */

describe("nursery: starter component", function () {
  it("has all six parts", function () {
    ["props", "js", "actions", "tests", "css", "readme"].forEach(function (k) { expect(DEFAULTS[k]).toBeDefined(); });
  });

  it("defines renderComponent and it returns HTML for the starter props", function () {
    var fn = new Function("escapeHTML", DEFAULTS.js + "\n;return typeof renderComponent === 'function' ? renderComponent : null;")(function (v) { return String(v); });
    expect(typeof fn).toBe("function");
    expect(typeof fn(DEFAULTS.props)).toBe("string");
  });

  it("has actions that evaluate to an object of handlers", function () {
    var handlers = new Function("return (" + DEFAULTS.actions + ");")();
    expect(typeof handlers).toBe("object");
    Object.keys(handlers).forEach(function (k) { expect(typeof handlers[k]).toBe("function"); });
  });
});

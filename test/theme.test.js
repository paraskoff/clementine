/* Palettes: every bundled palette must define the full token set in light AND dark, with enough contrast. */
var EXPECTED = ["clementine", "peach", "butter", "sage", "mint", "sky", "lavender", "rose"];
var COLOR_TOKENS = TOKENS.filter(function (k) { return !/^shadow|^backdrop/.test(k); });

describe("theme: palette list", function () {
  it("the full build bundles all eight pastel palettes", function () {
    expect(Clementine.paletteNames).toEqual(EXPECTED);
  });
  it("with no data-palette/data-theme attributes the default (clementine, light) applies", function () {
    var bare = readTokens(null, null), explicit = readTokens("clementine", "light");
    expect(bare.primary).toBe(explicit.primary);
    expect(bare.bg).toBe(explicit.bg);
  });
});

EXPECTED.forEach(function (palette) {
  ["light", "dark"].forEach(function (mode) {
    describe("theme: " + palette + " / " + mode, function () {
      var t;
      beforeEach(function () { t = readTokens(palette, mode); });

      it("defines every token, with opaque hex colours", function () {
        TOKENS.forEach(function (k) { expect(t[k] !== "").toBe(true); });
        COLOR_TOKENS.forEach(function (k) {
          if (!/^#[0-9a-f]{6}$/i.test(t[k])) throw new Error("--" + k + " must be an opaque #rrggbb colour, got " + JSON.stringify(t[k]));
        });
        expect(t.scheme).toBe(mode);
      });

      it("body text is readable on every surface (>= 4.5:1)", function () {
        ["bg", "surface", "surface-2", "surface-hover"].forEach(function (bg) {
          expectContrast(t.text, t[bg], 4.5, "--text on --" + bg);
          expectContrast(t["text-2"], t[bg], 4.5, "--text-2 on --" + bg);
        });
        expectContrast(t["text-3"], t.surface, 3, "--text-3 on --surface (placeholders only)");
      });

      it("primary works as text and as a button fill (>= 4.5:1)", function () {
        ["bg", "surface", "surface-2", "primary-soft"].forEach(function (bg) { expectContrast(t.primary, t[bg], 4.5, "--primary on --" + bg); });
        expectContrast(t["primary-contrast"], t.primary, 4.5, "--primary-contrast on --primary");
        expectContrast(t["primary-contrast"], t["primary-hover"], 4.5, "--primary-contrast on --primary-hover");
      });

      it("danger, warn and ok are readable as text, as badges and as fills (>= 4.5:1)", function () {
        ["danger", "warn", "ok"].forEach(function (k) {
          ["bg", "surface", "surface-2", k + "-soft"].forEach(function (bg) { expectContrast(t[k], t[bg], 4.5, "--" + k + " on --" + bg); });
        });
        expectContrast(t.surface, t.danger, 4.5, "--surface on --danger (danger button hover, error toast)");
        expectContrast(t.surface, t.text, 4.5, "--surface on --text (toast)");
      });

      it("form-control borders are visible (>= 3:1 against surfaces)", function () {
        ["surface", "surface-2", "bg"].forEach(function (bg) { expectContrast(t.control, t[bg], 3, "--control on --" + bg); });
      });

      it("surfaces are distinguishable from each other and from their borders", function () {
        expect(t.bg).not.toBe(t.surface);
        expect(t.surface).not.toBe(t["surface-2"]);
        expect(t.border).not.toBe(t.surface);
      });
    });
  });
});

describe("theme: palettes differ", function () {
  it("every palette has its own primary colour per mode", function () {
    ["light", "dark"].forEach(function (mode) {
      var seen = {};
      EXPECTED.forEach(function (p) {
        var c = readTokens(p, mode).primary;
        if (seen[c]) throw new Error(p + " and " + seen[c] + " share --primary " + c + " in " + mode);
        seen[c] = p;
      });
    });
  });
});

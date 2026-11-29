/* Clementine UI: light/dark mode + colour palette, persisted per app.
     app.theme.get()                         -> { mode: "auto"|"light"|"dark", palette }
     app.theme.set({ mode: "dark" })         app.theme.set({ palette: "mint" })
     app.theme.toggle()                      flips light <-> dark (leaves "auto")
   The attributes data-theme (resolved: light|dark) and data-palette go on <html>; the CSS reads them.
   The inline boot script in the page head applies the saved choice before first paint. */
(function (global) {
  "use strict";
  var C = global.Clementine;
  var MODES = ["auto", "light", "dark"];

  C.createTheme = function (appId, defaults) {
    defaults = defaults || {};
    var build = global.__CLEMENTINE_BUILD__ || {};
    var palettes = C.paletteNames || ["clementine"];
    var store = C.settingsStore(appId + ":clementine:theme");
    var d = document.documentElement;
    var original = { theme: d.getAttribute("data-theme"), palette: d.getAttribute("data-palette") };
    var listeners = [];
    var mq = global.matchMedia ? global.matchMedia("(prefers-color-scheme: dark)") : null;

    var saved = store.get(null) || {};
    var cur = {
      mode: MODES.indexOf(saved.mode) >= 0 ? saved.mode : (MODES.indexOf(defaults.mode) >= 0 ? defaults.mode : "auto"),
      palette: palettes.indexOf(saved.palette) >= 0 ? saved.palette : (palettes.indexOf(defaults.palette) >= 0 ? defaults.palette : (palettes.indexOf(build.palette) >= 0 ? build.palette : palettes[0]))
    };

    function resolved() { return cur.mode === "auto" ? (mq && mq.matches ? "dark" : "light") : cur.mode; }

    function apply() {
      var r = resolved();
      d.setAttribute("data-theme", r);
      d.setAttribute("data-palette", cur.palette);
      var bg = global.getComputedStyle(d).getPropertyValue("--bg").trim();
      var meta = document.querySelector('meta[name="theme-color"]');
      if (meta && bg) meta.setAttribute("content", bg);
      // Atelier (the hub app) can tint the system bars; a no-op anywhere else.
      if (bg) C.hub.call("setSystemBars", bg, r === "dark");
      listeners.slice().forEach(function (fn) { try { fn(api.get()); } catch (e) { C.warn(e); } });
    }

    function onSystemChange() { if (cur.mode === "auto") apply(); }
    if (mq) { if (mq.addEventListener) mq.addEventListener("change", onSystemChange); else if (mq.addListener) mq.addListener(onSystemChange); }

    var api = {
      get: function () { return { mode: cur.mode, palette: cur.palette, resolved: resolved() }; },
      palettes: function () { return palettes.slice(); },
      resolved: resolved,
      set: function (next) {
        next = next || {};
        if (next.mode && MODES.indexOf(next.mode) >= 0) cur.mode = next.mode;
        if (next.palette && palettes.indexOf(next.palette) >= 0) cur.palette = next.palette;
        store.set({ mode: cur.mode, palette: cur.palette });
        apply();
      },
      toggle: function () { api.set({ mode: resolved() === "dark" ? "light" : "dark" }); },
      subscribe: function (fn) { listeners.push(fn); return function () { var i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; },
      // Colour swatch for a palette in the current mode, read from the real CSS.
      swatch: function (palette) {
        var probe = document.createElement("div");
        probe.setAttribute("data-palette", palette); probe.setAttribute("data-theme", resolved());
        probe.style.cssText = "position:absolute;visibility:hidden";
        document.body.appendChild(probe);
        var c = global.getComputedStyle(probe).getPropertyValue("--primary").trim();
        document.body.removeChild(probe);
        return c;
      },
      apply: apply,
      destroy: function () {
        if (mq) { if (mq.removeEventListener) mq.removeEventListener("change", onSystemChange); else if (mq.removeListener) mq.removeListener(onSystemChange); }
        listeners = [];
        if (original.theme === null) d.removeAttribute("data-theme"); else d.setAttribute("data-theme", original.theme);
        if (original.palette === null) d.removeAttribute("data-palette"); else d.setAttribute("data-palette", original.palette);
      }
    };
    apply();
    return api;
  };
})(window);

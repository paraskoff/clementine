/* Clementine core: namespace + small utilities shared by every module. */
(function (global) {
  "use strict";
  var C = global.Clementine = global.Clementine || {};

  C.$ = function (sel, root) { return (root || document).querySelector(sel); };
  C.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  // Short, sortable-ish unique id: prefix_time_random
  C.uid = function (prefix) {
    return (prefix || "id") + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
  };

  // Deep copy of plain JSON-like data (also unwraps state proxies).
  C.clone = function (v) { return v === undefined ? v : JSON.parse(JSON.stringify(v)); };

  C.debounce = function (fn, ms) {
    var t = null;
    var d = function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { t = null; fn.apply(self, args); }, ms);
    };
    d.cancel = function () { clearTimeout(t); t = null; };
    d.flush = function () { if (t !== null) { clearTimeout(t); t = null; fn(); } };
    return d;
  };

  C.isPlainObject = function (v) { return !!v && typeof v === "object" && !Array.isArray(v); };

  // Dev-time diagnostics. Never throws; silent unless something is wrong.
  C.warn = function () {
    if (global.console && console.warn) console.warn.apply(console, ["[clementine]"].concat([].slice.call(arguments)));
  };
})(window);

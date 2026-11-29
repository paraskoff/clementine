/* Clementine core: build info and the (optional) Atelier hub bridge. */
(function (global) {
  "use strict";
  var C = global.Clementine;
  var build = global.__CLEMENTINE_BUILD__ || {};

  C.version = build.version || "dev";
  C.build = build.build || "dev";
  C.testMode = !!build.test; // test pages create apps but do not auto-start them

  C.env = {};
  // Evaluated lazily so tests can install/remove a fake hub at any time.
  Object.defineProperty(C.env, "isHub", {
    get: function () { return !!(global.AndroidHub && typeof global.AndroidHub.saveFile === "function"); }
  });

  // Calls a method on the Atelier bridge if it exists; returns undefined otherwise.
  C.hub = {
    has: function (method) { return !!(global.AndroidHub && typeof global.AndroidHub[method] === "function"); },
    call: function (method) {
      if (!C.hub.has(method)) return undefined;
      try { return global.AndroidHub[method].apply(global.AndroidHub, [].slice.call(arguments, 1)); }
      catch (e) { C.warn("hub." + method + " failed:", e); return undefined; }
    }
  };
})(window);

/* Clementine core: reactive state store.
   - state is a Proxy tree; any write notifies subscribers once per microtask (writes are coalesced)
   - proxies are cached per object, so state.items[0] === state.items[0]
   - "ephemeral" top-level keys are device-local UI state: writes to them are reported as
     { data: false } so persistence/sync can tell them apart from real data changes. */
(function (global) {
  "use strict";
  var C = global.Clementine;

  function isTrackable(v) {
    if (!v || typeof v !== "object") return false;
    if (Array.isArray(v)) return true;
    var proto = Object.getPrototypeOf(v);
    return proto === Object.prototype || proto === null;
  }

  C.store = function createStore(initial, options) {
    options = options || {};
    var ephemeral = options.ephemeral || [];
    var raw = isTrackable(initial) ? initial : {};
    var proxies = new WeakMap();   // target -> proxy (stable identity)
    var rawOf = new WeakMap();     // proxy  -> target
    var owner = new WeakMap();     // target -> top-level key it was first reached through
    var listeners = [];
    var depth = 0, scheduled = false, dirty = false, dirtyData = false, rendering = false;

    function unwrap(v) { return v && typeof v === "object" && rawOf.has(v) ? rawOf.get(v) : v; }

    function schedule(isData) {
      dirty = true;
      if (isData) dirtyData = true;
      if (depth > 0 || scheduled) return;
      scheduled = true;
      Promise.resolve().then(flush);
    }

    function flush() {
      scheduled = false;
      if (depth > 0 || !dirty) return;
      var info = { data: dirtyData };
      dirty = false; dirtyData = false;
      listeners.slice().forEach(function (fn) {
        try { fn(info); } catch (e) { C.warn("store subscriber failed:", e); }
      });
    }

    function noteWrite(target, prop) {
      if (rendering) C.warn("state was modified during render (key \"" + String(prop) + "\"). Render must be pure; move this into an action.");
      var key = target === raw ? prop : owner.get(target);
      schedule(ephemeral.indexOf(key) < 0);
    }

    function wrap(target, topKey) {
      if (proxies.has(target)) return proxies.get(target);
      if (!owner.has(target)) owner.set(target, topKey);
      var proxy = new Proxy(target, {
        get: function (t, prop, receiver) {
          var v = Reflect.get(t, prop, receiver);
          if (typeof prop === "symbol" || !isTrackable(v)) return v;
          return wrap(v, t === raw ? prop : owner.get(t));
        },
        set: function (t, prop, value, receiver) {
          value = unwrap(value);
          var had = Object.prototype.hasOwnProperty.call(t, prop), old = t[prop];
          var ok = Reflect.set(t, prop, value, receiver === proxy ? t : receiver);
          if (ok && (!had || !Object.is(old, value))) noteWrite(t, prop);
          return ok;
        },
        deleteProperty: function (t, prop) {
          var had = Object.prototype.hasOwnProperty.call(t, prop);
          var ok = Reflect.deleteProperty(t, prop);
          if (ok && had) noteWrite(t, prop);
          return ok;
        }
      });
      proxies.set(target, proxy);
      rawOf.set(proxy, target);
      return proxy;
    }

    var state = wrap(raw, null);

    var store = {
      state: state,
      // Plain (unproxied) root object. Treat as read-only; use it for serialisation.
      raw: function () { return raw; },
      subscribe: function (fn) {
        listeners.push(fn);
        return function () { var i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); };
      },
      // Group several writes; subscribers still run once (after the current task).
      batch: function (fn) { depth++; try { fn(state); } finally { depth--; if (depth === 0 && dirty) schedule(false); } },
      // Run pending notifications now (handy in tests and before unload).
      flush: function () { if (dirty && depth === 0) flush(); },
      // Replace the contents of the root object (same root proxy). Counts as a data change.
      replace: function (next, opts) {
        opts = opts || {};
        var keep = opts.keepEphemeral !== false;
        store.batch(function () {
          Object.keys(raw).forEach(function (k) { if (!(keep && ephemeral.indexOf(k) >= 0)) delete state[k]; });
          Object.keys(next || {}).forEach(function (k) { if (!(keep && ephemeral.indexOf(k) >= 0)) state[k] = next[k]; });
        });
      },
      isEphemeral: function (key) { return ephemeral.indexOf(key) >= 0; },
      // State without device-local keys: what persistence, sync and backups should carry.
      snapshot: function () {
        var out = {};
        Object.keys(raw).forEach(function (k) { if (ephemeral.indexOf(k) < 0) out[k] = C.clone(raw[k]); });
        return out;
      },
      // While true, writes log a warning (used around render()).
      setRendering: function (v) { rendering = !!v; }
    };
    return store;
  };
})(window);

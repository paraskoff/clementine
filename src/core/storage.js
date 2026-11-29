/* Clementine core: guarded persistence.
   An app's data lives in ONE localStorage key as an envelope:
     { __clementine: 1, version, updatedAt, state }
   - load() never throws: corrupt JSON is kept under "<key>:corrupt" (so nothing is silently lost) and
     the app falls back to its seed data
   - save() never throws: quota/private-mode errors are reported through onStatus and returned as false
   - an older/foreign shape (no envelope) or an older version goes through migrate(old, fromVersion)
   The backend is a tiny adapter { read(key), write(key, value), remove(key) } so another store
   (e.g. IndexedDB) can be swapped in later; the default one uses window.localStorage (looked up
   on every call, so tests can fake it). */
(function (global) {
  "use strict";
  var C = global.Clementine;

  C.localAdapter = function () {
    return {
      read: function (key) { var s = global.localStorage.getItem(key); return s === null ? undefined : JSON.parse(s); },
      write: function (key, value) { global.localStorage.setItem(key, JSON.stringify(value)); },
      remove: function (key) { global.localStorage.removeItem(key); },
      readText: function (key) { return global.localStorage.getItem(key); },
      writeText: function (key, text) { global.localStorage.setItem(key, text); }
    };
  };

  C.persistence = function (opts) {
    var key = opts.key, version = opts.version || 1, adapter = opts.adapter || C.localAdapter();
    var status = { ok: true, message: "" };

    function setStatus(ok, message) {
      var changed = status.ok !== ok || status.message !== message;
      status = { ok: ok, message: message };
      if (changed && opts.onStatus) { try { opts.onStatus(status); } catch (e) { C.warn(e); } }
    }

    return {
      key: key,
      status: function () { return status; },
      // -> { state, updatedAt, source: "storage" | "empty" | "corrupt" | "migrated" }
      load: function () {
        var stored;
        try { stored = adapter.read(key); }
        catch (e) {
          try { if (adapter.readText) adapter.writeText(key + ":corrupt", adapter.readText(key)); } catch (e2) { /* nothing more we can do */ }
          setStatus(false, "Saved data could not be read (a copy was kept)");
          return { state: undefined, updatedAt: 0, source: "corrupt", error: e };
        }
        if (stored === undefined || stored === null) return { state: undefined, updatedAt: 0, source: "empty" };
        var isEnvelope = C.isPlainObject(stored) && stored.__clementine === 1;
        var from = isEnvelope ? stored.version : 0, state = isEnvelope ? stored.state : stored;
        var updatedAt = Number(isEnvelope ? stored.updatedAt : stored && stored.updatedAt) || 0;
        var source = "storage";
        if (!isEnvelope || from !== version) {
          if (typeof opts.migrate === "function") {
            try { state = opts.migrate(state, from); source = "migrated"; }
            catch (e3) { setStatus(false, "Saved data could not be migrated"); return { state: undefined, updatedAt: 0, source: "corrupt", error: e3 }; }
          } else if (!isEnvelope) { /* legacy shape without a migrate hook: use as-is */ }
        }
        if (!C.isPlainObject(state)) return { state: undefined, updatedAt: 0, source: "empty" };
        return { state: state, updatedAt: updatedAt, source: source };
      },
      save: function (state, updatedAt) {
        try {
          adapter.write(key, { __clementine: 1, version: version, updatedAt: updatedAt || 0, state: state });
          setStatus(true, "");
          return true;
        } catch (e) {
          setStatus(false, "Could not save on this device (storage full or blocked)");
          return false;
        }
      },
      remove: function () { try { adapter.remove(key); } catch (e) { /* ignore */ } }
    };
  };

  // Small keyed JSON helper for framework settings (theme, sync config). Never throws.
  C.settingsStore = function (key, adapter) {
    adapter = adapter || C.localAdapter();
    return {
      get: function (fallback) {
        try { var v = adapter.read(key); return v === undefined ? fallback : v; } catch (e) { return fallback; }
      },
      set: function (value) { try { adapter.write(key, value); return true; } catch (e) { return false; } },
      remove: function () { try { adapter.remove(key); } catch (e) { /* ignore */ } }
    };
  };
})(window);

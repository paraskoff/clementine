/* Clementine data: background sync engine.
   Local state is always the source of truth: the UI never waits for the network. The engine
   compares timestamps (last write wins), pushes after edits (debounced), pulls when the app comes
   back to the foreground, and retries after failures. Before it overwrites local data with remote
   data it keeps the previous local state ("restore previous" in Settings).

   An adapter talks to one backend:
     factory(config, ctx) -> { pull(), push(payload, rev), test(), validate() }
       pull()  -> null | { state, updatedAt, rev }
       push()  -> { rev }      throws an Error with code "conflict" if rev is stale
     Errors carry a code: "network" | "auth" | "conflict" | "config" | "server".
   Register with Clementine.sync.register(name, factory, meta) (see sync-gsheets.js). */
(function (global) {
  "use strict";
  var C = global.Clementine;
  var DEBOUNCE = 1200, STALE = 60000, BACKOFF = [5000, 15000, 60000, 300000];

  var registry = {};

  function syncError(code, message) { var e = new Error(message); e.code = code; return e; }

  // Shared HTTP helper for adapters: turns failures into coded errors, never includes secrets.
  function http(url, init, explain) {
    return fetch(url, init).then(function (res) { return res; }, function () {
      throw syncError("network", "Could not reach the server. Check your connection.");
    }).then(function (res) {
      if (res.ok) return res;
      var code = res.status === 401 || res.status === 403 ? "auth" : res.status === 409 || res.status === 412 || res.status === 422 ? "conflict" : res.status >= 500 ? "server" : "config";
      var msg = explain && explain(res.status);
      throw syncError(code, msg || "The server answered with HTTP " + res.status + ".");
    });
  }

  // Merge two states: arrays of {id} objects are united by id (newer updatedAt wins, otherwise the
  // remote copy wins when remoteNewer). Other keys come from the newer side. Deletions do not propagate.
  function time(v) { return typeof v === "number" ? v : v ? Date.parse(v) || 0 : 0; }
  function mergeById(local, remote, opts) {
    var remoteNewer = !opts || opts.remoteNewer !== false, out = {};
    var keys = Object.keys(local || {});
    Object.keys(remote || {}).forEach(function (k) { if (keys.indexOf(k) < 0) keys.push(k); });
    keys.forEach(function (k) {
      var a = local && local[k], b = remote && remote[k];
      if (a === undefined) { out[k] = b; return; }
      if (b === undefined) { out[k] = a; return; }
      var idArrays = Array.isArray(a) && Array.isArray(b) && a.concat(b).every(function (x) { return C.isPlainObject(x) && x.id !== undefined; });
      if (!idArrays) { out[k] = remoteNewer ? b : a; return; }
      var byId = {}, order = [];
      a.forEach(function (x) { byId[x.id] = x; order.push(x.id); });
      b.forEach(function (x) {
        if (!Object.prototype.hasOwnProperty.call(byId, x.id)) { byId[x.id] = x; order.push(x.id); return; }
        var la = time(byId[x.id].updatedAt), lb = time(x.updatedAt);
        if (lb > la || (lb === la && remoteNewer)) byId[x.id] = x;
      });
      out[k] = order.map(function (id) { return byId[id]; });
    });
    return out;
  }

  C.sync = {
    register: function (name, factory, meta) { registry[name] = { factory: factory, meta: meta || {} }; },
    providers: function () { return Object.keys(registry); },
    meta: function (name) { return registry[name] ? registry[name].meta : null; },
    _registry: function () { return registry; }, // for tests
    mergeById: mergeById,
    error: syncError,
    http: http,

    create: function (app, opts) {
      opts = opts || {};
      var store = C.settingsStore(app.id + ":clementine:sync");
      var prevStore = C.settingsStore(app.persistence.key + ":prev");
      var cfg = Object.assign({ provider: "", config: {}, auto: opts.auto !== false, lastSyncAt: 0, rev: null, dirty: false }, store.get({}));
      var status = { state: cfg.provider ? "idle" : "off", message: cfg.provider ? "Connected" : "Not set up" };
      var listeners = [], pushTimer = null, retryTimer = null, retryIdx = 0, busy = null, destroyed = false;

      function save() { store.set(cfg); }
      function redact(msg) {
        var t = cfg.config && cfg.config.token;
        msg = String(msg || "");
        return t && String(t).length > 3 ? msg.split(String(t)).join("***") : msg;
      }
      function setStatus(state, message) {
        status = { state: state, message: redact(message) };
        listeners.slice().forEach(function (fn) { try { fn(engine.status()); } catch (e) { C.warn(e); } });
      }
      function adapter(overrideCfg) {
        var useCfg = overrideCfg || cfg;
        var entry = registry[useCfg.provider];
        if (!entry) return null;
        return entry.factory(useCfg.config || {}, {
          appId: app.id,
          saveConfig: function (patch) { cfg.config = Object.assign({}, cfg.config, patch); save(); }
        });
      }
      function local() { return { state: app.snapshot(), updatedAt: app.updatedAt }; }

      function keepPrevious() {
        var l = local();
        prevStore.set({ state: l.state, updatedAt: l.updatedAt, savedAt: Date.now() });
      }
      function succeeded(message) {
        cfg.lastSyncAt = Date.now(); cfg.dirty = false; save();
        retryIdx = 0; clearTimeout(retryTimer);
        setStatus("synced", message || "Up to date");
      }
      function failed(err) {
        var code = err && err.code, msg = (err && err.message) || "Sync failed";
        if (code === "network") { setStatus("offline", "Offline - will sync when you are back online"); scheduleRetry(); }
        else if (code === "server") { setStatus("error", msg); scheduleRetry(); }
        else setStatus("error", msg);
        return { ok: false, error: redact(msg), code: code };
      }
      function scheduleRetry() {
        if (destroyed) return;
        clearTimeout(retryTimer);
        var wait = BACKOFF[Math.min(retryIdx++, BACKOFF.length - 1)];
        retryTimer = setTimeout(function () { engine.pull({ silent: true }); }, wait);
      }

      async function doPush(ad, rev, allowRetry) {
        var l = local();
        try {
          var res = await ad.push({ state: l.state, updatedAt: l.updatedAt }, rev);
          cfg.rev = res && res.rev !== undefined ? res.rev : cfg.rev;
          succeeded("Saved to the cloud");
          return { ok: true, pushed: true };
        } catch (err) {
          if (err.code === "conflict" && allowRetry) return reconcile(ad, false);
          throw err;
        }
      }

      // pull -> compare -> (apply remote | push local | nothing)
      async function reconcile(ad, allowRetry) {
        var remote = await ad.pull();
        var l = local();
        if (!remote || !remote.state) { cfg.rev = remote ? remote.rev : null; return doPush(ad, cfg.rev, allowRetry); }
        cfg.rev = remote.rev !== undefined ? remote.rev : null;
        var remoteAt = Number(remote.updatedAt) || 0;
        if (remoteAt > l.updatedAt) {
          keepPrevious();
          if (typeof opts.merge === "function" && l.updatedAt > 0) {
            var merged = opts.merge(l.state, remote.state, { remoteNewer: true });
            app.applyLocal(merged);               // merged result is new local data ...
            await doPush(ad, cfg.rev, false);     // ... and goes back to the cloud
            return { ok: true, merged: true };
          }
          app.applyRemote(remote.state, remoteAt);
          succeeded("Updated from the cloud");
          return { ok: true, pulled: true };
        }
        if (l.updatedAt > remoteAt) return doPush(ad, cfg.rev, allowRetry);
        succeeded("Up to date");
        return { ok: true };
      }

      function run(fn) { // one sync at a time; callers during a run share its result
        if (busy) return busy;
        busy = (async function () { try { return await fn(); } finally { busy = null; } })();
        return busy;
      }

      var engine = {
        configured: function () { return !!(cfg.provider && registry[cfg.provider]); },
        provider: function () { return cfg.provider; },
        auto: function () { return !!cfg.auto; },
        config: function () { return Object.assign({}, cfg.config); },
        status: function () { return { state: status.state, message: status.message, lastSyncAt: cfg.lastSyncAt, dirty: cfg.dirty, provider: cfg.provider, configured: engine.configured() }; },
        onStatus: function (fn) { listeners.push(fn); return function () { var i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; },

        configure: function (next) {
          cfg.provider = next.provider; cfg.config = Object.assign({}, next.config); cfg.auto = next.auto !== false;
          cfg.rev = null; cfg.dirty = false; save();
          setStatus("idle", "Connected");
        },
        disconnect: function () {
          clearTimeout(pushTimer); clearTimeout(retryTimer);
          cfg = { provider: "", config: {}, auto: cfg.auto, lastSyncAt: 0, rev: null, dirty: false };
          store.remove();
          setStatus("off", "Not set up");
        },
        validate: function (candidate) { var ad = adapter(candidate); return ad ? ad.validate() : "Pick a provider"; },
        // Checks credentials without touching local or remote data.
        test: async function (candidate) {
          var ad = adapter(candidate);
          if (!ad) return { ok: false, error: "Pick a provider" };
          var problem = ad.validate();
          if (problem) return { ok: false, error: problem };
          try { return { ok: true, message: await ad.test() }; }
          catch (err) {
            var t = candidate && candidate.config && candidate.config.token, msg = String(err.message || err);
            if (t) msg = msg.split(String(t)).join("***");
            return { ok: false, error: msg, code: err.code };
          }
        },

        // Called by the app after a data change (not for device-local UI state).
        notifyChange: function () {
          if (!engine.configured()) return;
          cfg.dirty = true; save();
          if (!cfg.auto) return;
          if (global.navigator && navigator.onLine === false) { setStatus("offline", "Offline - will sync when you are back online"); return; }
          clearTimeout(pushTimer);
          pushTimer = setTimeout(function () { engine.pull({ silent: true }); }, DEBOUNCE);
        },

        // Reconcile with the cloud now: applies newer remote data or pushes newer local data.
        pull: function (o) {
          if (!engine.configured()) return Promise.resolve({ ok: false, error: "Sync is not set up" });
          return run(async function () {
            var ad = adapter();
            var problem = ad.validate();
            if (problem) { setStatus("error", problem); return { ok: false, error: problem }; }
            setStatus("syncing", "Syncing...");
            try { return await reconcile(ad, true); } catch (err) { return failed(err); }
          });
        },
        syncNow: function () { return engine.pull({ silent: false }); },

        hasPrevious: function () { var p = prevStore.get(null); return !!(p && p.state); },
        previousInfo: function () { var p = prevStore.get(null); return p ? { savedAt: p.savedAt, updatedAt: p.updatedAt } : null; },
        // Put back the local data that was replaced by the last pull. It becomes the newest data (and syncs up).
        restorePrevious: function () {
          var p = prevStore.get(null);
          if (!p || !p.state) return false;
          keepPrevious();
          app.applyLocal(p.state);
          return true;
        },
        destroy: function () {
          destroyed = true; clearTimeout(pushTimer); clearTimeout(retryTimer);
          global.removeEventListener("online", onOnline);
          document.removeEventListener("visibilitychange", onVisible);
          listeners = [];
        }
      };

      function onOnline() { if (engine.configured() && cfg.auto && (cfg.dirty || status.state === "offline" || status.state === "error")) engine.pull({ silent: true }); }
      function onVisible() {
        if (document.visibilityState !== "visible" || !engine.configured() || !cfg.auto) return;
        if (Date.now() - (cfg.lastSyncAt || 0) >= STALE) engine.pull({ silent: true });
      }
      global.addEventListener("online", onOnline);
      document.addEventListener("visibilitychange", onVisible);
      return engine;
    }
  };
})(window);

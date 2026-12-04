/* Clementine core: createApp() wires everything together.

   const app = Clementine.createApp({
     id: "my-app",                         // lowercase letters, digits, "-"; must match manifest.json
     name: "My app",                       // shown in the header (default: the build name)
     state: { items: [], ui: {} },         // defaults; saved data is merged over them
     persist: { key, version, migrate(old, fromVersion), ephemeral: ["ui"] },
     seed() { return { items: [...] }; },  // first run only
     render({ state, html, t, app, $ }) { return html`...`; },  // or { regionName: fn } for several regions; t() translates (see core/i18n.js)
     actions: { "item.add"({ state, form, data, id, app }) { ... } },
     settings({ app, html }) { return html`...`; },             // extra block in Settings
     sync: { merge }, shell: { version: "1.0" },
     theme: "mint"                         // default palette
   });

   render() is a pure function of state. Every state write re-renders (coalesced into one pass),
   saves to localStorage and, if sync is set up, schedules a sync. */
(function (global) {
  "use strict";
  var C = global.Clementine;

  C.createApp = function createApp(def) {
    if (!def || !/^[a-z0-9-]+$/.test(def.id || "")) throw new Error('createApp: "id" is required and may only contain a-z, 0-9 and "-".');
    var build = global.__CLEMENTINE_BUILD__ || {};
    var persistOpts = Object.assign({ version: 1, ephemeral: [] }, def.persist);
    persistOpts.key = persistOpts.key || def.id + ":clementine:data";

    var app = { def: def, id: def.id, title: def.name || build.name || def.id, version: persistOpts.version, updatedAt: 0, started: false,
                shellOptions: def.shell === false ? null : (typeof def.shell === "object" ? def.shell : {}) };
    var store, persistence, actionsCtl, unsubscribe, ownedRoot = false, remoteStamp = null, prevActiveRoot = null, prevI18n = null, unsubscribeI18n, warnedRegion = {};

    app.persistence = persistence = C.persistence({ key: persistOpts.key, version: persistOpts.version, migrate: persistOpts.migrate, adapter: persistOpts.adapter,
      onStatus: function () { if (app.started) { C.settings.refresh(app); } } });

    // translate: app text and Clementine's own text alike (the i18n object exists once the app has started)
    app.t = function (key, vars) { return app.i18n ? app.i18n.t(key, vars) : C.t(key, vars); };

    app.$ = function (sel) { return C.$(sel, app.root); };
    app.$$ = function (sel) { return C.$$(sel, app.root); };
    app.toast = C.toast; app.confirm = C.confirm; app.dialog = C.dialog;
    app.modal = {
      open: function (id) { var el = app.root.querySelector("#" + id) || document.getElementById(id); return C.modal.open(el || id); },
      close: function (id) { var el = app.root.querySelector("#" + id) || document.getElementById(id); C.modal.close(el || id); }
    };

    /* ------------------------------------------------------------ data */
    app.snapshot = function () { return store.snapshot(); };
    // Replace data as a local edit: bumps updatedAt and syncs.
    app.applyLocal = function (snapshot) { store.replace(snapshot); store.flush(); };
    // Replace data with what the cloud has: keeps the cloud's timestamp, does not echo back.
    app.applyRemote = function (snapshot, updatedAt) { remoteStamp = updatedAt || Date.now(); store.replace(snapshot); store.flush(); };
    app.flush = function () { store.flush(); };

    function onChange(info) {
      var fromRemote = remoteStamp !== null;
      if (fromRemote) { app.updatedAt = remoteStamp; remoteStamp = null; }
      else if (info.data) app.updatedAt = Date.now();
      persistence.save(store.raw(), app.updatedAt);
      app.render();
      C.settings.refresh(app);                   // keeps an open Settings dialog (and its app block) current
      if (info.data && !fromRemote && app.sync) app.sync.notifyChange();
    }

    /* ---------------------------------------------------------- render */
    app.render = function () {
      if (!app.started || !def.render) return;
      var regions = typeof def.render === "function" ? { main: def.render } : def.render;
      Object.keys(regions).forEach(function (name) {
        var target = app.root.querySelector('[data-region="' + name + '"]');
        if (!target) { if (!warnedRegion[name]) { warnedRegion[name] = 1; C.warn('render: no element with data-region="' + name + '" in body.html'); } return; }
        store.setRendering(true);
        try {
          var out = regions[name]({ state: app.state, html: C.html, esc: C.esc, app: app, $: app.$, t: app.t, i18n: app.i18n, locale: app.i18n.locale() });
          if (out !== undefined) C.patch(target, out);
        } catch (e) { C.reportError(e); }
        finally { store.setRendering(false); }
      });
    };

    /* ----------------------------------------------------------- start */
    app.start = function (rootEl) {
      if (app.started) return app;
      // validate first, so a mistake in createApp() leaves no global state behind
      var builtin = C.settings.actions(app), user = def.actions || {};
      Object.keys(user).forEach(function (k) { if (builtin[k]) throw new Error('createApp: action name "' + k + '" is reserved by Clementine.'); });
      try { return boot(rootEl, builtin, user); }
      catch (e) {
        if (app.theme) app.theme.destroy();
        if (app.i18n) { app.i18n.destroy(); app.i18n = null; }
        if (unsubscribeI18n) unsubscribeI18n();
        C.activeI18n = prevI18n;
        if (app.sync) app.sync.destroy();
        if (unsubscribe) unsubscribe();
        if (actionsCtl) actionsCtl.destroy();
        C.activeRoot = prevActiveRoot;
        app.started = false;
        throw e;
      }
    };

    function boot(rootEl, builtin, user) {
      var root = app.root = rootEl || document.getElementById("clementine-root") || document.body;
      root.classList.add("cl-app");
      var markup = def.body !== undefined ? String(def.body) : null;
      if (!root.hasChildNodes()) {
        var tpl = document.getElementById("clementine-body");
        if (markup !== null) { root.innerHTML = markup; ownedRoot = true; }
        else if (tpl && tpl.content) { root.appendChild(tpl.content.cloneNode(true)); ownedRoot = true; }
      }
      prevActiveRoot = C.activeRoot; C.activeRoot = root;
      prevI18n = C.activeI18n; app.i18n = C.activeI18n = C.createI18n(def.id);   // before anything is drawn: the saved language is used from the first paint

      var loaded = persistence.load();
      var initial = loaded.state;
      app.updatedAt = loaded.updatedAt || 0;
      if (!initial) { initial = typeof def.seed === "function" ? def.seed() : {}; app.updatedAt = 0; } // seed data never beats real cloud data
      initial = Object.assign({}, C.clone(def.state || {}), initial);
      app.store = store = C.store(initial, { ephemeral: persistOpts.ephemeral });
      app.state = store.state;

      app.theme = C.createTheme(def.id, { palette: typeof def.theme === "string" ? def.theme : def.theme && def.theme.palette, mode: def.theme && def.theme.mode });
      app.sync = def.sync === false ? C.noSync() : C.sync.create(app, typeof def.sync === "object" ? def.sync : {});
      app.sync.onStatus(function () { if (app.started) { C.shell.refresh(app); C.settings.refresh(app); } });
      app.theme.subscribe(function () { if (app.started) { C.shell.refresh(app); C.settings.refresh(app); } });
      unsubscribeI18n = app.i18n.subscribe(function () { if (app.started) { app.render(); C.shell.refresh(app); C.settings.refresh(app); } });   // a language change is not a data change: nothing is saved or synced

      if (def.render && typeof def.render === "function" && !root.querySelector('[data-region="main"]')) {
        var main = document.createElement("main"); main.setAttribute("data-region", "main");
        var foot = root.querySelector("[data-shell-footer]");
        root.insertBefore(main, foot);
      }

      var registry = Object.assign({}, builtin, user);
      actionsCtl = C.actions(root, registry, function (el, event) {
        var ctx = { app: app, state: app.state, el: el, event: event, data: Object.assign({}, el.dataset), id: el.dataset.id, html: C.html, $: app.$,
                    t: app.t, i18n: app.i18n, locale: app.i18n.locale(), toast: C.toast, confirm: C.confirm, value: el.type === "checkbox" ? el.checked : el.value };
        if (el.tagName === "FORM") { ctx.form = C.formData(el); ctx.formEl = el; } else ctx.formEl = el.form || null;
        return ctx;
      });

      app.started = true;
      C.shell.mount(app);
      unsubscribe = store.subscribe(onChange);
      app.render();
      if (typeof def.onStart === "function") def.onStart(app);
      if (app.sync.configured() && app.sync.auto()) app.sync.pull({ silent: true });
      return app;
    }

    app.destroy = function () {
      if (!app.started) return;
      app.started = false;
      if (unsubscribe) unsubscribe();
      if (actionsCtl) actionsCtl.destroy();
      app.sync.destroy(); app.theme.destroy();
      if (unsubscribeI18n) unsubscribeI18n();
      app.i18n.destroy(); C.activeI18n = prevI18n;
      C.modal.closeAll();
      C.shell.unmount(app);
      if (ownedRoot) app.root.innerHTML = "";
      app.root.classList.remove("cl-app");
      C.activeRoot = prevActiveRoot;
    };

    C.lastApp = app;
    if (!C.testMode && def.autoStart !== false) {
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { app.start(); });
      else app.start();
    }
    return app;
  };

  // Stand-in used when sync is disabled (sync: false), so callers never need to check.
  C.noSync = function () {
    var noop = function () {}, status = { state: "off", message: "Sync is off", lastSyncAt: 0, dirty: false, provider: "", configured: false };
    return { configured: function () { return false; }, provider: function () { return ""; }, auto: function () { return false; }, config: function () { return {}; },
             status: function () { return status; }, onStatus: function () { return noop; }, notifyChange: noop, pull: function () { return Promise.resolve({ ok: false, error: "Sync is off" }); },
             syncNow: function () { return Promise.resolve({ ok: false, error: "Sync is off" }); }, hasPrevious: function () { return false; }, destroy: noop,
             configure: noop, disconnect: noop, validate: function () { return "Sync is off"; }, test: function () { return Promise.resolve({ ok: false, error: "Sync is off" }); }, restorePrevious: function () { return false; } };
  };
})(window);

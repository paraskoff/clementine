/* Clementine UI: the built-in Settings dialog: Appearance, Backup, Sync and About, plus optional
   app-specific content (createApp({ settings: ctx => html`...` })).
   Form values live in a small draft object, so refreshing the dialog (status changes, theme changes)
   never wipes what the user is typing. */
(function (global) {
  "use strict";
  var C = global.Clementine, html = C.html;

  function ui(app) { return app._ui || (app._ui = { dialog: null, editing: false, draft: null, test: null, busy: false }); }

  function draftFromEngine(app) {
    var s = app.sync;
    return { provider: s.provider() || (C.sync.providers()[0] || ""), config: s.configured() ? s.config() : {}, auto: s.configured() ? s.auto() : true };
  }

  function syncSection(app) {
    var s = app.sync, st = s.status(), u = ui(app);
    var showForm = !s.configured() || u.editing;
    if (!showForm) {
      var dot = st.state === "synced" ? "is-ok" : st.state === "syncing" ? "is-busy" : st.state === "error" || st.state === "offline" ? "is-error" : "";
      var last = st.lastSyncAt ? " · last sync " + new Date(st.lastSyncAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "";
      var meta = C.sync.meta(s.provider());
      return html`<div class="cl-stack">
        <div class="cl-row"><span class="cl-dot ${dot}"></span><span class="cl-grow cl-wrap"><strong>${meta ? meta.label : s.provider()}</strong> · ${st.message}${last}</span></div>
        <div class="cl-row">
          <button type="button" class="cl-btn cl-btn-primary" data-action="sync.now"${u.busy ? " disabled" : ""}>Sync now</button>
          <button type="button" class="cl-btn" data-action="sync.edit">Edit</button>
          <button type="button" class="cl-btn cl-btn-danger" data-action="sync.disconnect">Disconnect</button>
        </div>
        ${s.hasPrevious() ? html`<div class="cl-notice">The last sync replaced the data on this device. <button type="button" class="cl-btn cl-btn-sm" data-action="sync.restorePrev">Restore previous data</button></div>` : ""}
      </div>`;
    }
    var d = u.draft || (u.draft = draftFromEngine(app)), meta2 = C.sync.meta(d.provider) || { fields: [] };
    return html`<form class="cl-stack" data-action="sync.save" novalidate>
      <div class="cl-field"><label for="sync-provider">Where should data be kept?</label>
        <select id="sync-provider" data-action="sync.provider">${C.sync.providers().map(function (p) { return html`<option value="${p}"${p === d.provider ? " selected" : ""}>${C.sync.meta(p).label}</option>`; })}</select></div>
      ${meta2.help ? html`<p class="cl-muted cl-wrap">${meta2.help}</p>` : ""}
      ${(meta2.fields || []).map(function (f) {
        return C.forms.field({ label: f.label, name: "sync-" + f.name, id: "sync-f-" + f.name, type: f.type || "text", value: d.config[f.name], placeholder: f.placeholder, hint: f.hint,
          required: f.required, action: "sync.field", on: "input", autocomplete: "off", attrs: { "data-field": f.name, autocapitalize: "off", spellcheck: "false" } });
      })}
      ${C.forms.field({ label: "Sync automatically after changes", name: "sync-auto", id: "sync-f-auto", type: "checkbox", value: d.auto, action: "sync.auto" })}
      ${u.test ? html`<div class="cl-notice ${u.test.ok ? "is-ok" : "is-danger"}" role="status">${u.test.ok ? u.test.message : u.test.error}</div>` : ""}
      <div class="cl-row">
        <button type="submit" class="cl-btn cl-btn-primary"${u.busy ? " disabled" : ""}>${s.configured() ? "Save" : "Connect and sync"}</button>
        <button type="button" class="cl-btn" data-action="sync.test"${u.busy ? " disabled" : ""}>Test connection</button>
        ${s.configured() ? html`<button type="button" class="cl-btn cl-btn-ghost" data-action="sync.cancel">Cancel</button>` : ""}
      </div>
    </form>`;
  }

  function render(app) {
    var t = app.theme.get(), pal = app.theme.palettes();
    var extra = typeof app.def.settings === "function" ? app.def.settings({ app: app, state: app.state, html: html }) : null;
    var persistStatus = app.persistence.status();
    return html`<div class="cl-stack cl-stack-lg">
      ${persistStatus.ok ? "" : html`<div class="cl-notice is-danger" role="alert">${persistStatus.message}. Export a backup so you do not lose your data.</div>`}
      ${extra ? html`<section><h3 class="cl-section-title">${app.title}</h3>${extra}</section>` : ""}
      <section><h3 class="cl-section-title">Appearance</h3>
        <div class="cl-seg" role="group" aria-label="Colour mode">${["auto", "light", "dark"].map(function (m) {
          return html`<button type="button" data-action="theme.mode" data-mode="${m}" aria-pressed="${String(t.mode === m)}">${m === "auto" ? "Auto" : m === "light" ? "Light" : "Dark"}</button>`;
        })}</div>
        ${pal.length > 1 ? html`<div class="cl-row cl-mt" role="group" aria-label="Colour palette">${pal.map(function (p) {
          return html`<button type="button" class="cl-swatch" data-action="theme.palette" data-palette="${p}" aria-label="${p}" title="${p}" aria-pressed="${String(t.palette === p)}" style="background:${app.theme.swatch(p)}"></button>`;
        })}</div>` : ""}
      </section>
      <section><h3 class="cl-section-title">Backup</h3>
        <p class="cl-muted">Your data lives on this device. A backup file lets you move or restore it.</p>
        <div class="cl-row cl-mt">
          <button type="button" class="cl-btn" data-action="backup.download">Download backup</button>
          <button type="button" class="cl-btn" data-action="backup.copy">Copy to clipboard</button>
          <button type="button" class="cl-btn" data-action="backup.pick">Restore from file</button>
          <input type="file" class="cl-sr-only" accept="application/json,.json" data-action="backup.file" tabindex="-1" aria-label="Backup file">
        </div>
      </section>
      ${app.def.sync === false ? "" : html`<section><h3 class="cl-section-title">Sync</h3>${syncSection(app)}</section>`}
      <section><h3 class="cl-section-title">About</h3>
        <p class="cl-muted cl-wrap">${app.title} · Clementine ${C.version} <span title="Build id: a checksum of the Clementine code inside this file. It changes when the framework changes, not when your app does.">(build ${C.build})</span><br>Works offline. Data is kept in this app's local storage.</p>
      </section>
    </div>`;
  }

  function refresh(app) {
    var u = ui(app);
    if (u.dialog && u.dialog.body && document.body.contains(u.dialog.body)) C.patch(u.dialog.body, render(app));
  }

  function open(app) {
    var u = ui(app);
    if (u.dialog) return u.dialog;
    u.editing = false; u.draft = null; u.test = null;
    var d = C.dialog({ title: "Settings", body: render(app), size: "lg", parent: app.root, buttons: [{ label: "Done", value: true, variant: "primary" }] });
    u.dialog = d;
    d.then(function () { if (u.dialog === d) u.dialog = null; });
    return d;
  }

  function busy(app, on) { ui(app).busy = on; refresh(app); }

  function actions(app) {
    var u = function () { return ui(app); };
    return {
      "settings.open": function () { open(app); },
      "modal.open": function (ctx) { app.modal.open(ctx.data.modal); },
      "modal.close": function (ctx) {
        var m = ctx.data.modal ? app.root.querySelector("#" + ctx.data.modal) : ctx.el.closest(".cl-backdrop");
        if (m) C.modal.close(m);
      },
      "theme.toggle": function () { app.theme.toggle(); },
      "theme.mode": function (ctx) { app.theme.set({ mode: ctx.data.mode }); },
      "theme.palette": function (ctx) { app.theme.set({ palette: ctx.data.palette }); },

      "backup.download": function () { var r = C.backup.download(app); C.toast(r.via === "hub" ? "Choose where to save the backup" : "Backup downloaded"); },
      "backup.copy": function () { return C.backup.copy(app).then(function (ok) { C.toast(ok ? "Backup copied to the clipboard" : "Could not copy. Use Download instead.", ok ? {} : { tone: "danger" }); }); },
      "backup.pick": function (ctx) { var f = ctx.el.parentNode.querySelector('input[type="file"]'); if (f) f.click(); },
      "backup.file": function (ctx) {
        var input = ctx.el, file = input.files && input.files[0];
        if (!file) return;
        return file.text().then(function (text) {
          try { C.backup.parse(text, app); } catch (err) { return C.alert(err.message, { title: "Cannot restore" }); }
          return C.dialog({ title: "Restore backup", parent: app.root,
            body: html`<p>How should the backup <strong class="cl-wrap">${file.name}</strong> be applied?</p><p class="cl-muted"><strong>Merge</strong> keeps what is here and adds or updates items from the file. <strong>Replace</strong> discards the current data.</p>`,
            buttons: [{ label: "Cancel", value: undefined }, { label: "Merge", value: "merge", variant: "primary" }, { label: "Replace", value: "replace", variant: "danger" }] })
            .then(function (mode) {
              if (!mode) return;
              C.backup.restore(app, text, mode);
              C.toast(mode === "merge" ? "Backup merged" : "Backup restored");
            });
        }).then(function () { input.value = ""; }, function (err) { input.value = ""; throw err; });
      },

      "sync.provider": function (ctx) { var d = u().draft = u().draft || draftFromEngine(app); d.provider = ctx.value; d.config = d.provider === app.sync.provider() ? app.sync.config() : {}; u().test = null; refresh(app); },
      "sync.field": function (ctx) { var d = u().draft = u().draft || draftFromEngine(app); d.config[ctx.el.getAttribute("data-field")] = ctx.value; },
      "sync.auto": function (ctx) { var d = u().draft = u().draft || draftFromEngine(app); d.auto = !!ctx.value; },
      "sync.edit": function () { u().editing = true; u().draft = draftFromEngine(app); u().test = null; refresh(app); },
      "sync.cancel": function () { u().editing = false; u().draft = null; u().test = null; refresh(app); },
      "sync.test": function () {
        var d = u().draft || draftFromEngine(app);
        busy(app, true);
        return app.sync.test({ provider: d.provider, config: d.config }).then(function (r) { u().test = r; busy(app, false); });
      },
      "sync.save": function () {
        var d = u().draft || draftFromEngine(app), problem = app.sync.validate({ provider: d.provider, config: d.config });
        if (problem) { u().test = { ok: false, error: problem }; refresh(app); return; }
        app.sync.configure({ provider: d.provider, config: d.config, auto: d.auto });
        u().editing = false; u().draft = null; u().test = null;
        busy(app, true);
        return app.sync.syncNow().then(function (r) {
          busy(app, false);
          C.toast(r.ok ? "Sync is on" : "Sync saved, but: " + r.error, r.ok ? {} : { tone: "danger", ms: 6000 });
        });
      },
      "sync.now": function () {
        busy(app, true);
        return app.sync.syncNow().then(function (r) { busy(app, false); C.toast(r.ok ? "Synced" : r.error, r.ok ? {} : { tone: "danger", ms: 6000 }); });
      },
      "sync.disconnect": function () {
        return C.confirm("Stop syncing this app? Data stays on this device and in the cloud.", { okLabel: "Disconnect" }).then(function (ok) {
          if (!ok) return;
          app.sync.disconnect(); u().draft = null; u().editing = false; u().test = null; refresh(app);
          C.toast("Sync disconnected");
        });
      },
      "sync.restorePrev": function () {
        return C.confirm("Replace the data on this device with what it was before the last sync?", { okLabel: "Restore" }).then(function (ok) {
          if (ok && app.sync.restorePrevious()) { refresh(app); C.toast("Previous data restored"); }
        });
      }
    };
  }

  C.settings = { open: open, refresh: refresh, render: render, actions: actions };
})(window);

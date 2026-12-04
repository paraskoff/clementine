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
    var s = app.sync, st = s.status(), u = ui(app), t = app.t;
    var showForm = !s.configured() || u.editing;
    if (!showForm) {
      var dot = st.state === "synced" ? "is-ok" : st.state === "syncing" ? "is-busy" : st.state === "error" || st.state === "offline" ? "is-error" : "";
      var last = st.lastSyncAt ? " · " + t("cl.sync.lastSync", { when: new Date(st.lastSyncAt).toLocaleString(app.i18n.intlLocale(), { dateStyle: "medium", timeStyle: "short" }) }) : "";
      var meta = C.sync.meta(s.provider());
      return html`<div class="cl-stack">
        <div class="cl-row"><span class="cl-dot ${dot}"></span><span class="cl-grow cl-wrap"><strong>${meta ? meta.label : s.provider()}</strong> · ${st.message}${last}</span></div>
        <div class="cl-row">
          <button type="button" class="cl-btn cl-btn-primary" data-action="sync.now"${u.busy ? " disabled" : ""}>${t("cl.sync.now")}</button>
          <button type="button" class="cl-btn" data-action="sync.edit">${t("cl.edit")}</button>
          <button type="button" class="cl-btn cl-btn-danger" data-action="sync.disconnect">${t("cl.disconnect")}</button>
        </div>
        ${s.hasPrevious() ? html`<div class="cl-notice">${t("cl.sync.replacedNotice")} <button type="button" class="cl-btn cl-btn-sm" data-action="sync.restorePrev">${t("cl.sync.restorePrev")}</button></div>` : ""}
      </div>`;
    }
    var d = u.draft || (u.draft = draftFromEngine(app)), meta2 = C.sync.meta(d.provider) || { fields: [] };
    return html`<form class="cl-stack" data-action="sync.save" novalidate>
      <div class="cl-field"><label for="sync-provider">${t("cl.sync.where")}</label>
        <select id="sync-provider" data-action="sync.provider">${C.sync.providers().map(function (p) { return html`<option value="${p}"${p === d.provider ? " selected" : ""}>${C.sync.meta(p).label}</option>`; })}</select></div>
      ${meta2.help ? html`<p class="cl-muted cl-wrap">${meta2.help}</p>` : ""}
      ${(meta2.fields || []).map(function (f) {
        return C.forms.field({ label: f.label, name: "sync-" + f.name, id: "sync-f-" + f.name, type: f.type || "text", value: d.config[f.name], placeholder: f.placeholder, hint: f.hint,
          required: f.required, action: "sync.field", on: "input", autocomplete: "off", attrs: { "data-field": f.name, autocapitalize: "off", spellcheck: "false" } });
      })}
      ${C.forms.field({ label: t("cl.sync.auto"), name: "sync-auto", id: "sync-f-auto", type: "checkbox", value: d.auto, action: "sync.auto" })}
      ${u.test ? html`<div class="cl-notice ${u.test.ok ? "is-ok" : "is-danger"}" role="status">${u.test.ok ? u.test.message : u.test.error}</div>` : ""}
      <div class="cl-row">
        <button type="submit" class="cl-btn cl-btn-primary"${u.busy ? " disabled" : ""}>${s.configured() ? t("cl.save") : t("cl.sync.connect")}</button>
        <button type="button" class="cl-btn" data-action="sync.test"${u.busy ? " disabled" : ""}>${t("cl.sync.test")}</button>
        ${s.configured() ? html`<button type="button" class="cl-btn cl-btn-ghost" data-action="sync.cancel">${t("cl.cancel")}</button>` : ""}
      </div>
    </form>`;
  }

  function render(app) {
    var th = app.theme.get(), pal = app.theme.palettes(), t = app.t, langs = app.i18n.available();
    var extra = typeof app.def.settings === "function" ? app.def.settings({ app: app, state: app.state, html: html, t: app.t, i18n: app.i18n, locale: app.i18n.locale() }) : null;
    var persistStatus = app.persistence.status();
    return html`<div class="cl-stack cl-stack-lg">
      ${persistStatus.ok ? "" : html`<div class="cl-notice is-danger" role="alert">${t("cl.settings.storage", { message: persistStatus.message })}</div>`}
      ${extra ? html`<section><h3 class="cl-section-title">${app.title}</h3>${extra}</section>` : ""}
      ${langs.length > 1 ? html`<section><h3 class="cl-section-title">${t("cl.language")}</h3>
        <div class="cl-field"><label for="lang-select">${t("cl.language.label")}</label>
          <select id="lang-select" data-action="lang.set"><option value="system"${app.i18n.choice() === "system" ? " selected" : ""}>${t("cl.language.system")}</option>${langs.map(function (l) { return html`<option value="${l.id}"${app.i18n.choice() === l.id ? " selected" : ""}>${l.label}</option>`; })}</select></div>
      </section>` : ""}
      <section><h3 class="cl-section-title">${t("cl.appearance")}</h3>
        <div class="cl-seg" role="group" aria-label="${t("cl.mode.label")}">${["auto", "light", "dark"].map(function (m) {
          return html`<button type="button" data-action="theme.mode" data-mode="${m}" aria-pressed="${String(th.mode === m)}">${t("cl.mode." + m)}</button>`;
        })}</div>
        ${pal.length > 1 ? html`<div class="cl-row cl-mt" role="group" aria-label="${t("cl.palette.label")}">${pal.map(function (p) {
          return html`<button type="button" class="cl-swatch" data-action="theme.palette" data-palette="${p}" aria-label="${p}" title="${p}" aria-pressed="${String(th.palette === p)}" style="background:${app.theme.swatch(p)}"></button>`;
        })}</div>` : ""}
      </section>
      <section><h3 class="cl-section-title">${t("cl.backup")}</h3>
        <p class="cl-muted">${t("cl.backup.info")}</p>
        <div class="cl-row cl-mt">
          <button type="button" class="cl-btn" data-action="backup.download">${t("cl.backup.download")}</button>
          <button type="button" class="cl-btn" data-action="backup.copy">${t("cl.backup.copy")}</button>
          <button type="button" class="cl-btn" data-action="backup.pick">${t("cl.backup.pick")}</button>
          <input type="file" class="cl-sr-only" accept="application/json,.json" data-action="backup.file" tabindex="-1" aria-label="${t("cl.backup.fileLabel")}">
        </div>
      </section>
      ${app.def.sync === false ? "" : html`<section><h3 class="cl-section-title">${t("cl.sync")}</h3>${syncSection(app)}</section>`}
      <section><h3 class="cl-section-title">${t("cl.about")}</h3>
        <p class="cl-muted cl-wrap">${app.title} · Clementine ${C.version} <span title="${t("cl.about.build")}">(build ${C.build})</span><br>${t("cl.about.offline")}</p>
      </section>
    </div>`;
  }

  function refresh(app) {
    var u = ui(app);
    if (u.dialog && u.dialog.body && document.body.contains(u.dialog.body)) {
      C.patch(u.dialog.body, render(app));
      var head = u.dialog.el.querySelector(".cl-modal-head h2"), done = u.dialog.el.querySelector(".cl-modal-foot button");
      if (head) head.textContent = app.t("cl.settings");
      if (done) done.textContent = app.t("cl.done");
    }
  }

  function open(app) {
    var u = ui(app);
    if (u.dialog) return u.dialog;
    u.editing = false; u.draft = null; u.test = null;
    var d = C.dialog({ title: app.t("cl.settings"), body: render(app), size: "lg", parent: app.root, buttons: [{ label: app.t("cl.done"), value: true, variant: "primary" }] });
    u.dialog = d;
    d.then(function () { if (u.dialog === d) u.dialog = null; });
    return d;
  }

  function busy(app, on) { ui(app).busy = on; refresh(app); }

  function actions(app) {
    var u = function () { return ui(app); }, t = app.t;
    return {
      "settings.open": function () { open(app); },
      "modal.open": function (ctx) { app.modal.open(ctx.data.modal); },
      "modal.close": function (ctx) {
        var m = ctx.data.modal ? app.root.querySelector("#" + ctx.data.modal) : ctx.el.closest(".cl-backdrop");
        if (m) C.modal.close(m);
      },
      "lang.set": function (ctx) { app.i18n.setLocale(ctx.value); },
      "theme.toggle": function () { app.theme.toggle(); },
      "theme.mode": function (ctx) { app.theme.set({ mode: ctx.data.mode }); },
      "theme.palette": function (ctx) { app.theme.set({ palette: ctx.data.palette }); },

      "backup.download": function () { var r = C.backup.download(app); C.toast(r.via === "hub" ? t("cl.backup.chooseWhere") : t("cl.backup.downloaded")); },
      "backup.copy": function () { return C.backup.copy(app).then(function (ok) { C.toast(ok ? t("cl.backup.copied") : t("cl.backup.copyFailed"), ok ? {} : { tone: "danger" }); }); },
      "backup.pick": function (ctx) { var f = ctx.el.parentNode.querySelector('input[type="file"]'); if (f) f.click(); },
      "backup.file": function (ctx) {
        var input = ctx.el, file = input.files && input.files[0];
        if (!file) return;
        return file.text().then(function (text) {
          try { C.backup.parse(text, app); } catch (err) { return C.alert(err.message, { title: t("cl.backup.cannotRestore") }); }
          var parts = t("cl.backup.apply", { name: "\u0000" }).split("\u0000");   // keeps the file name in <strong>
          return C.dialog({ title: t("cl.backup.restoreTitle"), parent: app.root,
            body: html`<p>${parts[0]}<strong class="cl-wrap">${file.name}</strong>${parts[1] || ""}</p><p class="cl-muted">${t("cl.backup.applyHelp")}</p>`,
            buttons: [{ label: t("cl.cancel"), value: undefined }, { label: t("cl.merge"), value: "merge", variant: "primary" }, { label: t("cl.replace"), value: "replace", variant: "danger" }] })
            .then(function (mode) {
              if (!mode) return;
              C.backup.restore(app, text, mode);
              C.toast(mode === "merge" ? t("cl.backup.merged") : t("cl.backup.restored"));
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
          C.toast(r.ok ? t("cl.sync.on") : t("cl.sync.savedBut", { error: r.error }), r.ok ? {} : { tone: "danger", ms: 6000 });
        });
      },
      "sync.now": function () {
        busy(app, true);
        return app.sync.syncNow().then(function (r) { busy(app, false); C.toast(r.ok ? t("cl.sync.synced") : r.error, r.ok ? {} : { tone: "danger", ms: 6000 }); });
      },
      "sync.disconnect": function () {
        return C.confirm(t("cl.sync.disconnectConfirm"), { okLabel: t("cl.disconnect") }).then(function (ok) {
          if (!ok) return;
          app.sync.disconnect(); u().draft = null; u().editing = false; u().test = null; refresh(app);
          C.toast(t("cl.sync.disconnected"));
        });
      },
      "sync.restorePrev": function () {
        return C.confirm(t("cl.sync.restoreConfirm"), { okLabel: t("cl.restore") }).then(function (ok) {
          if (ok && app.sync.restorePrevious()) { refresh(app); C.toast(t("cl.sync.restored")); }
        });
      }
    };
  }

  C.settings = { open: open, refresh: refresh, render: render, actions: actions };
})(window);

/* Clementine UI: the app shell: a header (logo, title, version, sync dot, theme toggle, settings)
   and an optional footer. Configure with createApp({ shell: { title, logo, version, actions, footer } })
   or turn it off with shell: false. title may be a function, ({ t }) => t("app.title"), to follow the language. */
(function (global) {
  "use strict";
  var C = global.Clementine, html = C.html;

  function header(app) {
    var o = app.shellOptions, st = app.sync.status(), t = app.t;
    var dot = st.state === "synced" ? "is-ok" : st.state === "syncing" ? "is-busy" : st.state === "error" || st.state === "offline" ? "is-error" : "";
    var custom = typeof o.actions === "function" ? o.actions({ app: app, state: app.state, html: html }) : "";
    return html`<div class="cl-brand">
        <div class="cl-logo" aria-hidden="true">${o.logo || app.title.charAt(0).toUpperCase()}</div>
        <div class="cl-row" style="gap:8px"><h1 class="cl-title">${typeof o.title === "function" ? o.title({ app: app, t: t }) : o.title || app.title}</h1>${o.version ? html`<span class="cl-ver">${o.version}</span>` : ""}</div>
      </div>
      <div class="cl-actions">
        ${custom}
        ${app.sync.configured() ? html`<button type="button" class="cl-btn cl-btn-ghost cl-btn-icon" data-action="settings.open" aria-label="${t("cl.shell.syncStatus", { message: st.message })}" title="${st.message}"><span class="cl-dot ${dot}"></span></button>` : ""}
        <button type="button" class="cl-btn cl-btn-icon" data-action="theme.toggle" aria-label="${t("cl.shell.theme")}" title="${t("cl.shell.themeTitle")}">${C.icon("theme")}</button>
        <button type="button" class="cl-btn cl-btn-icon" data-action="settings.open" aria-label="${t("cl.settings")}" title="${t("cl.settings")}">${C.icon("settings")}</button>
      </div>`;
  }

  C.shell = {
    mount: function (app) {
      var o = app.shellOptions;
      if (!o) return;
      var head = document.createElement("header");
      head.className = "cl-topbar"; head.setAttribute("data-shell", "");
      app.root.insertBefore(head, app.root.firstChild);
      app._shellHead = head;
      if (o.footer !== false) {
        var foot = document.createElement("footer");
        foot.className = "cl-footer"; foot.setAttribute("data-shell-footer", "");
        app.root.appendChild(foot);
        app._shellFoot = foot;
      }
      C.shell.refresh(app);
    },
    refresh: function (app) {
      if (app._shellHead) C.patch(app._shellHead, header(app));
      if (app._shellFoot) {
        var o = app.shellOptions;
        C.patch(app._shellFoot, typeof o.footer === "string" ? C.html`${o.footer}` : C.html`${app.title} · Clementine ${C.version}`);
      }
    },
    unmount: function (app) {
      [app._shellHead, app._shellFoot].forEach(function (n) { if (n && n.parentNode) n.parentNode.removeChild(n); });
      app._shellHead = app._shellFoot = null;
    }
  };
})(window);

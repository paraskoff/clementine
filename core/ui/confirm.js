/* Clementine UI: confirm() and alert() as Promise-based dialogs (native confirm()/alert() are
   unreliable inside embedded WebViews).
     if (await Clementine.confirm("Delete this?", { danger: true })) ... */
(function (global) {
  "use strict";
  var C = global.Clementine;

  C.confirm = function confirm(message, opts) {
    opts = opts || {};
    return C.dialog({
      title: opts.title || C.t(opts.danger ? "cl.confirm.danger" : "cl.confirm.title"),
      body: C.html`<p class="cl-wrap">${message}</p>`,
      buttons: [
        { label: opts.cancelLabel || C.t("cl.cancel"), value: false, autofocus: !!opts.danger },
        { label: opts.okLabel || C.t(opts.danger ? "cl.delete" : "cl.ok"), value: true, variant: opts.danger ? "danger" : "primary", autofocus: !opts.danger }
      ]
    }).then(function (v) { return v === true; });
  };

  C.alert = function alert(message, opts) {
    opts = opts || {};
    return C.dialog({
      title: opts.title || C.t("cl.alert.title"),
      body: C.html`<p class="cl-wrap">${message}</p>`,
      buttons: [{ label: opts.okLabel || C.t("cl.ok"), value: true, variant: "primary", autofocus: true }]
    }).then(function () { return undefined; });
  };
})(window);

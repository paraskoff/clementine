/* Clementine UI: confirm() and alert() as Promise-based dialogs (native confirm()/alert() are
   unreliable inside embedded WebViews).
     if (await Clementine.confirm("Delete this?", { danger: true })) ... */
(function (global) {
  "use strict";
  var C = global.Clementine;

  C.confirm = function confirm(message, opts) {
    opts = opts || {};
    return C.dialog({
      title: opts.title || (opts.danger ? "Are you sure?" : "Please confirm"),
      body: C.html`<p class="cl-wrap">${message}</p>`,
      buttons: [
        { label: opts.cancelLabel || "Cancel", value: false, autofocus: !!opts.danger },
        { label: opts.okLabel || (opts.danger ? "Delete" : "OK"), value: true, variant: opts.danger ? "danger" : "primary", autofocus: !opts.danger }
      ]
    }).then(function (v) { return v === true; });
  };

  C.alert = function alert(message, opts) {
    opts = opts || {};
    return C.dialog({
      title: opts.title || "Notice",
      body: C.html`<p class="cl-wrap">${message}</p>`,
      buttons: [{ label: opts.okLabel || "OK", value: true, variant: "primary", autofocus: true }]
    }).then(function () { return undefined; });
  };
})(window);

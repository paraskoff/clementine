/* Clementine UI: toast(message, { tone: "danger", ms }) - short, non-blocking messages. */
(function (global) {
  "use strict";
  var C = global.Clementine;

  function container() {
    var box = document.querySelector(".cl-toasts");
    if (!box) {
      box = document.createElement("div");
      box.className = "cl-toasts";
      box.setAttribute("role", "status");
      box.setAttribute("aria-live", "polite");
      document.body.appendChild(box);
    }
    return box;
  }

  C.toast = function toast(message, opts) {
    opts = opts || {};
    message = String(message == null ? "" : message);
    var box = container(), el = document.createElement("div");
    el.className = "cl-toast" + (opts.tone === "danger" ? " is-danger" : "");
    el.textContent = message;
    box.appendChild(el);
    while (box.children.length > 4) box.removeChild(box.firstChild);
    var ms = opts.ms || Math.max(2400, Math.min(7000, message.length * 60));
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, ms);
    return el;
  };
  C.toast.clear = function () { var box = document.querySelector(".cl-toasts"); if (box && box.parentNode) box.parentNode.removeChild(box); };
})(window);

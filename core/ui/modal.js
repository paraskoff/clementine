/* Clementine UI: modals and dialogs. No <dialog>/showModal (flaky in some WebViews): a fixed backdrop
   that scrolls by itself, a flex column modal, focus handling, Escape, backdrop tap, scroll lock.

   Static modal (markup lives in body.html):
     <div class="cl-backdrop" id="task-modal"><section class="cl-modal">...</section></div>
     app.modal.open("task-modal")  /  data-action="modal.open" data-modal="task-modal"
   Dynamic dialog (promise based):
     const choice = await Clementine.dialog({ title, body, buttons: [{ label, value, variant }] }) */
(function (global) {
  "use strict";
  var C = global.Clementine;
  var stack = [], installed = false;
  var FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function el(ref) { return typeof ref === "string" ? document.getElementById(ref) : ref; }
  function lock() { document.documentElement.classList.toggle("cl-lock", stack.length > 0); }
  function visible(n) { return !n.hidden && (n.offsetWidth || n.offsetHeight || n.getClientRects().length); }

  function install() {
    if (installed) return;
    installed = true;
    document.addEventListener("keydown", function (e) {
      var top = stack[stack.length - 1];
      if (!top) return;
      if (e.key === "Escape" && !top.el.hasAttribute("data-static")) { e.preventDefault(); C.modal.close(top.el); return; }
      if (e.key === "Tab") {
        var items = Array.prototype.filter.call(top.el.querySelectorAll(FOCUSABLE), visible);
        if (!items.length) { e.preventDefault(); return; }
        var first = items[0], last = items[items.length - 1], active = document.activeElement;
        if (e.shiftKey && (active === first || !top.el.contains(active))) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && (active === last || !top.el.contains(active))) { e.preventDefault(); first.focus(); }
      }
    });
    document.addEventListener("click", function (e) {
      var top = stack[stack.length - 1];
      if (top && e.target === top.el && !top.el.hasAttribute("data-static")) C.modal.close(top.el);
    });
    // The on-screen keyboard animates in and the page is resized a moment later. Once it has settled, make sure the
    // field being typed in is visible (the backdrop scrolls, so this works for tall dialogs too).
    document.addEventListener("focusin", function (e) {
      var top = stack[stack.length - 1], t = e.target;
      if (!top || !t || !top.el.contains(t) || !/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      setTimeout(function () {
        if (document.activeElement === t && t.scrollIntoView) { try { t.scrollIntoView({ block: "center" }); } catch (err) { t.scrollIntoView(); } }
      }, 250);
    });
  }

  C.modal = {
    open: function (ref) {
      var node = el(ref);
      if (!node) throw new Error("modal.open: no element " + (typeof ref === "string" ? "#" + ref : ""));
      if (stack.some(function (s) { return s.el === node; })) return node;
      install();
      stack.push({ el: node, prev: document.activeElement });
      node.classList.add("open");
      node.setAttribute("aria-hidden", "false");
      lock();
      setTimeout(function () {
        if (!node.classList.contains("open") || node.contains(document.activeElement)) return;
        var target = node.querySelector("[autofocus]") ||
          Array.prototype.filter.call(node.querySelectorAll('input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled])'), visible)[0] ||
          Array.prototype.filter.call(node.querySelectorAll(FOCUSABLE), visible)[0] || node.querySelector(".cl-modal");
        if (target) { if (!target.hasAttribute("tabindex") && target.tagName === "SECTION") target.setAttribute("tabindex", "-1"); try { target.focus({ preventScroll: true }); } catch (err) { target.focus(); } }
      }, 0);
      node.dispatchEvent(new CustomEvent("cl:modal-open", { bubbles: true }));
      return node;
    },
    close: function (ref) {
      var node = el(ref), i, rec = null;
      for (i = stack.length - 1; i >= 0; i--) if (stack[i].el === node) { rec = stack.splice(i, 1)[0]; break; }
      if (!rec) return;
      node.classList.remove("open");
      node.setAttribute("aria-hidden", "true");
      lock();
      if (!node.hasAttribute("data-keep-form")) Array.prototype.forEach.call(node.querySelectorAll("form"), function (f) { f.reset(); });
      if (rec.prev && document.body.contains(rec.prev) && typeof rec.prev.focus === "function") { try { rec.prev.focus({ preventScroll: true }); } catch (err) { /* ignore */ } }
      node.dispatchEvent(new CustomEvent("cl:modal-close", { bubbles: true }));
      if (node.hasAttribute("data-dispose") && node.parentNode) node.parentNode.removeChild(node);
    },
    closeAll: function () { stack.slice().reverse().forEach(function (s) { C.modal.close(s.el); }); },
    isOpen: function (ref) { var node = el(ref); return stack.some(function (s) { return s.el === node; }); },
    count: function () { return stack.length; }
  };

  var seq = 0;
  // Promise-based dialog. Resolves with the clicked button's value, or undefined when dismissed.
  C.dialog = function dialog(opts) {
    var html = C.html, id = "cl-dialog-" + (++seq), resolve, done = false;
    var buttons = opts.buttons || [{ label: C.t("cl.ok"), value: true, variant: "primary" }];
    var node = document.createElement("div");
    node.className = "cl-backdrop";
    node.setAttribute("data-dispose", "");
    if (opts.dismissible === false) node.setAttribute("data-static", "");
    node.setAttribute("aria-hidden", "true");
    node.innerHTML = String(html`<section class="cl-modal${opts.size === "lg" ? " cl-modal-lg" : ""}" role="dialog" aria-modal="true" aria-labelledby="${id}-t">
      <header class="cl-modal-head"><h2 id="${id}-t">${opts.title || ""}</h2>${opts.dismissible === false ? "" : html`<button type="button" class="cl-btn cl-btn-ghost cl-btn-icon cl-btn-sm" data-dialog-index="-1" aria-label="${C.t("cl.close")}">×</button>`}</header>
      <div class="cl-modal-body"></div>
      ${buttons.length ? html`<footer class="cl-modal-foot">${buttons.map(function (b, i) {
        return html`<button type="button" class="cl-btn${b.variant ? " cl-btn-" + b.variant : ""}" data-dialog-index="${i}"${b.autofocus ? " autofocus" : ""}>${b.label}</button>`;
      })}</footer>` : ""}
    </section>`);
    var body = node.querySelector(".cl-modal-body");
    if (opts.body && opts.body.nodeType) body.appendChild(opts.body); else body.innerHTML = String(opts.body == null ? "" : opts.body);
    var parent = opts.parent || C.activeRoot || document.body;
    parent.appendChild(node);

    var promise = new Promise(function (r) { resolve = r; });
    function finish(value) { if (done) return; done = true; resolve(value); }
    node.addEventListener("click", function (e) {
      var b = e.target instanceof Element ? e.target.closest("[data-dialog-index]") : null;
      if (!b || !node.contains(b)) return;
      var i = +b.getAttribute("data-dialog-index");
      finish(i >= 0 ? buttons[i].value : undefined);
      C.modal.close(node);
    });
    node.addEventListener("cl:modal-close", function () { finish(undefined); });
    promise.el = node; promise.body = body;
    promise.close = function (value) { finish(value); C.modal.close(node); };
    C.modal.open(node);
    if (opts.onOpen) opts.onOpen(node);
    return promise;
  };
})(window);

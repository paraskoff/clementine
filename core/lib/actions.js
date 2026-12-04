/* Clementine core: declarative events.
     <button data-action="task.toggle" data-id="42">      handler: actions["task.toggle"](ctx)
   One delegated listener per event type is attached to the app root, so markup that is re-rendered
   keeps working and nothing needs inline onclick="" handlers.

   Which DOM event triggers an element (override with data-on="click|change|input|submit|keydown"):
     <form> -> submit   |  <select>, checkbox, radio, file, date/time/range/color inputs -> change
     text-like <input> and <textarea> -> input   |  everything else -> click
   Optional data-confirm="Question?" asks before running the handler.

   An unknown action name is a bug and fails loudly (console + toast + thrown error). */
(function (global) {
  "use strict";
  var C = global.Clementine;
  var EVENTS = ["click", "change", "input", "submit", "keydown"];
  var CHANGE_TYPES = /^(checkbox|radio|file|range|color|date|time|datetime-local|month|week|select-one|select-multiple)$/;

  // Plain object from a form: repeated names become arrays, checkboxes give true/false when single.
  C.formData = function formData(form) {
    var out = {}, fd = new FormData(form);
    fd.forEach(function (v, k) {
      if (Object.prototype.hasOwnProperty.call(out, k)) out[k] = [].concat(out[k], v);
      else out[k] = v;
    });
    Array.prototype.forEach.call(form.elements, function (el) {
      if (el.type === "checkbox" && el.name && !Object.prototype.hasOwnProperty.call(out, el.name)) out[el.name] = false;
      else if (el.type === "checkbox" && el.name && out[el.name] === "on") out[el.name] = true;
    });
    return out;
  };

  function defaultEvent(el) {
    var tag = el.tagName;
    if (tag === "FORM") return "submit";
    if (tag === "SELECT") return "change";
    if (tag === "TEXTAREA") return "input";
    if (tag === "INPUT") return CHANGE_TYPES.test(el.type) ? "change" : "input";
    return "click";
  }

  C.reportError = function (err) {
    if (global.console && console.error) console.error("[clementine]", err);
    if (C.toast) { try { C.toast(String(err && err.message || err), { tone: "danger", ms: 5000 }); } catch (e) { /* ignore */ } }
  };

  // makeCtx(el, event) builds the object handlers receive; registry maps name -> fn(ctx).
  C.actions = function (root, registry, makeCtx) {
    var listeners = [];

    function run(name, el, event) {
      var fn = registry[name];
      if (typeof fn !== "function") {
        var err = new Error('Unknown action "' + name + '" (data-action on <' + el.tagName.toLowerCase() + '>). Register it in createApp({ actions }).');
        C.reportError(err);
        throw err;
      }
      var ctx = makeCtx(el, event);
      var go = function () {
        var r;
        try { r = fn(ctx); } catch (e) { C.reportError(e); throw e; }
        if (r && typeof r.then === "function") r.then(null, function (e) { C.reportError(e); });
      };
      if (el.hasAttribute("data-confirm") && C.confirm) {
        C.confirm(el.getAttribute("data-confirm"), { danger: el.hasAttribute("data-danger") }).then(function (ok) { if (ok) go(); });
      } else go();
    }

    EVENTS.forEach(function (type) {
      var l = function (event) {
        var node = event.target instanceof Element ? event.target : null;
        while (node && node !== root.parentNode) {
          if (node.hasAttribute && node.hasAttribute("data-action")) {
            var on = node.getAttribute("data-on") || defaultEvent(node);
            if (on === type) {
              if (type === "submit" || (type === "click" && node.tagName === "A" && !node.hasAttribute("data-native"))) event.preventDefault();
              run(node.getAttribute("data-action"), node, event);
              return; // innermost matching element wins
            }
          }
          if (node === root) break;
          node = node.parentElement;
        }
      };
      root.addEventListener(type, l);
      listeners.push([type, l]);
    });

    return {
      destroy: function () { listeners.forEach(function (p) { root.removeEventListener(p[0], p[1]); }); listeners = []; },
      run: run
    };
  };
})(window);

/* Clementine core: patch(el, html) - write markup into an element, but only when it changed,
   and keep the user's place when it did:
     - focus + caret/selection of the focused control (matched by id, then data-key, then position)
     - scroll offsets of elements marked data-keep (or data-keep="name") inside el, and of el itself
   Rule of thumb: do not patch regions that contain a form the user is typing in; put such forms
   in a modal (outside the patched region) or bind their inputs to state. */
(function (global) {
  "use strict";
  var C = global.Clementine;
  var last = new WeakMap();

  function pathOf(node, root) {
    var p = [];
    while (node && node !== root) {
      var i = 0, s = node;
      while ((s = s.previousElementSibling)) i++;
      p.unshift(i);
      node = node.parentElement;
    }
    return p;
  }
  function byPath(root, p, tag) {
    var n = root;
    for (var i = 0; i < p.length; i++) { n = n && n.children[p[i]]; if (!n) return null; }
    return n && n.tagName === tag ? n : null;
  }
  function keepList(el) {
    var list = el.hasAttribute && el.hasAttribute("data-keep") ? [el] : [];
    return list.concat(Array.prototype.slice.call(el.querySelectorAll("[data-keep]")));
  }
  function keepKey(node, i) { var v = node.getAttribute("data-keep"); return v ? "k:" + v : "i:" + i; }

  function cssEscape(s) { return global.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/[^\w-]/g, "\\$&"); }

  C.patch = function patch(el, content) {
    var next = String(content == null ? "" : content);
    if (last.get(el) === next && (next === "" || el.firstChild)) return false;

    var active = document.activeElement, focus = null;
    if (active && active !== el && el.contains(active)) {
      focus = { id: active.id, key: active.getAttribute("data-key"), tag: active.tagName, path: pathOf(active, el) };
      try { focus.start = active.selectionStart; focus.end = active.selectionEnd; focus.dir = active.selectionDirection; } catch (e) { /* not a text control */ }
    }
    var scrolls = {};
    keepList(el).forEach(function (n, i) { scrolls[keepKey(n, i)] = [n.scrollTop, n.scrollLeft]; });

    el.innerHTML = next;
    last.set(el, next);

    keepList(el).forEach(function (n, i) {
      var s = scrolls[keepKey(n, i)];
      if (s) { n.scrollTop = s[0]; n.scrollLeft = s[1]; }
    });
    if (focus) {
      var t = null;
      if (focus.id) t = el.querySelector("#" + cssEscape(focus.id));
      if (!t && focus.key) t = el.querySelector('[data-key="' + String(focus.key).replace(/"/g, '\\"') + '"]');
      if (!t) t = byPath(el, focus.path, focus.tag);
      if (t && typeof t.focus === "function") {
        try { t.focus({ preventScroll: true }); } catch (e) { t.focus(); }
        if (focus.start != null) { try { t.setSelectionRange(focus.start, focus.end, focus.dir || "none"); } catch (e) { /* ignore */ } }
      }
    }
    return true;
  };
})(window);

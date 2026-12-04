/* Clementine core: html`...` tagged template with automatic escaping.
     html`<li>${task.name}</li>`            -> name is escaped
     html`<ul>${tasks.map(t => html`<li>${t.name}</li>`)}</ul>`   -> arrays join, nested html stays raw
     html.raw("<b>trusted</b>")             -> opt out of escaping (only for markup you control) */
(function (global) {
  "use strict";
  var C = global.Clementine;

  function SafeHTML(s) { this.s = s; }
  SafeHTML.prototype.toString = function () { return this.s; };
  SafeHTML.prototype.valueOf = function () { return this.s; };

  var ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  function escape(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return ESC[c]; }); }

  function toHTML(v) {
    if (v == null || v === false || v === true) return "";
    if (v instanceof SafeHTML) return v.s;
    if (Array.isArray(v)) return v.map(toHTML).join("");
    return escape(v);
  }

  function html(strings) {
    var out = strings[0];
    for (var i = 1; i < arguments.length; i++) out += toHTML(arguments[i]) + strings[i];
    return new SafeHTML(out);
  }
  html.raw = function (s) { return new SafeHTML(String(s == null ? "" : s)); };
  html.escape = escape;
  html.isSafe = function (v) { return v instanceof SafeHTML; };

  C.html = html;
  C.esc = escape;
})(window);

/* Clementine UI: a tiny inline-SVG icon set. Glyph characters (◐ ⚙ ✓) change shape between fonts and
   Android may render some as colour emoji; inline SVG looks the same everywhere and follows currentColor.
     html`<button>${Clementine.icon("plus")} Add</button>`            decorative icon (aria-hidden)
   Names: theme, settings, close, plus, check, circle, circle-half, circle-full. */
(function (global) {
  "use strict";
  var C = global.Clementine;

  var PATHS = {
    "theme": '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/>',
    "settings": '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>',
    "close": '<path d="M6 6l12 12M18 6L6 18"/>',
    "plus": '<path d="M12 5v14M5 12h14"/>',
    "check": '<path d="M5 12.5l4.5 4.5L19 7"/>',
    "circle": '<circle cx="12" cy="12" r="8"/>',
    "circle-half": '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>',
    "circle-full": '<circle cx="12" cy="12" r="8" fill="currentColor"/>'
  };

  C.icons = PATHS;
  C.icon = function (name, size) {
    var body = PATHS[name];
    if (!body) { C.warn('icon: unknown icon "' + name + '"'); return C.html.raw(""); }
    var s = size ? ' style="width:' + (+size) + 'px;height:' + (+size) + 'px"' : "";
    return C.html.raw('<svg class="cl-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"' + s + '>' + body + "</svg>");
  };
})(window);

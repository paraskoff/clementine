/* Icons: the app has no text on its buttons, so every control is drawn from this set (24px, stroke = currentColor,
   styled by the framework's .cl-icon). It must come before the components, because they call ic() while they draw.
   Every icon-only button also carries an aria-label and a title, so it still has a name. */

const ICONS = {
  monitor: '<path d="M3 12h4l2.5-7 5 14 2.5-7h4"/>',
  refs: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 11h8M8 15h8"/>',
  log: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  drop: '<path d="M12 3c3.5 4.5 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 2.5-6.500 6-11z"/><path d="M12 11v6M9 14h6"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.500l4 4"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  up: '<path d="M6 15l6-6 6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
  download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  all: '<circle cx="8" cy="8" r="2.5"/><circle cx="16" cy="8" r="2.5"/><circle cx="8" cy="16" r="2.5"/><circle cx="16" cy="16" r="2.5"/>',
  dot: '<circle cx="12" cy="12" r="6" fill="currentColor"/>'
};
const ic = (name) => Clementine.html.raw(`<svg class="cl-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name]}</svg>`);
// An icon-only button's label and tooltip, kept together so they never drift apart.
const lbl = (text) => {
  const t = String(text).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  return Clementine.html.raw(`aria-label="${t}" title="${t}"`);
};

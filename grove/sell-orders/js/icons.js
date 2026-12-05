/* Icons: one line of path data per icon, and svg() to draw one. It must come before the components,
   because they call svg() while they draw. */

const ICONS = {
  refresh: "M23 4v6h-6M1 20v-6h6M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15",
  plus: "M12 5v14M5 12h14",
  export: "M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12",
  import: "M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4",
  trash: "M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16",
  reached: "M21 12a9 9 0 11-18 0 9 9 0 0118 0zM9 12l2 2 4-4",
  flat: "M5 12h14",
  up: "M12 19V5M5 12l7-7 7 7",
  fastUp: "M7 11l5-5 5 5M7 17l5-5 5 5",
  down: "M12 5v14M5 12l7 7 7-7",
  fastDown: "M7 13l5 5 5-5M7 7l5 5 5-5"
};
const svg = (name, cls) => Clementine.html.raw(`<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`);

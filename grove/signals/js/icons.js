/* Icons: one line of path data per icon, and svg() to draw one. It must come before the components,
   because they call svg() while they draw. */

const ICONS = {
  refresh: "M23 4v6h-6M1 20v-6h6M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15",
  plus: "M12 5v14M5 12h14",
  trash: "M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16",
  help: "M21 12a9 9 0 11-18 0 9 9 0 0118 0zM9.1 9a3 3 0 015.8 1c0 2-3 2.5-3 4M12 17h.01",
  bull: "M12 19V5M5 12l7-7 7 7",
  bear: "M12 5v14M5 12l7 7 7-7",
  neutral: "M5 12h14"
};
const svg = (name, cls) => Clementine.html.raw(`<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`);

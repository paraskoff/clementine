/* Icons: one line of path data per icon, and svg() to draw one. It must come before the components,
   because they call svg() while they draw. */

const ICONS = {
  refresh: "M23 4v6h-6M1 20v-6h6M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15",
  plus: "M12 5v14M5 12h14",
  trash: "M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16",
  help: "M21 12a9 9 0 11-18 0 9 9 0 0118 0zM9.1 9a3 3 0 015.8 1c0 2-3 2.5-3 4M12 17h.01",
  bull: "M12 19V5M5 12l7-7 7 7",
  bear: "M12 5v14M5 12l7 7 7-7",
  neutral: "M5 12h14",
  pulse: "M3 12h4l3-8 4 16 3-8h4",
  briefcase: "M4 7h16v12H4zM9 7V5a1 1 0 011-1h4a1 1 0 011 1v2M4 13h16",
  log: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
  circle: "M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
  checked: "M21 12a9 9 0 11-18 0 9 9 0 0118 0zM8 12.5l3 3 5-6",
  book: "M4 19.5A2.5 2.5 0 016.5 17H20V3H6.5A2.5 2.5 0 004 5.5v14zM4 19.5A2.5 2.5 0 006.5 22H20v-5",
  star: "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3z",
  upload: "M12 20V9M7 13l5-5 5 5M5 4h14",
  layers: "M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5",
  download: "M12 4v11M7 11l5 5 5-5M5 20h14"
};
const svg = (name, cls) => Clementine.html.raw(`<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`);

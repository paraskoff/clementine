const AxisOrientation = Object.freeze({
    X: "x",
    Y: "y"
});

const AXIS_ORIENTATIONS = new Set(Object.values(AxisOrientation));

const AxisPosition = Object.freeze({
    LEFT: "left",
    BOTTOM: "bottom"
});

const AXIS_POSITIONS = new Set(Object.values(AxisPosition));

// TODO: These needs to be removed - this is now in scales
const AxisType = Object.freeze({
    LINEAR: "linear",
    BAND: "band"
});

const AXIS_TYPES = new Set(Object.values(AxisType));

const AXIS_GEOMETRY = {
    bottom: { 
        along: "x", 
        edge: p => p.y + p.height, 
        dir: +1, 
        across: p => p.height, 
        rotateTitle: false 
    },
    left: {
        along: "y", 
        edge: p => p.x,
        dir: -1, 
        across: p => p.width,  
        rotateTitle: true  
    },
    
    // right: { along: "y", edge: p => p.x + p.width,  dir: +1, across: p => p.width,  rotateTitle: true  },
    // top:   { along: "x", edge: p => p.y,            dir: -1, across: p => p.height, rotateTitle: false },
};

/**
 * @param {*} plot 
 * @param {*} g 
 * @param {*} along 
 * @param {*} away 
 * @returns 
 */
const at = (plot, g, along, away) => g.along === "x"
    ? { x: along,                        y: g.edge(plot) + g.dir * away }
    : { x: g.edge(plot) + g.dir * away,  y: along };


/**
 * @param {*} ctx 
 * @param {*} g 
 * @returns 
 */
function axisLine(ctx, g) {
    const plot = ctx.plot;
    const along = g.along === "x" ? plot.x : plot.y; 
    const len = g.along === "x" ? plot.width : plot.height;
    const startPt = at(plot, g, along, 0);
    const endPt = at(plot, g, along + len, 0);
    return svgEl("line", { class: "cl-chart-axis-line", x1: startPt.x, y1: startPt.y, x2: endPt.x, y2: endPt.y });
}

function axisTicks(ctx, scale, g, position) {
  return scale.ticks().flatMap(({ position: along, label }) => {
    const a = at(ctx.plot, g, along, 0);
    const b = at(ctx.plot, g, along, TICK_LEN);
    const t = at(ctx.plot, g, along, TICK_LEN + LABEL_GAP);
    return [
      svgEl("line", { class: "cl-chart-axis-tick", x1: a.x, y1: a.y, x2: b.x, y2: b.y }),
      svgEl("text", { class: `cl-chart-axis-label`, x: t.x, y: t.y }, text(label)),
    ];
  });
}

function axisTitle(ctx, spec, g, away) {
  const p = ctx.plot;
  const mid = g.along === "x" ? p.x + p.width / 2 : p.y + p.height / 2;
  const t = at(p, g, mid, away);
  return el("text", {
    class: "cl-chart-axis-title", x: t.x, y: t.y,
    transform: g.rotateTitle ? `rotate(-90 ${t.x} ${t.y})` : undefined,   // el() skips undefined attrs
  }, text(titleWithUnits(spec)));
}

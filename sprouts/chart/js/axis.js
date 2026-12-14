/**
 * Calculates and returns x, y in pixels based on plot, geometry and along, away details
 *
 * @param {Plot} plot 
 * @param {AxisGeometry} g 
 * @param {number} along - goes straight into the coordinate the scale controls
 * @param {number} away - is multiplied by g.dir and added to the g.edge, so the same positive number means "down" for a bottom axis and "left" for a left axis
 * @returns {{x: number, y: number}} position in pixels
 */
const at = (plot, g, along, away) => 
        g.along === AxisOrientation.X
            ? { x: along,                        y: g.edge(plot) + g.dir * away }
            : { x: g.edge(plot) + g.dir * away,  y: along };

/**
 * @param {Plot} plot 
 * @param {AxisGeometry} g 
 * @returns {SvgNode}
 */
function axisLine(plot, g) {
    const along = g.along === AxisOrientation.X 
                ? plot.x 
                : plot.y; 

    const len = g.along === AxisOrientation.X 
                ? plot.width 
                : plot.height;

    const start = at(plot, g, along, 0);
    const end = at(plot, g, along + len, 0);
    return svgEl("line", { class: "cl-chart-axis-line", x1: start.x, y1: start.y, x2: end.x, y2: end.y });
}

/**
 * @param {Plot} plot 
 * @param {Scale} scale
 * @param {AxisGeometry} g 
 * @param {number} [count] requested tick count (AxisSpec.tickCount)
 * @returns {Array<SvgNode>}
 */
function axisTicks(plot, scale, g, count) {
  return scale.ticks(count).flatMap(({ position: along, label }) => {
    const start = at(plot, g, along, 0);
    const end = at(plot, g, along, TICK_LEN);
    const txt = at(plot, g, along, TICK_LEN + LABEL_GAP);
    return [
      svgEl("line", { class: "cl-chart-axis-tick", x1: start.x, y1: start.y, x2: end.x, y2: end.y }),
      svgEl("text", { class: `cl-chart-axis-label`, x: txt.x, y: txt.y }, label),
    ];
  });
}

/**
 * @param {Plot} plot 
 * @param {AxisSpec} spec 
 * @param {AxisGeometry} g 
 * @param {number} away 
 * @returns {SvgNode}
 */
function axisTitle(plot, spec, g, away) {
  const mid = g.along === AxisOrientation.X 
                ? plot.x + plot.width / 2 
                : plot.y + plot.height / 2;
  const txt = at(plot, g, mid, away);
  return svgEl("text", {
    class: "cl-chart-axis-title", x: txt.x, y: txt.y,
    transform: g.rotateTitle ? `rotate(-90 ${txt.x} ${txt.y})` : undefined,   // el() skips undefined attrs
  }, spec.title);
}

/**
 * @param {Plot} plot 
 * @param {Scale} scale 
 * @param {AxisGeometry} g 
 * @param {number} [count] requested tick count (AxisSpec.tickCount)
 * @returns {SvgNode[]}
 */
function axisGrid(plot, scale, g, count) {
  const span = -g.across(plot);
  return scale.ticks(count).map(({ position: along }) => {
    const start = at(plot, g, along, 0);
    const end = at(plot, g, along, span);
    return svgEl("line", { class: `cl-chart-grid-line`, x1: start.x, y1: start.y, x2: end.x, y2: end.y });
  });
}

/**
 * @param {string} label 
 * @returns 
 */
function estimateTextWidth(label) {
    return String(label).length * CHAR_W;
} 

/**
 * @param {AxisSpec} spec 
 * @param {Scale} scale 
 * @param {AxisGeometry} g 
 * @returns 
 */
function axisExtent(spec, scale, g) {
  // hidden ticks take no room: the title (if any) then sits right next to the axis line
  let tickSpace = 0;
  if (spec.showTicks) {
    const labels = scale.ticks(spec.tickCount).map(t => t.label);
    const labelSpan = g.along === AxisOrientation.X ? LABEL_H : Math.max(0, ...labels.map(estimateTextWidth));
    tickSpace = TICK_LEN + LABEL_GAP + labelSpan;
  }
  return spec.title ? tickSpace + TITLE_GAP + TITLE_H : tickSpace;
}


class Axis {
    /**
     * @param {AxisSpec} spec normalized AxisSpec
     * @param {Scale} scale a scale that ALREADY has its pixel range (scale.withRange(...))
     * @param {AxisGeometry} geometry AXIS_GEOMETRY[spec.position]
     * @param {Plot} plot layout.plot
     */
    constructor(spec, scale, geometry, plot) {
        this.spec = spec;
        this.scale = scale;
        this.g = geometry;
        this.plot = plot;
        Object.freeze(this);
    }

    /**
     * @returns {string} "left", "right", "top" or "bottom"
     */
    get position() { 
        return this.spec.position; 
    }
    
    /**
     * @returns {boolean} whether the line, ticks and title are drawn
     */
    get visible()  { 
        return this.spec.visible !== false; 
    }

    // position -> {x, y}: section 2, with plot and geometry already bound
    /**
     * @param {number} along see {@link at}
     * @param {number} away see {@link at}
     * @returns {{x: number, y: number}} position in pixels
     */
    at(along, away) { 
        return at(this.plot, this.g, along, away); 
    }

    // distance from the axis line to the far edge of its title (section 5); same number the layout used for the margin
    /**
     * @returns {number} how far the axis reaches out from the plot edge, in pixels
     */
    get extent() {
        return axisExtent(this.spec, this.scale, this.g); 
    }

    // each returns Element[]; [] when there is nothing to draw
    /**
     * @returns {Array<SvgNode>} the axis line, or [] when hidden
     */
    line() { 
        return this.visible ? [axisLine(this.plot, this.g)] : []; 
    }

    /**
     * @returns {Array<SvgNode>} tick marks and labels, or [] when hidden or ticks are off
     */
    ticks() { 
        return this.visible && this.spec.showTicks ? axisTicks(this.plot, this.scale, this.g, this.spec.tickCount) : []; 
    }
    
    /**
     * @returns {Array<SvgNode>} the axis title, or [] when hidden or there is none
     */
    title() { 
        return this.visible && this.spec.title ? [axisTitle(this.plot, this.spec, this.g, axisExtent(this.spec, this.scale, this.g))] : []; 
    }

    /**
     * @returns {Array<SvgNode>} gridlines at the ticks; drawn even when the axis itself is hidden
     */
    grid() {
        return this.spec.grid ? axisGrid(this.plot, this.scale, this.g, this.spec.tickCount) : [];
     }

    /**
     * @returns {Array<SvgNode>} line, ticks and title (the gridlines come from {@link Axis#grid})
     */
    render() { 
        return [...this.line(), ...this.ticks(), ...this.title()]; 
    }
}
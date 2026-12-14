/**
 * The plot-area fill.
 *
 * @param {ChartSpec} _spec not used by this layer
 * @param {Layout} layout
 * @returns {Array<SvgNode>}
 */
function plotLayer(_spec, layout) {
    return [svgEl("rect", {
        class: "cl-chart-plot",
        x: layout.plot.x,
        y: layout.plot.y,
        width: layout.plot.width,
        height: layout.plot.height
    })];
}

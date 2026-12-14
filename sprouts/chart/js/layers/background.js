/**
 * The frame: a rectangle over the whole viewBox.
 *
 * @param {ChartSpec} _spec not used by this layer
 * @param {Layout} layout
 * @returns {Array<SvgNode>}
 */
function backgroundLayer(_spec, layout) {
    return [svgEl("rect", {
        class: "cl-chart",
        x: 0,
        y: 0,
        width: layout.size.width,
        height: layout.size.height
    })];
}

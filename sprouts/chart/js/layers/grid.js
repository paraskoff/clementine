/**
 * Gridlines come before the data and the axes, so a series can go between them.
 *
 * @param {ChartSpec} _spec not used by this layer
 * @param {Layout} layout
 * @returns {Array<SvgNode>}
 */
function gridLayer(_spec, layout) {
    return Object.values(layout.axes).flatMap(axis => axis.grid());
}

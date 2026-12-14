/**
 * Clips nodes to the plot rectangle so lines and fills cannot spill into the margins.
 * A nested <svg> clips without an id (ids.md), and the viewBox keeps absolute coordinates.
 *
 * @param {Layout} layout
 * @param {Array<SvgNode>} nodes
 * @returns {Array<SvgNode>} [] when there is nothing to clip
 */
function clipToPlot(layout, nodes) {
    const { x, y, width, height } = layout.plot;
    return nodes.length
        ? [svgEl("svg", { x, y, width, height, viewBox: `${x} ${y} ${width} ${height}` }, nodes)]
        : [];
}

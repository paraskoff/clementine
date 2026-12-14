/**
 * Axis lines, ticks, labels and titles. Each axis is wrapped in a group named after its position, which is the hook
 * for position-specific CSS (label anchor, baseline) without the axis functions knowing their own name.
 *
 * @param {ChartSpec} _spec not used by this layer
 * @param {Layout} layout
 * @returns {Array<SvgNode>}
 */
function axesLayer(_spec, layout) {
    return Object.entries(layout.axes).flatMap(([position, axis]) => {
        const nodes = axis.render();
        return nodes.length ? [svgEl("g", { class: `cl-chart-axis-at-${position}` }, nodes)] : [];
    });
}

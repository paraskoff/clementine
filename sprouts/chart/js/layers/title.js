/**
 * The chart title, centered in the top band: the title band, or less when the user made the top margin smaller.
 *
 * @param {ChartSpec} spec
 * @param {Layout} layout
 * @returns {Array<SvgNode>}
 */
function titleLayer(spec, layout) {
    if (typeof spec.title !== "string" || spec.title.length === 0) {
        return [];
    }
    return [svgEl("text", {
        class: "cl-chart-title",
        x: layout.size.width / 2,
        y: Math.min(TITLE_BAND, layout.margin.top) / 2
    }, [spec.title])];
}

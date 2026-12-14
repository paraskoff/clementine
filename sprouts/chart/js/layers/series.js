/**
 * Looks up the scale a series uses for one of its axes.
 *
 * @param {Layout} layout
 * @param {SeriesSpec} series
 * @param {string} dimension "x" or "y"
 * @returns {Scale}
 */
function seriesScale(layout, series, dimension) {
    const position = series.options.axes[dimension];
    const scale = layout.scales[position];
    if (!scale) {
        throw new Error(`Series "${series.name}" uses the ${dimension} axis "${position}", which is not configured`);
    }
    return scale;
}

/**
 * Whether a pixel position lies inside the plot rectangle (within a hair, for points on the edge).
 *
 * @param {Plot} plot
 * @param {[number, number]} point [x, y] in pixels
 * @returns {boolean}
 */
function insidePlot(plot, point) {
    const [x, y] = point;
    return x >= plot.x - EPS && x <= plot.x + plot.width + EPS
        && y >= plot.y - EPS && y <= plot.y + plot.height + EPS;
}

/**
 * Lines and points, one group per series. The line is clipped to the plot rectangle. Markers are not clipped, so a
 * point on the plot edge keeps its whole circle, but a point outside the plot is not drawn at all.
 * A point with no usable y is a gap: the line breaks and no marker is drawn.
 *
 * @param {ChartSpec} spec
 * @param {Layout} layout
 * @returns {Array<SvgNode>}
 */
function seriesLayer(spec, layout) {
    return (spec.series ?? []).flatMap((series, i) => {
        const sx = seriesScale(layout, series, "x");
        const sy = seriesScale(layout, series, "y");
        const { color = SERIES_COLORS[i % SERIES_COLORS.length], strokeWidth, dashStyle, showPoints } = series.options;

        const points = series.data.map(d =>
            Number.isFinite(d.y) ? [sx.map(d.x), sy.map(d.y)] : null
        );

        const line = clipToPlot(layout, [svgEl("path", { class: "cl-chart-series-line", d: toPath(points) })]);
        const markers = showPoints
            ? points.flatMap((p, index) => p && insidePlot(layout.plot, p) ? [svgEl("circle", {
                class: "cl-chart-series-point",
                cx: p[0],
                cy: p[1],
                r: POINT_R,
                "data-index": index
            })] : [])
            : [];

        return [svgEl("g", {
            class: ["cl-chart-series", `cl-chart-series--${dashStyle}`],
            style: { "--series-color": color, "--series-width": strokeWidth },
            "data-series": i
        }, [line, markers])];
    });
}

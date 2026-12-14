/**
 * Pixel interval [lo, hi] covered by a value range on a scale, lo <= hi whatever the scale direction.
 * A band scale covers whole bands: from the start of the first category to the end of the last.
 *
 * @param {Scale} scale a scale with its pixel range
 * @param {[*, *]} range [from, to] in data values (category names or indices for a band scale)
 * @returns {[number, number]}
 */
function pixelSpan(scale, range) {
    const [from, to] = range;
    const edges = scale.type === ScaleType.BAND
        ? [scale.extent(from)[0], scale.extent(to)[1]]
        : [scale.map(from), scale.map(to)];
    return [Math.min(...edges), Math.max(...edges)];
}

/**
 * Colored areas behind the data: the bands and zones of every axis. A range on a horizontal axis is a vertical
 * strip, a range on a vertical axis is a horizontal strip. Bands and zones only differ in their CSS class.
 *
 * @param {ChartSpec} spec
 * @param {Layout} layout
 * @returns {Array<SvgNode>}
 */
function bandsLayer(spec, layout) {
    const { plot } = layout;

    const nodes = Object.entries(spec.axes ?? {}).flatMap(([position, axis]) => {
        const scale = layout.scales[position];
        const horizontal = AXIS_GEOMETRY[position].along === AxisOrientation.X;

        return [["band", axis.options.bands], ["zone", axis.options.zones]].flatMap(([kind, list]) =>
            list.map(item => {
                const [lo, hi] = pixelSpan(scale, item.range);
                return svgEl("rect", {
                    class: `cl-chart-${kind}`,
                    x: horizontal ? lo : plot.x,
                    y: horizontal ? plot.y : lo,
                    width: horizontal ? hi - lo : plot.width,
                    height: horizontal ? plot.height : hi - lo,
                    style: item.color ? { "--band-color": item.color } : undefined
                });
            })
        );
    });

    return clipToPlot(layout, nodes);
}

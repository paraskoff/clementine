/**
 * Calls fn(value, key) for every own entry and returns a new object with the results.
 *
 * @param {Object<string, any>} obj
 * @param {function(any, string): any} fn
 * @returns {Object<string, any>}
 */
function mapValues(obj, fn) {
    return Object.fromEntries(
        Object.entries(obj).map(([key, value]) => [key, fn(value, key)])
    );
}

/**
 * The axes that take up room around the plot.
 *
 * @param {ChartSpec} spec
 * @returns {Object<string, AxisSpec>}
 */
function visibleAxes(spec) {
    return Object.fromEntries(
        Object.entries(spec.axes ?? {}).filter(([, axis]) => axis.visible !== false)
    );
}

/**
 * Pixel range of a scale, by axis position (layout.md section 2.4).
 * The inversion for vertical axes lives here and nowhere else.
 *
 * @param {string} position
 * @param {Plot} plot
 * @returns {[number, number]}
 */
function rangeFor(position, plot) {
    return AXIS_GEOMETRY[position].along === AxisOrientation.X
        ? [plot.x, plot.x + plot.width]
        : [plot.y + plot.height, plot.y];
}

/**
 * Margin of one side: an explicit user value wins, otherwise it is computed from the axis on that side.
 *
 * @param {number|undefined} explicit user value from spec.margin
 * @param {number|undefined} extent how far the axis on this side reaches out, if there is one
 * @param {number} fallback margin when nothing sits on this side
 * @returns {number}
 */
function resolveMargin(explicit, extent, fallback) {
    return explicit ?? (extent !== undefined ? extent + OUTER_PAD : fallback);
}

/**
 * Computes where everything is. Called once per render; the result is frozen.
 * Ticks depend on the domain and not on the pixel range, which breaks the circle
 * margins -> plot -> range -> ticks -> label sizes -> margins (layout.md section 2.2).
 *
 * @param {ChartSpec} spec
 * @returns {Layout}
 */
function computeLayout(spec) {
    const size = Object.freeze({ width: spec.size.width, height: spec.size.height });
    const userMargin = spec.margin ?? {};

    // 1. Scales with a domain but no pixel range yet. Ticks (values + labels) can already be asked.
    const domainScales = mapValues(spec.axes ?? {}, axis => buildScale(axis));

    // 2. How far does each visible axis reach out from the plot edge? (axis.md section 5)
    const extents = mapValues(visibleAxes(spec), (axis, pos) => axisExtent(axis, domainScales[pos], AXIS_GEOMETRY[pos]));

    // 3. Margins: an explicit user value wins; otherwise computed from content. A top axis sits below the title band.
    const topContent = (spec.title ? TITLE_BAND : 0) + (extents.top !== undefined ? extents.top + OUTER_PAD : 0);

    /** @type {Margin} */
    const margin = {
        top:    userMargin.top ?? (topContent || DEFAULT_PAD),
        right:  resolveMargin(userMargin.right,  extents.right,  DEFAULT_PAD),
        bottom: resolveMargin(userMargin.bottom, extents.bottom, DEFAULT_PAD),
        left:   resolveMargin(userMargin.left,   extents.left,   DEFAULT_PAD),
    };

    // 4. Plot rectangle
    /** @type {Plot} */
    const plot = {
        x: margin.left,
        y: margin.top,
        width:  size.width  - margin.left - margin.right,
        height: size.height - margin.top  - margin.bottom,
    };
    if (!(plot.width > 0 && plot.height > 0)) {
        throw new Error("Chart is too small for its margins");
    }

    // 5. Now the pixel ranges can be set (scales are immutable: withRange returns a new one)
    const scales = mapValues(domainScales, (scale, pos) => scale.withRange(rangeFor(pos, plot)));

    // 6. Axes bind spec + ranged scale + geometry + plot; series and levels use the very same scale objects
    const axes = mapValues(spec.axes ?? {}, (axis, pos) => new Axis(axis, scales[pos], AXIS_GEOMETRY[pos], plot));

    return Object.freeze({
        size,
        margin: Object.freeze(margin),
        plot: Object.freeze(plot),
        scales: Object.freeze(scales),
        axes: Object.freeze(axes),
    });
}

/**
 * Checks a finished ChartSpec once, before any layout work, so everything after it (layout, layers) can assume a
 * consistent spec and never has to produce NaN or half a chart. Every message names the thing that is wrong.
 * Only checks that need more than one part of the spec live here; a single spec class validates its own fields.
 *
 * @param {ChartSpec} spec
 * @throws {TypeError|RangeError|Error}
 */
function validateSpec(spec) {
    validateSize(spec);
    validateMargins(spec.margin ?? {});

    for (const series of spec.series ?? []) {
        validateSeries(spec, series);
    }
    for (const level of Object.values(spec.levels ?? {})) {
        validateLevel(spec, level);
    }
    for (const [position, axis] of Object.entries(spec.axes ?? {})) {
        for (const key of ["bands", "zones"]) {
            axis.options[key].forEach(item => validateRange(position, axis, key, item.range));
        }
    }
}

/**
 * @param {ChartSpec} spec
 */
function validateSize(spec) {
    for (const key of ["width", "height"]) {
        if (!Number.isFinite(spec[key]) || spec[key] <= 0) {
            throw new RangeError(`Chart ${key} must be a positive number, got ${spec[key]}.`);
        }
    }
}

/**
 * @param {Object} margin
 */
function validateMargins(margin) {
    for (const [side, value] of Object.entries(margin)) {
        if (value !== undefined && (!Number.isFinite(value) || value < 0)) {
            throw new RangeError(`Margin '${side}' must be a number >= 0, got ${value}.`);
        }
    }
}

/**
 * Checks a data value against the axis it is drawn on: a number on a linear axis, a known category
 * (or an index) on a band axis.
 *
 * @param {AxisSpec} axis
 * @param {*} value a data value from a series, band or zone
 * @returns {boolean}
 */
function fitsAxis(axis, value) {
    return axis.scaleType === ScaleType.BAND
        ? categoryIndex(axis.options.labels, value) !== -1
        : Number.isFinite(value);
}

/**
 * @param {ChartSpec} spec
 * @param {SeriesSpec} series
 */
function validateSeries(spec, series) {
    const axes = {};
    for (const dimension of ["x", "y"]) {
        const position = series.options.axes[dimension];
        axes[dimension] = spec.axes?.[position];
        if (!axes[dimension]) {
            throw new Error(`Series "${series.name}" uses the ${dimension} axis "${position}", which is not configured.`);
        }
    }

    series.data.forEach((d, i) => {
        if (!fitsAxis(axes.x, d.x)) {
            throw new TypeError(`Series "${series.name}": data[${i}].x = ${JSON.stringify(d.x)} does not fit the ${axes.x.scaleType} axis "${axes.x.position}".`);
        }
        // a missing y is a gap in the line, anything else must be a number
        if (d.y !== undefined && d.y !== null && typeof d.y !== "number") {
            throw new TypeError(`Series "${series.name}": data[${i}].y = ${JSON.stringify(d.y)} must be a number or null.`);
        }
    });
}

/**
 * @param {ChartSpec} spec
 * @param {LevelSpec} level
 */
function validateLevel(spec, level) {
    if (!Number.isFinite(level.value)) {
        throw new TypeError(`Level "${level.name}": value must be a number, got ${level.value}.`);
    }
    // levels are measured on the left axis (level.js)
    if (!spec.axes?.[AxisPosition.LEFT]) {
        throw new Error(`Level "${level.name}" needs a "left" axis to be measured on.`);
    }
}

/**
 * @param {string} position
 * @param {AxisSpec} axis
 * @param {string} key "bands" or "zones"
 * @param {Array<*>} range
 */
function validateRange(position, axis, key, range) {
    for (const value of range) {
        if (!fitsAxis(axis, value)) {
            throw new TypeError(`Axis "${position}" ${key}: range value ${JSON.stringify(value)} does not fit the ${axis.scaleType} axis.`);
        }
    }
}

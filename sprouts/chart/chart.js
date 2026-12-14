/**
 * The public facade: a fluent builder around a {@link ChartSpec}, rendered to an SVG string.
 *
 * Axes, series and levels can be given as plain arguments or as the fluent builders
 * {@link ChartAxis}, {@link ChartSeries} and {@link ChartLevel}.
 *
 * @example
 * const svg = new Chart()
 *     .setTitle("Monthly Active Users")
 *     .configureAxis(new ChartAxis().setPosition("bottom").setRange(0, 12).setTitle("Month"))
 *     .configureAxis(new ChartAxis().setPosition("left").setRange(0, 60000).setGridlines())
 *     .addSeries(new ChartSeries("Web").setData([{ x: 0, y: 24000 }, { x: 12, y: 45000 }]))
 *     .render();
 */
class Chart {
    /**
     * Starts an empty chart: 360 x 180, no title, no axes.
     */
    constructor() {
        /** @type {ChartSpec} */
        this.spec = new ChartSpec();
    }

    /**
     * @param {string} title shown centered above the plot, and used as the accessible name of the chart
     * @returns {this}
     */
    setTitle(title) {
        this.spec.title = title;
        return this;
    }

    /**
     * @param {number} [width=360] viewBox width
     * @param {number} [height=180] viewBox height
     * @returns {this}
     * @throws {RangeError} when a size is not a positive finite number
     */
    setSize(width = 360, height = 180) {
        for (const [name, value] of [["width", width], ["height", height]]) {
            if (!Number.isFinite(value) || value <= 0) {
                throw new RangeError(`${name} must be a positive number, got ${value}.`);
            }
        }
        this.spec.width = width;
        this.spec.height = height;
        return this;
    }

    /**
     * Sets margins explicitly. A side that is not given is computed from the axes and the title.
     *
     * @param {{left?: number, right?: number, top?: number, bottom?: number}} [margins={}] in pixels
     * @returns {this}
     */
    setMargins(margins = {}) {
        if (!margins || typeof margins !== "object") {
            return this;
        }

        for (const key of MARGINS) {
            if (margins[key] !== undefined && margins[key] !== null) {
                this.spec.margin[key] = margins[key];
            }
        }
        return this;
    }

    /**
     * Adds or replaces the axis at a position. Takes a {@link ChartAxis}, or the position, type and options.
     *
     * @param {ChartAxis|string} axisOrPosition a builder, or "left", "right", "top" or "bottom"
     * @param {string} [type] "linear" or "band" (when the first argument is a position)
     * @param {Object} [options={}] AxisSpec options: min, max, labels, title, units, visible, ticks, tickCount,
     *     gridlines, bands, zones
     * @returns {this}
     */
    configureAxis(axisOrPosition, type, options = {}) {
        const axis = axisOrPosition instanceof ChartAxis
            ? axisOrPosition.build()
            : new AxisSpec(axisOrPosition, type, options);
        this.spec.axes[axis.position] = axis;
        return this;
    }

    /**
     * Adds or replaces a level (a labelled reference line on the left axis), keyed by its name.
     * Takes a {@link ChartLevel}, or the name, value and options.
     *
     * @param {ChartLevel|string} levelOrName
     * @param {number} [value] position on the left axis (when the first argument is a name)
     * @param {Object} [options={}] LevelSpec options: color, strokeSize, dasharray, showValue, visible
     * @returns {this}
     */
    configureLevel(levelOrName, value, options = {}) {
        const level = levelOrName instanceof ChartLevel
            ? levelOrName.build()
            : new LevelSpec(levelOrName, value, options);
        this.spec.levels[level.name] = level;
        return this;
    }

    /**
     * Appends a data series. Takes a {@link ChartSeries}, or the name, data and options.
     *
     * @param {ChartSeries|string} seriesOrName
     * @param {Array<{x: number|string, y: (number|null)}>} [data] points (when the first argument is a name)
     * @param {Object} [options={}] SeriesSpec options: color, strokeWidth, dashStyle, showPoints, axes: { x, y }
     * @returns {this}
     */
    addSeries(seriesOrName, data, options = {}) {
        this.spec.series.push(
            seriesOrName instanceof ChartSeries
                ? seriesOrName.build()
                : new SeriesSpec(seriesOrName, data, options)
        );
        return this;
    }

    /**
     * Renders the chart.
     *
     * @param {SvgSynthesizer} [synthesizer] replaces the SVG renderer
     * @returns {string} serialized SVG, ready for innerHTML
     * @throws {Error} when the spec is inconsistent; the message names the offending part
     */
    render(synthesizer = new SvgSynthesizer()) {
        return synthesizer.synthesize(this.spec);
    }

    /**
     * Same as {@link Chart#render}.
     *
     * @param {SvgSynthesizer} [synthesizer]
     * @returns {string} serialized SVG
     */
    synthesize(synthesizer = new SvgSynthesizer()) {
        return this.render(synthesizer);
    }

    /**
     * @returns {Object} a plain copy of the spec
     */
    toJSON() {
        return JSON.parse(JSON.stringify(this.spec));
    }
}

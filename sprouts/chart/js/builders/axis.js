/**
 * Fluent description of one axis. Pass it to {@link Chart#configureAxis}.
 *
 * @example
 * new ChartAxis("linear")
 *     .setPosition("left")
 *     .setRange(0, 60000)
 *     .setTitle("Users")
 *     .setGridlines()
 *     .addBand(new ChartBand(5000, 12000).setColor("#2563EB"))
 */
class ChartAxis {
    /** @type {Object<string, *>} only the options that were set, so AxisSpec defaults stay in charge of the rest */
    #options = {};
    /** @type {string|undefined} */
    #position;
    /** @type {Array<ChartBand>} */
    #bands = [];
    /** @type {Array<ChartZone>} */
    #zones = [];

    /**
     * @param {string} [scaleType="linear"] "linear" (numbers, needs setRange) or "band" (categories, needs setLabels)
     */
    constructor(scaleType = ScaleType.LINEAR) {
        this.scaleType = scaleType;
    }

    /**
     * @param {string} position "left", "right", "top" or "bottom"
     * @returns {this}
     */
    setPosition(position) {
        this.#position = position;
        return this;
    }

    /**
     * The visible interval of a linear axis.
     *
     * @param {number} min
     * @param {number} max
     * @returns {this}
     */
    setRange(min, max) {
        this.#options.min = min;
        this.#options.max = max;
        return this;
    }

    /**
     * The categories of a band axis, in drawing order.
     *
     * @param {Array<string|number>} labels
     * @returns {this}
     */
    setLabels(labels) {
        this.#options.labels = [...labels];
        return this;
    }

    /**
     * @param {string} title
     * @returns {this}
     */
    setTitle(title) {
        this.#options.title = title;
        return this;
    }

    /**
     * Shown after the title, in parentheses.
     *
     * @param {string} units
     * @returns {this}
     */
    setUnits(units) {
        this.#options.units = units;
        return this;
    }

    /**
     * @param {boolean} [visible=true] false hides the line, ticks and title (the axis can still draw gridlines)
     * @returns {this}
     */
    setVisible(visible = true) {
        this.#options.visible = visible;
        return this;
    }

    /**
     * @param {boolean} [show=true] whether tick marks and their labels are drawn
     * @returns {this}
     */
    setTicks(show = true) {
        this.#options.ticks = show;
        return this;
    }

    /**
     * @param {number} count the number of ticks to aim for; the real count is rounded to nice values
     * @returns {this}
     */
    setTickCount(count) {
        this.#options.tickCount = count;
        return this;
    }

    /**
     * @param {boolean} [show=true] whether a gridline is drawn at every tick
     * @returns {this}
     */
    setGridlines(show = true) {
        this.#options.gridlines = show;
        return this;
    }

    /**
     * Adds a band, either as a {@link ChartBand} or as plain values.
     *
     * @param {ChartBand|number|string} bandOrFrom
     * @param {number|string} [to] end of the range, when the first argument is a value
     * @param {string} [color]
     * @returns {this}
     */
    addBand(bandOrFrom, to, color) {
        this.#bands.push(bandOrFrom instanceof ChartBand ? bandOrFrom : new ChartBand(bandOrFrom, to, color));
        return this;
    }

    /**
     * Adds a zone, either as a {@link ChartZone} or as plain values.
     *
     * @param {ChartZone|number|string} zoneOrFrom
     * @param {number|string} [to] end of the range, when the first argument is a value
     * @param {string} [color]
     * @returns {this}
     */
    addZone(zoneOrFrom, to, color) {
        this.#zones.push(zoneOrFrom instanceof ChartZone ? zoneOrFrom : new ChartZone(zoneOrFrom, to, color));
        return this;
    }

    /**
     * Validates everything and returns the immutable-by-convention spec the chart stores.
     *
     * @returns {AxisSpec}
     * @throws {Error} when the position is missing, or when AxisSpec rejects an option
     */
    build() {
        if (this.#position === undefined) {
            throw new Error("Axis: call setPosition() before adding it to a chart.");
        }
        return new AxisSpec(this.#position, this.scaleType, {
            ...this.#options,
            bands: this.#bands.map(b => b.build()),
            zones: this.#zones.map(z => z.build())
        });
    }
}

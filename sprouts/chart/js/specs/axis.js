class AxisSpec {
    /**
     * @param {string} position 
     * @param {string} scaleType 
     * @param {AxisOptions} [options={}] min and max are required for a linear axis
     * @throws {TypeError|RangeError} when an option is missing or invalid; the message names the axis
     */
    constructor(position, scaleType, options = {}) {
        this.options = {
            min: -1,
            max: -1,
            visible: true,
            ticks: true,
            tickCount: 5,
            labels: [],
            title: "",
            units: "",
            gridlines: false,
            bands: [],      // [{ range: [from, to], color }]: shaded ranges of this axis. "zones" is the same for an x axis
            zones: []
        };
        this.setPosition(position);
        this.setScaleType(scaleType);
        this.setOptions(options);
    }

    /**
     * @param {string} position 
     */
    setPosition(position) {
        validateEnum("position", position, AXIS_POSITIONS);
        this.position = position;
        this.orientation = AXIS_GEOMETRY[position].along;
    }

    /**
     * @param {string} scaleType 
     */
    setScaleType(scaleType) {
        validateEnum("scaleType", scaleType, SCALE_TYPES);
        this.scaleType = scaleType;
    }

    /**
     * @param {AxisOptions} options merged over the defaults
     * @throws {TypeError|RangeError} when an option is missing or invalid
     */
    setOptions(options) {
        if (this.scaleType === ScaleType.LINEAR) {
            this.options.min = this.#checkRequiredNumericOptionForLinearAxis("min", options);
            this.options.max = this.#checkRequiredNumericOptionForLinearAxis("max", options);
            if (this.options.min === this.options.max) {
                throw new RangeError(`Axis "${this.position}": min and max are both ${this.options.min}.`);
            }
        }
        for (const key of Object.keys(options)) {
            if (key === "min" || key === "max") {
                continue;
            }
            this.options[key] = options[key];
        }
        this.#checkRanges("bands");
        this.#checkRanges("zones");
    }

    /**
     * @param {string} key "bands" or "zones"
     */
    #checkRanges(key) {
        const list = this.options[key];
        if (!Array.isArray(list)) {
            throw new TypeError(`Axis "${this.position}": option '${key}' must be an array of { range: [from, to], color }.`);
        }
        for (const item of list) {
            if (!Array.isArray(item?.range) || item.range.length !== 2) {
                throw new TypeError(`Axis "${this.position}": every entry of '${key}' needs a 'range' of two values.`);
            }
        }
    }

    /**
     * @returns {string} title and units combined, e.g. "Mass (kg)"; empty when neither is set
     */
    get title() {
        const { title, units } = this.options;
        return [
            typeof title === "string" && title.length > 0 ? title : "",
            typeof units === "string" && units.length > 0 ? `(${units})` : ""
        ].filter(Boolean).join(" ");
    }

    /**
     * @returns {boolean} whether tick marks and their labels are drawn (and take room in the margin)
     */
    get showTicks() {
        return this.options.ticks !== false;
    }

    /**
     * @returns {number} the number of ticks to aim for
     */
    get tickCount() {
        return this.options.tickCount;
    }

    /**
     * @returns {boolean} whether the line, ticks and title are drawn
     */
    get visible() {
        return this.options.visible;
    }

    /**
     * @returns {boolean} whether gridlines are drawn at the ticks
     */
    get grid() {
        return this.options.gridlines;
    }

    /**
     * @param {string} key 
     * @param {AxisOptions} options
     * @returns {number} the checked value
     * @throws {TypeError} when the option is missing or not a number
     */
    #checkRequiredNumericOptionForLinearAxis(key, options) {
        if (!Object.hasOwn(options, key)) {
             throw new TypeError(`Axis "${this.position}": option '${key}' is required when type is 'linear'.`);
        }

        if (typeof options[key] !== "number" || Number.isNaN(options[key])) {
            throw new TypeError(`Axis "${this.position}": option '${key}' must be a number, got ${options[key]}.`);
        }
        return options[key];
    }
}
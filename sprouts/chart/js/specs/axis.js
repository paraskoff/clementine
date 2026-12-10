const AxisPosition = Object.freeze({
    LEFT: "left",
    BOTTOM: "bottom"
});

const AXIS_POSITION = new Set(Object.values(AxisPosition));

const AxisType = Object.freeze({
    LINEAR: "linear",
    BAND: "band"
});

const AXIS_TYPES = new Set(Object.values(AxisType));

class AxisSpec {
    /**
     * @param {string} position 
     * @param {string} type 
     * @param {*} options
     */
    constructor(position, type, options) {
        this.options = {
            visible: true
        };
        this.setPosition(position);
        this.setType(type);
        this.setOptions(options);
    }

    /**
     * @param {string} position 
     */
    setPosition(position) {
        validateEnum("position", position, AXIS_POSITION);
        this.position = position;
    }

    /**
     * @param {string} type 
     */
    setType(type) {
        validateEnum("type", type, AXIS_TYPES);
        this.type = type;
    }

    /**
     * @param {*} options 
     */
    setOptions(options) {
        if (this.type === AxisType.LINEAR) {
            this.options["min"] = this.#checkRequiredNumericOptionForLinearAxis("min", options);
            this.options["max"] = this.#checkRequiredNumericOptionForLinearAxis("max", options);
        }
        for (const key of Object.keys(options)) {
            if (key === "min" || key === "max") {
                continue;
            }
            this.options[key] = options[key];
        }
    }

    /**
     * @param {string} key 
     * @param {*} options 
     * @returns 
     */
    #checkRequiredNumericOptionForLinearAxis(key, options) {
        if (!Object.hasOwn(options, key)) {
             throw new TypeError("Options has no '${key}' defined!");
        }

        if (typeof options[key] !== "number" || Number.isNaN(options[key])) {
            throw new TypeError("Option '${key}' (number) is required when type is 'linear'.");
        }
        return options[key];
    }
}
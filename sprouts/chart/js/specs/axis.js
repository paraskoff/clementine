const AxisOrientation = Object.freeze({
    X: "x",
    Y: "y"
});

const AXIS_ORIENTATIONS = new Set(Object.values(AxisOrientation));

const AxisPosition = Object.freeze({
    LEFT: "left",
    BOTTOM: "bottom"
});

const AXIS_POSITIONS = new Set(Object.values(AxisPosition));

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
            min: -1,
            max: -1,
            visible: true,
            ticks: true,
            tickCount: 4,
            labels: [],
            labelsOffset: 0.5,
            title: "",
            units: "",
            gridlines: false
        };
        this.setPosition(position);
        this.setType(type);
        this.setOptions(options);
    }

    /**
     * @param {string} position 
     */
    setPosition(position) {
        validateEnum("position", position, AXIS_POSITIONS);
        this.position = position;
        this.orientation = (position === AxisPosition.BOTTOM)
            ? AxisOrientation.X
            : AxisOrientation.Y;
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
            this.options.min = this.#checkRequiredNumericOptionForLinearAxis("min", options);
            this.options.max = this.#checkRequiredNumericOptionForLinearAxis("max", options);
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

    get ticks() {
        let count = -1;
        let min = -1;
        let max = -1;

        if (this.type === AxisType.LINEAR) {
            count = this.options.tickCount;
            min = this.options.min;
            max = this.options.max;
        }

        if (this.type === AxisType.BAND) {
            count = this.options.labels.length;
            min = 0;
            max = this.options.labels.length - 1;
        }

        if (count < 0 && max < 0 && min < 0) {
            return [];
        }            

        const step = (max - min) / count;
        return Array.from(
            { length: count + 1 },
            (_, i) => Math.round(min + i * step) + ((this.type === AxisType.BAND) ? this.options.labelsOffset : 0)
        );
    }
}
/**
 * Fluent description of a level: a labelled reference line across the plot. Pass it to {@link Chart#configureLevel}.
 *
 * @example
 * new ChartLevel("Entry", 15000).setColor("#16A34A").setStrokeSize(2)
 */
class ChartLevel {
    /** @type {Object<string, *>} */
    #options = {};

    /**
     * @param {string} name drawn next to the line; levels with the same name replace each other
     * @param {number} value position on the left axis
     */
    constructor(name, value) {
        this.name = name;
        this.value = value;
    }

    /**
     * @param {string} color any CSS color
     * @returns {this}
     */
    setColor(color) {
        this.#options.color = color;
        return this;
    }

    /**
     * @param {number} size line width in pixels
     * @returns {this}
     */
    setStrokeSize(size) {
        this.#options.strokeSize = size;
        return this;
    }

    /**
     * @param {string} dasharray an SVG dash pattern such as "5 3", or "none" for a solid line
     * @returns {this}
     */
    setDashArray(dasharray) {
        this.#options.dasharray = dasharray;
        return this;
    }

    /**
     * @param {boolean} [show=true] whether the value is shown on the axis edge
     * @returns {this}
     */
    setShowValue(show = true) {
        this.#options.showValue = show;
        return this;
    }

    /**
     * @param {boolean} [visible=true] false keeps the level in the spec but draws nothing
     * @returns {this}
     */
    setVisible(visible = true) {
        this.#options.visible = visible;
        return this;
    }

    /**
     * @returns {LevelSpec}
     */
    build() {
        return new LevelSpec(this.name, this.value, { ...this.#options });
    }
}

/**
 * Fluent description of one data series. Pass it to {@link Chart#addSeries}.
 *
 * @example
 * new ChartSeries("Web")
 *     .setData([{ x: 0, y: 24000 }, { x: 1, y: 28500 }])
 *     .setColor("#2563EB")
 *     .setDashStyle("dashed")
 */
class ChartSeries {
    /** @type {Object<string, *>} */
    #options = {};

    /**
     * @param {string} name shown to assistive technology and, later, in the legend
     * @param {Array<{x: number|string, y: (number|null)}>} [data=[]] a null y is a gap in the line
     */
    constructor(name, data = []) {
        this.name = name;
        this.data = [...data];
    }

    /**
     * @param {Array<{x: number|string, y: (number|null)}>} data replaces the points set so far
     * @returns {this}
     */
    setData(data) {
        this.data = [...data];
        return this;
    }

    /**
     * Appends one point.
     *
     * @param {number|string} x a number on a linear axis, a category name or index on a band axis
     * @param {number|null} y null leaves a gap
     * @returns {this}
     */
    addPoint(x, y) {
        this.data.push({ x, y });
        return this;
    }

    /**
     * @param {string} color any CSS color; a palette color is used when omitted
     * @returns {this}
     */
    setColor(color) {
        this.#options.color = color;
        return this;
    }

    /**
     * @param {number} width line width in pixels
     * @returns {this}
     */
    setStrokeWidth(width) {
        this.#options.strokeWidth = width;
        return this;
    }

    /**
     * @param {string} style "solid", "dashed" or "dotted"
     * @returns {this}
     */
    setDashStyle(style) {
        this.#options.dashStyle = style;
        return this;
    }

    /**
     * @param {boolean} [show=true] whether a marker is drawn at every point
     * @returns {this}
     */
    setShowPoints(show = true) {
        this.#options.showPoints = show;
        return this;
    }

    /**
     * Binds the series to axes by position. The defaults are "bottom" and "left".
     *
     * @param {string} x position of the axis the x values use
     * @param {string} y position of the axis the y values use
     * @returns {this}
     */
    setAxes(x, y) {
        this.#options.axes = { x, y };
        return this;
    }

    /**
     * @returns {SeriesSpec}
     * @throws {TypeError} when SeriesSpec rejects the data or an option
     */
    build() {
        return new SeriesSpec(this.name, this.data, { ...this.#options });
    }
}

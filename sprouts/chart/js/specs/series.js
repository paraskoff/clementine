class SeriesSpec {
    /**
     * @param {string} name 
     * @param {Array<DataPoint>} data a null (or non-finite) y is a gap in the line
     * @param {SeriesOptions} [options={}]
     * @throws {TypeError} when data is not an array of { x, y } objects, or an option is invalid
     */
    constructor(name, data, options = {}) {
        if (!Array.isArray(data)) {
            throw new TypeError(`Series '${name}': data must be an array of { x, y }.`);
        }
        data.forEach((d, i) => {
            if (d === null || typeof d !== "object" || !("x" in d)) {
                throw new TypeError(`Series '${name}': data[${i}] must be an object { x, y }.`);
            }
        });
        this.options = {
            color: undefined,               // undefined: picked from SERIES_COLORS by position
            strokeWidth: 2,
            dashStyle: DashStyle.SOLID,
            showPoints: true,
            axes: { x: AxisPosition.BOTTOM, y: AxisPosition.LEFT }   // by axis POSITION (layout.md section 2.1)
        };
        this.name = name;
        this.data = data;
        this.setOptions(options);
    }

    /**
     * @param {SeriesOptions} options merged over the defaults
     * @throws {TypeError} when an option is invalid
     */
    setOptions(options) {
        for (const key of Object.keys(options)) {
            this.options[key] = options[key];
        }
        this.options.axes = { x: AxisPosition.BOTTOM, y: AxisPosition.LEFT, ...this.options.axes };   // a partial binding keeps the other default
        validateEnum("dashStyle", this.options.dashStyle, DASH_STYLES);
        validateEnum("axes.x", this.options.axes?.x, AXIS_POSITIONS);
        validateEnum("axes.y", this.options.axes?.y, AXIS_POSITIONS);
    }
}

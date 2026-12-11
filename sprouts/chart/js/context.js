class Context {
    constructor(spec) {
        this.spec = spec;

        this.margin = {
            bottom: spec.axes?.bottom?.options?.visible === true ? 32 : spec.margin?.bottom ?? 0,
            left: spec.axes?.left?.options?.visible === true ? 42 : spec.margin?.left ?? 0,
            right: spec.axes?.right?.options?.visible === true ? 32 : spec.margin?.right ?? 0,
            top: 
                // Top axis is visible
                (spec.axes?.top?.options?.visible === true ? 32 : spec.margin?.top ?? 0) + 
                // Title is set and not empty
                ((typeof spec?.title === "string" && spec.title.length) > 0 ? 32 : 0)

        };

        this.plot = {
            x: this.margin.left,
            y: this.margin.top,
            width: spec.width - this.margin.left - this.margin.right,
            height: spec.height - this.margin.top - this.margin.bottom
        };

        this.xScale = this.configureScale(AxisOrientation.X);
        this.yScale = this.configureScale(AxisOrientation.Y);
    }

    /**
     * @param {string} orientation 
     * @returns 
     */
    configureScale(orientation) {
        const axis = this.spec.getAxis(orientation);
        if (axis === null) {
            return;
        }

        if (axis.type === AxisType.LINEAR) {
            const domain = [axis.options.min, axis.options.max];
            const range = orientation === AxisOrientation.X
                ? [this.margin.left, this.spec.width - this.margin.right]
                : [this.spec.height - this.margin.bottom, this.margin.top];

            return new LinearScale(domain, range)
        }

        if (axis.type === AxisType.BAND) {
            const domain = [0, axis.options.labels.length];
            const range = orientation === AxisOrientation.X
                ? [this.margin.left, this.spec.width - this.margin.right]
                : [this.spec.height - this.margin.bottom, this.margin.top];

            return new LinearScale(domain, range)
        }
        
        return;
    }
}
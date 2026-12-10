class Context {
    constructor(spec, xScale, yScale) {
        this.spec = spec;
        this.xScale = xScale;
        this.yScale = yScale;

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
    }
}
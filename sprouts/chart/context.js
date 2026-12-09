class Context {
    constructor(spec, xScale, yScale) {
        this.spec = spec;
        this.xScale = xScale;
        this.yScale = yScale;

        this.margins = {
            bottom: spec.axes?.bottom?.visible === true ? 32 : spec.margin?.bottom ?? 1,
            left: spec.axes?.left?.visible === true ? 42 : spec.margin?.left ?? 1,
            right: spec.axes?.right?.visible === true ? 32 : spec.margin?.right ?? 1,
            top: spec.axes?.top?.visible === true ? 32 :  spec.margin?.top ?? 1
        };

        this.plot = {
            x: this.margins.left,
            y: this.margins.top,
            width: spec.width - this.margins.left - this.margins.right,
            height: spec.height - this.margins.top - this.margins.bottom
        };
    }
}
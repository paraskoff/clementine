class Axis {
    /**
     * @param {*} ctx 
     * @param {AxisSpec} spec 
     */
    synthesizeAxis(ctx, spec) {
        const class_name = "cl-chart-axis";
        if (spec.position === AxisPosition.LEFT && spec.options?.visible === true) {
            return `
                <line class=${class_name} 
                      x1=${ctx.margin.left} 
                      y1=${ctx.margin.top} 
                      x2=${ctx.margin.left} 
                      y2=${ctx.spec.height - ctx.margin.bottom}
                />
            `;
        } 
        if (spec.position === AxisPosition.BOTTOM && spec.options?.visible === true) {
            return `
                <line class=${class_name}
                      x1=${ctx.margin.left} 
                      y1=${ctx.spec.height - ctx.margin.bottom} 
                      x2=${ctx.spec.width - ctx.margin.right} 
                      y2=${ctx.spec.height - ctx.margin.bottom}
                />
            `;   
        }
    }

    /**
     * @param {*} ctx 
     * @param {*} spec 
     */
    synthesize(ctx, spec) {
        return `
            ${this.synthesizeAxis(ctx, spec)}
        `;
    }
}
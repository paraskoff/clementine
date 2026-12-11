class Axis {
    /**
     * @param {Context} ctx 
     * @param {AxisSpec} spec 
     */
    synthesizeAxis(ctx, spec) {
        const class_name = "cl-chart-axis";
        if (spec.options?.visible !== true) {
            return ``;
        }

        if (spec.position === AxisPosition.LEFT) {
            return `
                <line class=${class_name} 
                      x1=${ctx.margin.left} 
                      y1=${ctx.margin.top} 
                      x2=${ctx.margin.left} 
                      y2=${ctx.spec.height - ctx.margin.bottom}
                />
            `;
        } 
        if (spec.position === AxisPosition.BOTTOM) {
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
     * @param {Context} ctx 
     * @param {AxisSpec} spec
     */
    synthesizeYTicks(ctx, spec) {
        if (spec.options?.ticks !== true) {
            return ``;
        }

        var svgTicks = ``;
        for (const t of spec.ticks) {
            console.log(t);
            svgTicks = `${svgTicks}
                <!-- Y tick marks -->
                <line class="cl-chart-axis-tick" 
                      x1=${ctx.margin.left - 3} 
                      y1=${ctx.yScale?.interpolate(t)} 
                      x2=${ctx.margin.left} 
                      y2=${ctx.yScale?.interpolate(t)} />

                <!-- Y tick labels -->
                <text class="cl-chart-axis-tick-label" 
                      x=${ctx.margin.left - 24} 
                      y=${ctx.yScale?.interpolate(t) + 3}
                >${t}</text>
            `;
        }

        return svgTicks;
    }

    /**
     * @param {Context} ctx 
     * @param {AxisSpec} spec
     */
    synthesize(ctx, spec) {
        return `
            ${this.synthesizeAxis(ctx, spec)}
            ${this.synthesizeYTicks(ctx, spec)}
        `;
    }
}
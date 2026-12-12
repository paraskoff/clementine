class Axis {

    fitTickLabel(value) {
        if (value >= 100000000) {
            return `${(value / 1000000000).toFixed(1)}B`;
        }
        if (value >= 100000) {
            return `${(value / 1000000).toFixed(1)}M`;
        }
        if (value >= 1000) {
            return `${(value / 1000).toFixed(1)}K`;
        }

        return value;
    }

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
        return ``;
    }

    /**
     * @param {Context} ctx 
     * @param {AxisSpec} spec
     */
    synthesizeXTicks(ctx, spec) {
        if (spec.options?.ticks !== true) {
            return ``;
        }

        const tick_class_name = `cl-chart-axis-tick-${spec.position}`;
        const tick_label_class_name = `cl-chart-axis-tick-${spec.position}-label`;

        let svgTicks = ``;

        for (const t of spec.ticks) {
            svgTicks = `${svgTicks}
                <!-- X tick marks -->
                <line class=${tick_class_name}
                      x1=${ctx.xScale?.interpolate(t)} 
                      y1=${ctx.spec.height - ctx.margin.bottom} 
                      x2=${ctx.xScale?.interpolate(t)} 
                      y2=${ctx.spec.height - ctx.margin.bottom + 3} />

                <!-- X tick labels -->
                <text class=${tick_label_class_name}
                      x=${ctx.xScale?.interpolate(t)}
                      y=${ctx.spec.height - ctx.margin.bottom + 5}
                >${spec.type === AxisType.LINEAR ? this.fitTickLabel(t): spec.options.labels[t - spec.options.labelsOffset]}</text>
            `;
        }

        return svgTicks;
    }

    /**
     * @param {Context} ctx 
     * @param {AxisSpec} spec
     */
    synthesizeYTicks(ctx, spec) {
        if (spec.options?.ticks !== true) {
            return ``;
        }

        const tick_class_name = `cl-chart-axis-tick-${spec.position}`;
        const tick_label_class_name = `cl-chart-axis-tick-${spec.position}-label`;

        let svgTicks = ``;

        for (const t of spec.ticks) {
            svgTicks = `${svgTicks}
                <!-- Y tick marks -->
                <line class=${tick_class_name} 
                      x1=${ctx.margin.left - 3} 
                      y1=${ctx.yScale?.interpolate(t)} 
                      x2=${ctx.margin.left} 
                      y2=${ctx.yScale?.interpolate(t)} />

                <!-- Y tick labels -->
                <text class=${tick_label_class_name}
                      x=${ctx.margin.left - 5} 
                      y=${ctx.yScale?.interpolate(t) + 3}
                >${this.fitTickLabel(t)}</text>
            `;
        }

        return svgTicks;
    }

    /**
     * @param {Context} ctx 
     * @param {AxisSpec} spec
     */
    synthesizeAxisXTitle(ctx, spec) {
        let axisTitle = "";
        if (typeof spec.options.title === "string" && spec.options.title.length > 0) {
            axisTitle = spec.options.title;
        }
        if (typeof spec.options.units === "string" && spec.options.units.length > 0) {
            axisTitle = `${axisTitle} (${spec.options.units})`;
        }

        const class_name = `cl-chart-axis-title-${spec.position}`;
        const ticksHeight = 16;
        return `
            <text class=${class_name} 
                  x=${Math.round(ctx.plot.width / 2) + ctx.margin.left} 
                  y=${ctx.plot.height + ctx.margin.top + ticksHeight}
            >${axisTitle}</text>
        `;
    }

    /**
     * @param {Context} ctx 
     * @param {AxisSpec} spec
     */
    synthesizeAxisYTitle(ctx, spec) {
        let axisTitle = "";
        if (typeof spec.options.title === "string" && spec.options.title.length > 0) {
            axisTitle = spec.options.title;
        }
        if (typeof spec.options.units === "string" && spec.options.units.length > 0) {
            axisTitle = `${axisTitle} (${spec.options.units})`;
        }

        const class_name = `cl-chart-axis-title-${spec.position}`;
        const ticksWidth = 2;
        return `
            <text class=${class_name} 
                  x=${ticksWidth} 
                  y=${(ctx.spec.height / 2) + ctx.margin.top}
                  transform="rotate(-90, ${ticksWidth}, ${(ctx.spec.height / 2) + ctx.margin.top})"
            >${axisTitle}</text>
        `;
    }

    /**
     * @param {Context} ctx 
     * @param {AxisSpec} spec
     */
    synthesizeAxisXGrid(ctx, spec) {
        if (spec.options?.gridlines !== true) {
            return ``;
        }

        const class_name = `cl-chart-axis-gridline-${spec.orientation}`;
        let gridlinesSvg = ``;
        for (const t of spec.ticks) {
            gridlinesSvg = `${gridlinesSvg}
                <line class=${class_name} 
                      x1=${ctx.xScale?.interpolate(t)} 
                      y1=${ctx.margin.top} 
                      x2=${ctx.xScale?.interpolate(t)} 
                      y2=${ctx.spec.height - ctx.margin.bottom} 
                />`;
        }
        return gridlinesSvg;
    }
    
    /**
     * @param {Context} ctx 
     * @param {AxisSpec} spec
     */
    synthesizeAxisYGrid(ctx, spec) {
        if (spec.options?.gridlines !== true) {
            return ``;
        }

        const class_name = `cl-chart-axis-gridline-${spec.orientation}`;
        let gridlinesSvg = ``;
        for (const t of spec.ticks) {
            gridlinesSvg = `${gridlinesSvg}
                <line class=${class_name} 
                      x1=${ctx.margin.left} 
                      y1=${ctx.yScale?.interpolate(t)} 
                      x2=${ctx.spec.width - ctx.margin.right} 
                      y2=${ctx.yScale?.interpolate(t)} 
                />`;
        }
        return gridlinesSvg;
    }

    /**
     * @param {Context} ctx 
     * @param {AxisSpec} spec
     */
    synthesize(ctx, spec) {
        return `
            ${this.synthesizeAxis(ctx, spec)}
            ${spec.orientation === AxisOrientation.X 
                ? this.synthesizeXTicks(ctx, spec)
                : this.synthesizeYTicks(ctx, spec)
            }
            ${spec.orientation === AxisOrientation.X
                ? this.synthesizeAxisXTitle(ctx, spec)
                : this.synthesizeAxisYTitle(ctx, spec)
            }
            ${spec.orientation === AxisOrientation.X
                ? this.synthesizeAxisXGrid(ctx, spec)
                : this.synthesizeAxisYGrid(ctx, spec)
            }
        `;
    }
}
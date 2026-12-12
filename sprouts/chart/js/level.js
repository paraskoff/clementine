class Level {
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
     * @param {LevelSpec} spec
     */
    synthesizeLevelTick(ctx, spec) {
        if (spec.options?.showValue !== true) {
            return ``;
        }

        const tick_class_name = `cl-chart-level-tick`;
        const tick_label_class_name = `cl-chart-level-tick-label`;

        let svgTicks = ``;

        svgTicks = `${svgTicks}
            <!-- Y tick marks -->
            <line class=${tick_class_name} 
                    x1=${ctx.margin.left - 3} 
                    y1=${ctx.yScale?.interpolate(spec.value)} 
                    x2=${ctx.margin.left} 
                    y2=${ctx.yScale?.interpolate(spec.value)}
                    stroke=${spec.options.color} />

            <!-- Y tick labels -->
            <text class=${tick_label_class_name}
                    x=${ctx.margin.left - 5} 
                    y=${ctx.yScale?.interpolate(spec.value) + 3}
                    stroke=${spec.options.color}
            >${this.fitTickLabel(spec.value)}</text>
        `;

        return svgTicks;
    }

    /**
     * @param {Context} ctx 
     * @param {LevelSpec} spec
     */
    synthesize(ctx, spec) {
        const class_name = "cl-chart-level";
        const text_class_name = `${class_name}-text`;
        const yValue = ctx.yScale?.interpolate(spec.value);

        return `
            <line class=${class_name}
                  x1=${ctx.margin.left}
                  y1=${yValue}
                  x2=${ctx.spec.width - ctx.margin.right}
                  y2=${yValue}
                  stroke=${spec.options?.color}
                  stroke-width=${spec.options?.strokeSize}
                  stroke-dasharray=${spec.options?.dasharray}
            />
            <text class=${text_class_name}
                  x=${ctx.margin.left + 2}
                  y=${yValue - 2}
                  stroke=${spec.options.color}
            >${spec.name}</text>
            ${spec.options.showValue ? this.synthesizeLevelTick(ctx, spec) : ""}
        `;
    }
}
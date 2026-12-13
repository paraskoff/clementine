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
     * @returns {Array} svgEl nodes (empty when the value is not shown)
     */
    levelTickNodes(ctx, spec) {
        if (spec.options?.showValue !== true) {
            return [];
        }

        const y = ctx.yScale?.interpolate(spec.value);

        return [
            svgEl("line", {
                class: "cl-chart-level-tick",
                x1: ctx.margin.left - 3,
                y1: y,
                x2: ctx.margin.left,
                y2: y,
                stroke: spec.options.color
            }),
            svgEl("text", {
                class: "cl-chart-level-tick-label",
                x: ctx.margin.left - 5,
                y: y + 3,
                stroke: spec.options.color
            }, [this.fitTickLabel(spec.value)])
        ];
    }

    /**
     * @param {Context} ctx 
     * @param {LevelSpec} spec
     * @returns {string} serialized SVG
     */
    synthesizeLevelTick(ctx, spec) {
        return this.levelTickNodes(ctx, spec).map(serialize).join("");
    }

    /**
     * @param {Context} ctx 
     * @param {LevelSpec} spec
     * @returns {string} serialized SVG
     */
    synthesize(ctx, spec) {
        const class_name = "cl-chart-level";
        const yValue = ctx.yScale?.interpolate(spec.value);

        const line = svgEl("line", {
            class: class_name,
            x1: ctx.margin.left,
            y1: yValue,
            x2: ctx.spec.width - ctx.margin.right,
            y2: yValue,
            stroke: spec.options?.color,
            "stroke-width": spec.options?.strokeSize,
            "stroke-dasharray": spec.options?.dasharray
        });
        const label = svgEl("text", {
            class: `${class_name}-text`,
            x: ctx.margin.left + 2,
            y: yValue - 2,
            stroke: spec.options?.color
        }, [spec.name]);

        return [line, label, ...this.levelTickNodes(ctx, spec)].map(serialize).join("");
    }
}

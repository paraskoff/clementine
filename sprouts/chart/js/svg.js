class SvgSynthesizer {
    constructor() {
    }

    /**
     * @param {ChartSpec} spec 
     */
    synthesize(spec) {
        const ctx = new Context(spec);
         
        const class_name = "cl-chart"
        return `
            <svg viewBox="${ctx.spec.x} ${ctx.spec.y} ${ctx.spec.width} ${ctx.spec.height}" role="img" class=${class_name}>
                ${this.synthesizeBackground(ctx)}
                ${this.synthesizePlot(ctx)}
                ${this.synthesizeTitle(ctx)}
                ${this.synthesizeAxes(ctx)}
                ${this.synthesizeLevels(ctx)}
            </svg>
        `;
    }

    /**
     * @param {Context} ctx 
     */
    synthesizeBackground(ctx) {
        const class_name = "cl-chart";
        return `
            <rect class=${class_name} 
                  width=${ctx.spec.width} 
                  height=${ctx.spec.height}
                  x=${ctx.spec.x}
                  y=${ctx.spec.y} 
            />
        `;
    }

    /**
     * @param {Context} ctx 
     */
    synthesizePlot(ctx) { 
        const class_name = "cl-chart-plot";       
        return `
            <rect class=${class_name} 
                  width=${ctx.plot.width} 
                  height=${ctx.plot.height} 
                  x=${ctx.plot.x} 
                  y=${ctx.plot.y} 
            />
        `;
    }
    
    /**
     * @param {Context} ctx 
     */
    synthesizeTitle(ctx) {
        const class_name = "cl-chart-title";
        return `
            <text class=${class_name} 
                  x=${ctx.spec.width / 2} 
                  y="16">
                ${ctx.spec.title}
            </text>
        `;
    }

    /**
     * @param {Context} ctx 
     */
    synthesizeAxes(ctx) {
        const axis = new Axis();

        let axisSvg = "";
        for(const key of Object.keys(ctx.spec.axes)) {
            axisSvg = `${axisSvg}${axis.synthesize(ctx, ctx.spec.axes[key])}`;
        }
        return axisSvg;
    }

    /**
     * @param {Context} ctx 
     */
    synthesizeLevels(ctx) {
        const level = new Level();

        let levelSvg = "";
        for(const key of Object.keys(ctx.spec.levels)) {
            levelSvg = `${levelSvg}${level.synthesize(ctx, ctx.spec.levels[key])}`;
        }
        return levelSvg;
    }
}
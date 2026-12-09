class SvgSynthesizer {
    constructor() {
        this.axisX = new Axis();
    }

    synthesize(spec) {
        this.spec = spec;

        const context = new Context(spec, null, null);
        
        const class_name = "cl-chart"
        return `
            <svg viewBox="${this.spec.x} ${this.spec.y} ${this.spec.width} ${this.spec.height}" role="img" class=${class_name}>
                ${this.synthesizeBackground()}
                ${this.synthesizePlot(context)}
            </svg>
        `;
    }

    synthesizeBackground() {
        const class_name = "cl-chart";
        return `
            <rect class=${class_name} 
                  width=${this.spec.width} 
                  height=${this.spec.height}
                  x=${this.spec.x}
                  y=${this.spec.y} 
            />
        `;
    }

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
}
class ChartSpec {
    constructor() {
        this.title = null;
        this.width = 600;
        this.height = 400;
        this.margin = {};
        this.type = "line";
        this.labels = [];
        this.series = [];
        this.options = {};
    }
}

class SVGRenderer {

    render(spec) {
        this.spec = spec;
        const class_name = "cl-chart"
        return `
        <svg viewBox="0 0 ${this.spec.width} ${this.spec.height}" role="img" class=${class_name}>
            ${this.renderBackground()}
            ${this.renderPlot()}
        </svg>`;
    }

    renderBackground() {
        const class_name = "cl-chart-background";
        const chart = this.spec;
        return `
            <rect class=${class_name}} width=${chart.width} height=${chart.height} x="0" y="0" />
        `;
    }

    renderPlot() {
        const class_name = "cl-chart-plot";
        const margin = this.spec.margin;
        return `
            <rect class=${class_name} width=${this.spec.width - margin.left - margin.right} 
                                      height=${this.spec.height - margin.top - margin.bottom} 
                                      x=${margin.left} 
                                      y=${margin.top} />
        `;
    }

}

class Chart {
    constructor() {
        this.spec = new ChartSpec();
    }

    setTitle(title) {
        this.spec.title = title;
        return this;
    }

    setDimensions(width, height) {
        this.spec.height = height;
        this.spec.width = width;
        return this;
    }

    setMargin({left = 1, right = 1, top = 1, bottom = 1}) {
        this.spec.margin = {
          left: left,
          right: right,
          top: top,
          bottom: bottom
        }
        return this;
    }

    render(renderer = new SVGRenderer()) {
        return renderer.render(this.spec);
    }

    toJSON() {
        return JSON.parse(JSON.stringify(this.spec));
    }
}

function renderComponent(props) {
    const chart_spec = props;
    const chart = new Chart()  
        .setTitle(chart_spec.title)
        .setDimensions(chart_spec.width, chart_spec.height)
        .setMargin(chart_spec.margin);
    return chart.render();
}

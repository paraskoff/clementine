class Chart {
    constructor() {
        this.spec = new ChartSpec();
    }

    setTitle(title) {
        this.spec.title = title;
        return this;
    }

    setDimensions({x = 0, y = 0, width = 360, height = 180} = {}) {
        this.spec.x = x;
        this.spec.y = y;
        this.spec.height = height;
        this.spec.width = width;
        return this;
    }

    setMargins(margins = {}) {
        if (!margins || typeof margins !== "object") {
            return this;
        }

        for (const key of ["left", "right", "top", "bottom"]) {
            if (margins[key] !== undefined && margins[key] !== null) {
                this.spec.margin[key] = margins[key];
            }
        }
        return this;
    }

    synthesize(syzr = new SvgSynthesizer()) {
        return syzr.synthesize(this.spec);
    }

    toJSON() {
        return JSON.parse(JSON.stringify(this.spec));
    }
}

function renderComponent(props) {
    const chart_spec = props;
    const chart = new Chart()  
        .setTitle(chart_spec.title)
        .setDimensions({width: chart_spec.width, height: chart_spec.height})
        .setMargins(chart_spec.margins);
    return chart.synthesize();
}

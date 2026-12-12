class Chart {
    constructor() {
        this.spec = new ChartSpec();
    }

    setTitle(title) {
        this.spec.title = title;
        return this;
    }

    setSize(width = 360, height = 180) {
        this.spec.width = width;
        this.spec.height = height;
        return this;
    }

    /**
     * @param {Object} dimensions 
     * @returns 
     */
    // setDimensions(dimensions) {
    //     if (!dimensions || typeof dimensions !== "object") {
    //         return this;
    //     }

    //     for (const key of ["x", "y", "width", "height"]) {
    //         if (dimensions[key] !== undefined && dimensions[key] !== null) {
    //             this.spec[key] = dimensions[key];
    //         }
    //     }
    //     return this;
    // }

    /**
     * @param {Object} margins 
     * @returns 
     */
    setMargins(margins = {}) {
        if (!margins || typeof margins !== "object") {
            return this;
        }

        for (const key of MARGINS) {
            if (margins[key] !== undefined && margins[key] !== null) {
                this.spec.margin[key] = margins[key];
            }
        }
        return this;
    }

    /**
     * @param {string} position 
     * @param {string} type 
     * @param {Object} options 
     * @returns 
     */
    configureAxis(position, type, options) {
        this.spec.axes[position] = new AxisSpec(position, type, options);
        return this;
    }

    /**
     * @param {string} name 
     * @param {number} value 
     * @param {Object} options 
     * @returns 
     */
    configureLevel(name, value, options) {
        this.spec.levels[name] = new LevelSpec(name, value, options);
        return this;
    }


    // setTitle(t)
    // setSize(w, h)
    // setType(type) -- only linechart
    // setLabels(labels)
    // addSeries(name, data, options)
    // configureAxis(axis, options)
    // configureGrid(options)
    // configureLegend(options)

    synthesize(syzr = new SvgSynthesizer()) {
        return syzr.synthesize(this.spec);
    }

    render(syzr = new SvgSynthesizer()) {
        return syzr.synthesize(this.spec);
    }


    toJSON() {
        return JSON.parse(JSON.stringify(this.spec));
    }
}
class BandScale {
    /**
     * @param {*} categories the category list the scale covers
     * @param {*} range [r0, r1] in pixels; r0 > r1 is allowed (inverted Y)
     */
    constructor(categories, range = null) {
        if (!Array.isArray(categories) || categories.length === 0) {
            throw new Error("Band axis needs at least one label");
        }

        this.type = ScaleType.BAND;
        this.domain = Object.freeze([...categories]);
        this.range = range && Object.freeze([...range]);
        Object.freeze(this);
    }

    /**
     * Returns a new scale with the same domain and the given range
     * 
     * @param {*} range
     * @returns 
     */
    withRange(range) { 
        return new BandScale(this.domain, range);
    }
    
    get bandwidth() {
        const [r0, r1] = this.range;
        return (r1 - r0) / this.domain.length;          // negative for an inverted range
    }

    /**
     * Converts a category name or index to a pixel coordinate along the axis
     * @param {*} value a category name or an index 0..n-1. Returns the CENTER of the band
     * @returns
     */
    map(value) {
        const i = typeof value === "number" ? value : this.domain.indexOf(value);
        if (!Number.isInteger(i) || i < 0 || i >= this.domain.length) {
            throw new Error(`Unknown category: ${value}`);
        }
        return this.range[0] + (i + 0.5) * this.bandwidth;
    }

    // Edges of one band, for zones and band fills
    extent(value) { /* [start, end] in pixels */ }

    /**
     * Returns the values worth labelling, with their positions and label text
     * 
     * @returns [{ value, position, label }, ...]
     */
    ticks() {
        return this.domain.map(
            (label, i) => ({ 
                value: i, 
                position: this.range ? this.map(i) : undefined, 
                label 
            })
        );
    }
}

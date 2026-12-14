/**
 * Position of a category in a list. A name that is in the list wins, so numeric names such as 2020 work;
 * otherwise an integer is taken as an index.
 *
 * @param {ReadonlyArray<*>} categories
 * @param {*} value a category name or an index 0..n-1
 * @returns {number} -1 when unknown
 */
function categoryIndex(categories, value) {
    const byName = categories.indexOf(value);
    if (byName !== -1) {
        return byName;
    }
    return Number.isInteger(value) && value >= 0 && value < categories.length ? value : -1;
}

/**
 * @implements {Scale}
 */
class BandScale {    
    /**
     * @param {Array<string|number>} categories the category list the scale covers
     * @param {[number, number]|null} [range] [r0, r1] in pixels; r0 > r1 is allowed (inverted Y)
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
     * @param {[number, number]} range [r0, r1] in pixels
     * @returns {BandScale}
     */
    withRange(range) { 
        return new BandScale(this.domain, range);
    }
    
    /**
     * @returns {number} width of one band in pixels; negative for an inverted range
     */
    get bandwidth() {
        const [r0, r1] = this.range;
        return (r1 - r0) / this.domain.length;          // negative for an inverted range
    }

    /**
     * Converts a category name or index to a pixel coordinate along the axis
     * @param {string|number} value a category name or an index 0..n-1
     * @returns {number} the CENTER of the band, in pixels
     * @throws {Error} for an unknown category or a scale without a pixel range
     */
    map(value) {
        const i = categoryIndex(this.domain, value);
        if (i === -1) {
            throw new Error(`Unknown category: ${value}`);
        }
        return this.range[0] + (i + 0.5) * this.bandwidth;
    }

    /**
     * Edges of one band, for zones and band fills
     * 
     * @param {string|number} value a category name or an index 0..n-1
     * @returns {[number, number]} [start, end] in pixels, in axis direction (start > end for an inverted range)
     */
    extent(value) {
        const i = categoryIndex(this.domain, value);
        if (i === -1) {
            throw new Error(`Unknown category: ${value}`);
        }
        return [this.range[0] + i * this.bandwidth, this.range[0] + (i + 1) * this.bandwidth];
    }

    /**
     * Returns the values worth labelling, with their positions and label text
     * 
     * @returns {Tick[]} one tick per category; value is the index, positions are undefined without a pixel range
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
/**
 * @implements {Scale}
 */
class LinearScale {
    /**
     * @param {[number, number]} domain the data interval the scale covers
     * @param {[number, number]|null} [range] [r0, r1] in pixels; r0 > r1 is allowed (inverted Y)
     */
    constructor(domain, range = null) {
        const [d0, d1] = domain;

        if (!Number.isFinite(d0) || !Number.isFinite(d1)) {
            throw new Error(`Invalid domain [${d0}, ${d1}]`);
        }

        if (d0 === d1) {
            throw new Error(`Empty domain: min and max are both ${d0}`);
        }

        this.type = ScaleType.LINEAR;
        this.domain = Object.freeze([d0, d1]);
        this.range = range && Object.freeze([...range]);
        Object.freeze(this);
    }

    /**
     * Returns a new scale with the same domain and the given range
     * 
     * @param {[number, number]} range [r0, r1] in pixels
     * @returns {LinearScale}
     */
    withRange(range) { 
        return new LinearScale(this.domain, range); 
    }

    /**
     * Converts a data value to a pixel coordinate along the axis
     * @param {number} v data value
     * @returns {number} pixel coordinate along the axis
     * @throws {Error} when the scale has no pixel range yet
     */
    map(v) {
        if (!this.range) {
            throw new Error("Scale has no range yet");
        }
        const [d0, d1] = this.domain, [r0, r1] = this.range;
        return r0 + (v - d0) * (r1 - r0) / (d1 - d0);
    }

    /**
     * Returns the values worth labelling, with their positions and label text
     *  
     * @param {number} [count=5] number of ticks to aim for; the real count is rounded to nice values
     * @returns {Tick[]} positions are undefined while the scale has no pixel range
     */
    ticks(count = 5) {
        const [lo, hi] = this.domain[0] < this.domain[1] ? this.domain : [this.domain[1], this.domain[0]];
        const step = tickStep(hi - lo, count);
        
        // EPS ("epsilon") is a tiny tolerance, 1e-9, that protects 
        // the two boundary calculations from floating-point error
        const first = Math.ceil(lo / step - EPS);
        const last  = Math.floor(hi / step + EPS);
        
        const decimals = Math.max(0, -Math.floor(Math.log10(step)));      // 0.25 -> 2, 5 -> 0, 200 -> 0
        const out = [];
       
        for (let i = first; i <= last; i++) {
            const value = Number((i * step).toFixed(decimals));              // multiply, never accumulate
            out.push({ 
                value, 
                position: this.range ? this.map(value) : undefined, 
                label: formatTick(value, step)
            });
        }
        
        return out;
    }   
}
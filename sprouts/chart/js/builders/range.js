/**
 * A shaded range along an axis: the shared part of {@link ChartBand} and {@link ChartZone}.
 * Not exported by the sprout; use one of the two subclasses.
 */
class ChartRange {
    /**
     * @param {number|string} from start of the range, in axis values (a category name or index on a band axis)
     * @param {number|string} to end of the range
     * @param {string} [color] any CSS color; the stylesheet default is used when omitted
     */
    constructor(from, to, color) {
        this.from = from;
        this.to = to;
        this.color = color;
    }

    /**
     * @param {string} color any CSS color
     * @returns {this}
     */
    setColor(color) {
        this.color = color;
        return this;
    }

    /**
     * @returns {{range: [number|string, number|string], color: (string|undefined)}} the plain entry AxisSpec stores
     */
    build() {
        return { range: [this.from, this.to], color: this.color };
    }
}

/**
 * A band: a shaded range of values on an axis, drawn behind the data. On a vertical axis it is a horizontal strip.
 *
 * @example
 * new ChartBand(5000, 7000).setColor("#16A34A")
 */
class ChartBand extends ChartRange {
}

/**
 * A zone: a shaded range on an axis, usually the horizontal one (a vertical strip, such as a season).
 * It behaves exactly like a band and differs only in its CSS class (`cl-chart-zone`).
 *
 * @example
 * new ChartZone(3, 5).setColor("#2563EB")
 */
class ChartZone extends ChartRange {
}

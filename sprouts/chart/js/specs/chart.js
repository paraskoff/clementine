const Margin = Object.freeze({
    LEFT: "left",
    RIGHT: "right",
    TOP: "top",
    BOTTOM: "bottom"
});

const MARGINS = new Set(Object.values(Margin));

/**
 * Everything the user asked for: plain configuration, no derived values. Rendering reads it and never changes it.
 */
class ChartSpec {
    /**
     * Defaults: an empty title, 360 x 180, computed margins, no axes, levels or series.
     */
    constructor() {
        this.title = "";
        this.width = 360;
        this.height = 180;
        // A side that is not set (undefined) is computed by computeLayout; an explicit number always wins, including 0
        /** @type {{left?: number, right?: number, top?: number, bottom?: number}} */
        this.margin = {};
        /** @type {Object<string, AxisSpec>} keyed by axis position */
        this.axes = {};
        /** @type {Object<string, LevelSpec>} keyed by level name */
        this.levels = {};
        /** @type {Array<SeriesSpec>} */
        this.series = [];
    }

    /**
     * @returns {{width: number, height: number}}
     */
    get size() {
        return { width: this.width, height: this.height };
    }
}

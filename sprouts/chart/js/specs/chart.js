const Margin = Object.freeze({
    LEFT: "left",
    RIGHT: "right",
    TOP: "top",
    BOTTOM: "bottom"
});

const MARGINS = new Set(Object.values(Margin));

class ChartSpec {
    constructor() {
        this.title = null;
        this.x = 0;
        this.y = 0;
        this.width = 360;
        this.height = 180;
        this.margin = {
            left: 1,
            right: 1,
            top: 1,
            bottom: 1
        };

        this.axes = {};
        this.levels = {};
    }

    /**
     * @param {AxisOrientation} orientation 
     * @returns {AxisSpec|null}
     */
    getAxis(orientation) {
        // Assuming that we have up to two axes defined
        for (let key of Object.keys(this.axes)) {
            if (this.axes[key].orientation === orientation) {
                return this.axes[key];
            }
        }
        return null;
    }
}
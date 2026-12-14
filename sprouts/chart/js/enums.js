const AxisOrientation = Object.freeze({
    X: "x",
    Y: "y"
});

const AxisPosition = Object.freeze({
    LEFT: "left",
    RIGHT: "right",
    TOP: "top",
    BOTTOM: "bottom"
});

const AXIS_POSITIONS = new Set(Object.values(AxisPosition));

const AXIS_GEOMETRY = {
    bottom: /** @type {AxisGeometry} */ { 
        along: AxisOrientation.X, edge: p => p.y + p.height, dir: +1, across: p => p.height, rotateTitle: false 
    },
    left: /** @type {AxisGeometry} */ {
        along: AxisOrientation.Y, edge: p => p.x,            dir: -1, across: p => p.width,  rotateTitle: true
    },
    right: /** @type {AxisGeometry} */ {
        along: AxisOrientation.Y, edge: p => p.x + p.width,  dir: +1, across: p => p.width,  rotateTitle: true
    },
    top: /** @type {AxisGeometry} */ {
        along: AxisOrientation.X, edge: p => p.y,            dir: -1, across: p => p.height, rotateTitle: false 
    },
};

const ScaleType = Object.freeze({
    LINEAR: "linear",
    BAND: "band"
    // TODO: "time", "log"
});

const SCALE_TYPES = new Set(Object.values(ScaleType));

const DashStyle = Object.freeze({
    SOLID: "solid",
    DASHED: "dashed",
    DOTTED: "dotted"
});

const DASH_STYLES = new Set(Object.values(DashStyle));

/**
 * @param {string} name 
 * @param {string} value 
 * @param {Set<string>} allowedSet 
 * @returns {string} the value, when it is allowed
 * @throws {TypeError} when the value is missing, not a string, or not in the set
 */
function validateEnum(name, value, allowedSet) {
    if (value === undefined || value === null || typeof value !== "string") {
        throw new TypeError(`Parameter '${name}' is required and must be a string.`);
    }
    if (!allowedSet.has(value)) {
        throw new TypeError(
            `Invalid '${name}': "${value}". Expected one of: ${[...allowedSet].join(", ")}.`
        );
    }
    return value;
}
const AxisOrientation = Object.freeze({
    X: "x",
    Y: "y"
});

const AXIS_ORIENTATIONS = new Set(Object.values(AxisOrientation));

const AxisPosition = Object.freeze({
    LEFT: "left",
    BOTTOM: "bottom"
});

const AXIS_POSITIONS = new Set(Object.values(AxisPosition));

const AxisType = Object.freeze({
    LINEAR: "linear",
    BAND: "band"
});

const AXIS_TYPES = new Set(Object.values(AxisType));
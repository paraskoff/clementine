const ScaleType = Object.freeze({
    LINEAR: "linear",
    BAND: "band"
    // TODO: "time", "log"
});

const SCALE_TYPES = new Set(Object.values(ScaleType));

const UNITS = [[1e9, "B"], [1e6, "M"], [1e3, "K"]];

const EPS = 1e-9;   // floating-point tolerance for tick indices

/**
 * @param {*} value 
 * @param {*} step 
 * @returns 
 */
function formatTick(value, step) {
    const ref = step ?? Math.abs(value);                         // what decides the style
    const [div, suffix] = UNITS.find(([d]) => ref >= d) ?? [1, ""];
    const scaled = value / div;
    let text = step === undefined
        ? String(Number(scaled.toPrecision(12)))                   // shortest accurate: 1.5, 0.3
        : scaled.toFixed(Math.max(0, -Math.floor(Math.log10(step / div))));
    
    if (Object.is(Number(text), -0)) {
        text = text.slice(1);       
    } // "-0.0" -> "0.0"
    
    return text + suffix;
}
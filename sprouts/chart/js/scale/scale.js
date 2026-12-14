/**
 * @interface
 */
class Scale {
    /**
     * @param {[number, number]} range
     * @returns {Scale}
     */
    withRange(range) {
        throw new Error("Not implemented");
    }

    /**
     * @param {number} value
     * @returns {number}
     */
    map(value) {
        throw new Error("Not implemented");
    }

    /**
     * @param {number} [count] number of ticks to aim for; ignored by scales with one tick per category
     * @returns {Tick[]}
     */
    ticks(count) {
        throw new Error("Not implemented");
    }
}

/**
 * Snaps the rough step range / count to 1, 2, 5 or 10 times a power of ten.
 * @param {number} range 
 * @param {number} count 
 * @returns {number}
 */
function tickStep(range, count = 5) {
    const roughStep = range / count;
    const power = Math.pow(10, Math.floor(Math.log10(roughStep)));
    const fraction = roughStep / power;
    const niceFraction =
        fraction <= 1 ? 1 :
        fraction <= 2 ? 2 :
        fraction <= 5 ? 5 : 10;
    return niceFraction * power;
}

/**
 * Builds a scale with a domain and no pixel range yet (use scale.withRange).
 * 
 * @param {AxisSpec} axisSpec 
 * @param {[number, number]|null} extent data extent bound to this axis, or null (no series yet)
 * @returns {Scale}
 */
function buildScale(axisSpec, extent = null) {
    switch (axisSpec.scaleType) {
        case ScaleType.LINEAR: {
            const [min, max] = resolveDomain(axisSpec.options, extent, axisSpec.position);
            return new LinearScale([min, max]);
        }
        case ScaleType.BAND: {
            return new BandScale(axisSpec.options.labels);
        }
        default:
            throw new Error(`Unsupported axis type: ${axisSpec.scaleType}`);
    }
}

/**
 * Turns "what the user wrote" plus "what the data contains" into a domain.
 * Only the explicit path exists until series do (scales.md section 8): both min and max must be numbers.
 * 
 * @param {{min?: number, max?: number}} options 
 * @param {[number, number]|null} extent 
 * @param {string} label axis position, for error messages
 * @returns {[number, number]}
 */
function resolveDomain(options, extent, label) {
    const { min, max } = options ?? {};
    if (Number.isFinite(min) && Number.isFinite(max)) {
        return [min, max];
    }
    // TODO: derive missing sides from `extent` and extend to nice ticks (scales.md section 8.1)
    throw new Error(`Axis "${label}": min and max are required until series can supply a data extent`);
}

/**
 * Formats a tick value: abbreviates with K/M/B and uses as many decimals as the step needs.
 *
 * @param {number} value
 * @param {number} [step] the tick step; without it the value alone decides the style
 * @returns {string}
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
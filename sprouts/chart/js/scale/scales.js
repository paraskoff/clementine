/**
 * @param {*} axisSpec 
 * @param {*} data 
 * @returns 
 */
function buildScale(axisSpec, data) {
    switch (axisSpec.type) {
        case AxisType.LINEAR: {
            const [min, max] = resolveDomain(axisSpec.options, data);   // §8
            return new LinearScale([min, max]);
        }
        case AxisType.BAND: {
            return new BandScale(axisSpec.options.labels);
        }
        default:
            throw new Error(`Unsupported axis type: ${axisSpec.type}`);
    }
}
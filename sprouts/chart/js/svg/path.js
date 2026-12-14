/**
 * Builds a path "d" string through the points: "M x y L x y ...".
 * A missing point (null, or a non-finite coordinate) is a gap: the line breaks there and restarts at the next point.
 * Numbers go through {@link formatNumber}, like every other numeric attribute.
 *
 * @param {Array<[number, number]|null>} points
 * @returns {string} empty when there is nothing to draw
 */
function toPath(points) {
    let d = "";
    let penDown = false;
    for (const p of points) {
        if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) {
            penDown = false;
            continue;
        }
        d += `${penDown ? "L" : "M"}${formatNumber(p[0], "path")} ${formatNumber(p[1], "path")}`;
        penDown = true;
    }
    return d;
}

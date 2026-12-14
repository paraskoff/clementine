/**
 * Z-order lives here and nowhere else: later layers are painted on top.
 * The legend slots in as one function and one entry.
 *
 * @type {Array<{name: string, render: Layer}>}
 */
const LAYERS = [
    { name: "background", render: backgroundLayer },
    { name: "plot",       render: plotLayer },
    { name: "bands",      render: bandsLayer },
    { name: "grid",       render: gridLayer },
    { name: "series",     render: seriesLayer },
    { name: "levels",     render: levelsLayer },
    { name: "axes",       render: axesLayer },
    { name: "title",      render: titleLayer },
];

class SvgSynthesizer {
    /**
     * @param {ChartSpec} spec
     * @returns {string} serialized SVG
     */
    synthesize(spec) {
        validateSpec(spec);
        const layout = computeLayout(spec);

        const groups = LAYERS.flatMap(({ name, render }) => {
            const nodes = render(spec, layout);
            return nodes.length ? [svgEl("g", { class: `cl-chart-layer-${name}` }, nodes)] : [];
        });

        return serialize(svgEl("svg", {
            viewBox: `0 0 ${layout.size.width} ${layout.size.height}`,
            role: "img",
            "aria-label": spec.title || undefined,
            class: "cl-chart-svg"
        }, groups));
    }
}

/**
 * Levels are measured on the left axis until a level can name its own axis (layout.md section 3.3).
 *
 * @param {Layout} layout
 * @returns {Scale|undefined}
 */
function levelScale(layout) {
    return layout.scales.left;
}

/**
 * A level outside the axis domain is not visible: it would be drawn in the margins, over the axis labels.
 *
 * @param {Scale} scale
 * @param {number} value
 * @returns {boolean}
 */
function levelInDomain(scale, value) {
    if (scale.type !== ScaleType.LINEAR) {
        return true;
    }
    const [d0, d1] = scale.domain;
    return value >= Math.min(d0, d1) && value <= Math.max(d0, d1);
}

/**
 * The value shown on the axis edge: a short tick and a label, formatted like the axis labels.
 *
 * @param {Layout} layout
 * @param {LevelSpec} spec
 * @param {number} y pixel position of the level
 * @returns {Array<SvgNode>} empty unless options.showValue is set
 */
function levelTickNodes(layout, spec, y) {
    if (spec.options?.showValue !== true) {
        return [];
    }

    const x = layout.plot.x;
    return [
        svgEl("line", {
            class: "cl-chart-level-tick",
            x1: x - 3,
            y1: y,
            x2: x,
            y2: y,
            stroke: spec.options.color
        }),
        svgEl("text", {
            class: "cl-chart-level-tick-label",
            x: x - 5,
            y: y + 3,
            fill: spec.options.color
        }, [formatTick(spec.value)])
    ];
}

/**
 * The line, its name, and the optional axis tick of one level.
 *
 * @param {Layout} layout
 * @param {LevelSpec} spec
 * @returns {Array<SvgNode>} empty when the level is hidden or outside the axis domain
 */
function levelNodes(layout, spec) {
    const scale = levelScale(layout);
    if (!scale || spec.options?.visible === false || !levelInDomain(scale, spec.value)) {
        return [];
    }

    const class_name = "cl-chart-level";
    const { plot } = layout;
    const y = scale.map(spec.value);

    const line = svgEl("line", {
        class: class_name,
        x1: plot.x,
        y1: y,
        x2: plot.x + plot.width,
        y2: y,
        stroke: spec.options?.color,
        "stroke-width": spec.options?.strokeSize,
        "stroke-dasharray": spec.options?.dasharray
    });
    const label = svgEl("text", {
        class: `${class_name}-text`,
        x: plot.x + 2,
        y: y - 2,
        fill: spec.options?.color
    }, [spec.name]);

    return [line, label, ...levelTickNodes(layout, spec, y)];
}

/**
 * @param {ChartSpec} spec
 * @param {Layout} layout
 * @returns {Array<SvgNode>}
 */
function levelsLayer(spec, layout) {
    return Object.values(spec.levels ?? {}).flatMap(level => levelNodes(layout, level));
}

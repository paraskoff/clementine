


function computeLayout(spec) {
  // 1. Scales with a domain but no pixel range yet. Ticks (values + labels) can already be asked.
  const scales = buildScales(spec.axes);                  // { left: LinearScale([0,100]), bottom: ... }

  // 2. How far does each visible axis reach out from the plot edge? (axis.md §5: line, ticks, labels, title)
  const extents = mapValues(visibleAxes(spec), (ax, pos) => axisExtent(ax, scales[pos], AXIS_GEOMETRY[pos]));

  // 3. Margins: an explicit user value wins; otherwise computed from content
  const margin = {
    top:    spec.margin.top    ?? (spec.title ? TITLE_BAND : DEFAULT_PAD),
    right:  spec.margin.right  ?? (extents.right  ?? DEFAULT_PAD),
    bottom: spec.margin.bottom ?? (extents.bottom != null ? extents.bottom + OUTER_PAD : DEFAULT_PAD),
    left:   spec.margin.left   ?? (extents.left   != null ? extents.left   + OUTER_PAD : DEFAULT_PAD),
  };

  // 4. Plot rectangle
  const plot = {
    x: margin.left, y: margin.top,
    width:  spec.size.width  - margin.left - margin.right,
    height: spec.size.height - margin.top  - margin.bottom,
  };
  if (plot.width <= 0 || plot.height <= 0) throw new Error("Chart is too small for its margins");

  // 5. Now the pixel ranges can be set
  for (const [pos, scale] of Object.entries(scales)) scale.setRange(rangeFor(pos, plot));  // see 2.4

  return Object.freeze({ size: spec.size, margin, plot, scales, axes: extents });
}

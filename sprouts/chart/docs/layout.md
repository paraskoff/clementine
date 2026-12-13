# Layout and layers

Companion to [chart-bugs.md](chart-bugs.md) ([A2](chart-bugs.md#a2-context-has-too-many-responsibilities), [A4](chart-bugs.md#a4-no-common-layer-interface), [A6](chart-bugs.md#a6-fixed-pixel-layout-with-no-measurement), [#8](chart-bugs.md#8-layering-will-be-wrong-once-series-exist)) and [axis.md](axis.md). The code here is a design sketch. It has not been run, and I did not re-read the current `context.js` while writing it.

## 1. Two separate questions

Rendering a chart answers two questions that the current code mixes together:

1. **Where is everything?** The size of each margin, the plot rectangle, and the mapping from data values to pixels. This is **layout**. It is computed once per render, from the spec, and then never changes.
2. **What gets drawn, and in what order?** Background, grid, series, axes, and so on. These are **layers**. Each layer reads the spec and the layout and returns elements. It decides nothing about geometry.

The rule that ties them together: **layers never compute geometry, and layout never produces output.** If a layer needs a number that isn't in the layout, the number is added to the layout.

```
normalized spec ──► layout(spec) ──► Layout (frozen) ──┐
        │                                              ▼
        └────────────────────────────► layers: (spec, layout) → elements[]
                                                       │
                                          serialize once (el/text) → SVG
```

## 2. Layout

### 2.1 What it contains

```js
Layout = {
  size:   { width, height },                    // the whole viewBox
  margin: { top, right, bottom, left },         // resolved: every side is a number
  plot:   { x, y, width, height },              // the rectangle inside the margins
  scales: { left: Scale, bottom: Scale, ... },  // keyed by axis POSITION, ranges already set
  axes:   { left: { extent }, bottom: { extent } }  // how far each axis reaches out (see axis.md §5)
}
```

It is created by `computeLayout(spec)`, returned frozen, and passed to every layer. Two details matter:

- **Scales are keyed by position** (`left`, `bottom`, later `right`, `top`), not by orientation. A series says which axes it uses (`series.axes = { x: "bottom", y: "right" }`) and looks them up by name. Today's `getAxis(orientation)` returns the first match, so a second Y axis would be invisible.
- **Scales already have their pixel range.** A layer only calls `layout.scales.left.map(v)`. It never needs the plot rectangle just to convert a value.

### 2.2 How it is computed

The steps have an order, and the order solves a circular dependency:

```
margins need label sizes → label sizes need ticks → ticks need the scale → pixel range needs the plot → plot needs margins
```

The loop breaks because **ticks depend on the domain, not on the pixel range**. Nice ticks come from `min`, `max` and the requested count only. So:

```js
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
```

### 2.3 Worked example

Spec: 360 × 180, no explicit margins, a title, a left axis with title, a bottom axis with title. Constants: `TICK_LEN 4, LABEL_GAP 3, TITLE_GAP 4, LABEL_H 9, TITLE_H 10, OUTER_PAD 2, TITLE_BAND 24, DEFAULT_PAD 12`.

| Side | Source | Value |
|------|--------|-------|
| top | chart title present | 24 |
| right | no right axis | 12 |
| bottom | extent `4 + 3 + 9 + 4 + 10 = 30`, plus `OUTER_PAD` | 32 |
| left | extent `4 + 3 + 16 + 4 + 10 = 37` (longest label "100" ≈ 16 px), plus `OUTER_PAD` | 39 |

Then `plot = { x: 39, y: 24, width: 360 - 39 - 12 = 309, height: 180 - 24 - 32 = 124 }`. If the user sets `margin.left: 42`, the left margin is 42 and the plot is 3 px narrower. If they set `margin.left: 10`, they get 10 and the title is clipped, which is their explicit choice. The old code ignored this value.

Compare with today: the numbers 32 and 42 are hardcoded in `context.js` and override the user. Here they are the *result* of a computation, and a longer label such as "1,000,000" widens the left margin automatically.

### 2.4 Pixel ranges per position

The range depends on the axis direction, and that is a table lookup, like the axis geometry:

```
bottom / top:  [plot.x, plot.x + plot.width]                    (left to right)
left / right:  [plot.y + plot.height, plot.y]                   (inverted: larger values are higher up)
```

The inversion for vertical axes lives in this one place. Layers never flip y by hand.

### 2.5 Measuring text

An SVG string cannot measure text, so `estimateTextWidth(label)` is `label.length * CHAR_W` with `CHAR_W` about 0.55 × the font size. That is rough but sufficient: it only has to be a bit generous, and the user can override the margin. Keep it in one function, so replacing it with a real measurement (canvas `measureText`) later changes one place. This is the "measurement" part of A6.

## 3. Layers

### 3.1 The interface

```js
// a layer is a plain function: no state, no class
type Layer = (spec, layout) => Element[]
```

where `Element` is what `el(tag, attrs, children)` returns (see [A3](chart-bugs.md#a3-string-concatenation-is-the-only-intermediate-form)). A layer that has nothing to draw returns `[]`. That is how `visible: false`, "no levels defined" and "no title" are handled: the layer returns empty, with no special cases in the synthesizer.

The synthesizer becomes small:

```js
const LAYERS = [
  backgroundLayer,   // 1  frame rectangle
  plotLayer,         // 2  plot-area fill
  bandsLayer,        // 3  Y bands and X zones: colored areas behind the data
  gridLayer,         // 4  gridlines (via renderAxisGrid)
  seriesLayer,       // 5  lines and points, clipped to the plot
  levelsLayer,       // 6  reference lines with labels, above the data
  axesLayer,         // 7  axis lines, ticks, labels, titles (via renderAxis)
  titleLayer,        // 8  chart title
  legendLayer,       // 9  when it exists
];

function synthesize(spec) {
  const layout = computeLayout(spec);
  const children = LAYERS.flatMap(layer => {
    const els = layer(spec, layout);
    return els.length ? [el("g", { class: layer.cssClass }, els)] : [];
  });
  return serialize(el("svg", { viewBox: `0 0 ${layout.size.width} ${layout.size.height}`, role: "img" }, [title/desc, ...children]));
}
```

Each layer is wrapped in its own `<g class="cl-chart-layer-grid">`, and that group is where the layer's CSS file hooks in (see [A10](chart-bugs.md#a10-css-organization)). The z-order is just array order, and you can read the whole stack in one place.

### 3.2 Why this order

SVG paints in document order, later elements on top. So each position is an answer to "what must be able to cover what":

| # | Layer | Reason for its position |
|---|-------|-------------------------|
| 1–2 | background, plot | The base; everything else is drawn over it |
| 3 | bands, zones | Translucent color areas must not hide the data, so they go below it |
| 4 | grid | Reference lines should be behind the data but above the bands |
| 5 | series | The main content. Clipped to the plot rectangle so lines cannot spill into the margins |
| 6 | levels | Thresholds are read against the data, so they are drawn above it |
| 7 | axes | Drawn after the series so the axis line and ticks are never covered by a thick line at the edge |
| 8–9 | title, legend | Annotations outside the plot |

This corrects [#8](chart-bugs.md#8-layering-will-be-wrong-once-series-exist): today the axis emits its own gridlines in the middle of the axis output, so there is no position between "grid" and "axes" for the series to go. With grid and axes as two separate layers, there is.

### 3.3 What each layer reads

Layers are independent: none calls another, and none reads another's output. The only shared input is the layout.

| Layer | From the spec | From the layout |
|-------|---------------|-----------------|
| background | `size`, option colors | `size` |
| plot | n/a | `plot` |
| bands / zones | band list (value range, color) | `scales[y|x]`, `plot` |
| grid | which axes have `grid` on | `scales`, `plot`, axis geometry |
| series | series data, color, `axes` binding | `scales[series.axes.x]`, `scales[series.axes.y]`, `plot` (for the clip) |
| levels | level value, label, style, axis binding | `scales`, `plot` |
| axes | axis options (title, units, `visible`) | `scales`, `plot`, `axes[pos].extent` |
| title | `title` | `size`, `margin.top` |

The series layer is the clearest illustration. It never writes `plot.height - ...`. It does this:

```js
function seriesLayer(spec, layout) {
  const clip = el("clipPath", { id: "cl-plot-clip" }, [el("rect", layout.plot)]);
  const lines = spec.series.map((s, i) => {
    const sx = layout.scales[s.axes.x], sy = layout.scales[s.axes.y];
    const pts = s.data.map(d => [sx.map(d.x), sy.map(d.y)]);
    return el("path", { class: "cl-chart-series-line", d: toPath(pts), style: `--series-color: ${s.color}`, "data-series": i });
  });
  return spec.series.length ? [clip, el("g", { "clip-path": "url(#cl-plot-clip)" }, lines)] : [];
}
```

Pixel coordinates, inversion and clipping come from the layout; the layer only walks the data.

### 3.4 Layers are functions, and why

- `Axis` and `Level` hold no state and are created per call (`new Axis()`). A class adds nothing there, so plain functions fit.
- A function that takes `(spec, layout)` is trivially testable: build a spec, call `computeLayout`, call the layer, and assert on the returned elements. No SVG parsing, no DOM.
- Adding a layer is "write one function, put it in `LAYERS`". Removing one is the reverse.

## 4. Where the spec comes in: normalization

Layers should not write `spec.axes?.left?.options?.visible ?? true`. They get a **normalized spec**, in which the defaults have been applied and the values checked, so every field they read exists. This is [A5](chart-bugs.md#a5-two-configuration-paths-and-scattered-defaults). Both the fluent builder and `Chart.fromProps` end in the same `normalize(spec)` call:

```
builder / props ─► normalize + validate ─► spec (complete) ─► computeLayout ─► layers
```

Then `computeLayout` can assume, for example, that every axis has a `min < max` domain and every series refers to an axis that exists. The checks that belong to [#6](chart-bugs.md#6-missing-or-invalid-input-fails-confusingly) happen once, in `normalize`, with clear messages, and not as `NaN` in the SVG.

## 5. Rules that keep this working

1. **Layout is computed once, frozen, and passed down.** Nothing mutates it during rendering.
2. **Layers do not compute geometry.** If you want `plot.height * 0.1` in a layer, it probably belongs in the layout.
3. **Layers do not call each other.** Shared helpers (`at()`, `el()`, `formatTick()`) are fine; shared output is not.
4. **Z-order exists in one place:** the `LAYERS` array.
5. **A layer returns `[]` instead of being skipped by the caller.** The synthesizer has no `if (spec.levels)` checks.
6. **Constants have names and live in one file** (`TICK_LEN`, `LABEL_GAP`, `OUTER_PAD`, ...). Layout and axis rendering both import them. That is how the title always fits the margin that was reserved for it.
7. **Scales are looked up by axis position,** and every series, level and band names the axes it uses.

## 6. How this maps to the findings

| Finding | What fixes it here |
|---------|--------------------|
| [#7](chart-bugs.md#7-visible-is-only-partly-honored) margins overridden | Margins computed in one function; explicit user values win |
| [#8](chart-bugs.md#8-layering-will-be-wrong-once-series-exist) layer order | `LAYERS` array; grid and axes are separate layers |
| [#9](chart-bugs.md#9-positioning-errors) Y title position | Title centered on `plot`, which comes from the layout |
| [A2](chart-bugs.md#a2-context-has-too-many-responsibilities) Context does too much | `computeLayout` produces data; layers only consume it |
| [A4](chart-bugs.md#a4-no-common-layer-interface) common interface | `(spec, layout) => Element[]` |
| [A6](chart-bugs.md#a6-fixed-pixel-layout-with-no-measurement) fixed pixels | Named constants plus `estimateTextWidth`, used only by layout and `axisExtent` |

## 7. Suggested way to get there from the current code

1. Introduce `computeLayout(spec)` returning the object above, with `Context`'s current numbers (including 32/42) so output does not change. Make the renderers read from it.
2. Change the margin step to "explicit wins, otherwise computed" and add `axisExtent`.
3. Move scale construction into the layout and key scales by position.
4. Convert `Axis` and `Level` into layer functions, split the axis into `axesLayer` and `gridLayer`, and introduce the `LAYERS` array.
5. Add series, bands and zones as new layers. Each one is a function and one entry in the array.

Steps 1 and 4 are mechanical refactors with no visible change, so a golden-SVG test taken before step 1 will catch mistakes.

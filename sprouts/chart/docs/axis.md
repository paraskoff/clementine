# Axis placement: how the geometry table works

Companion to [chart-bugs.md](chart-bugs.md), section [A9](chart-bugs.md#a9-axis-renderer-is-duplicated-per-orientation). This note explains how the axis line, ticks, tick labels, title and gridlines get their coordinates from the one-table design, with numbers.

## 1. The idea in one paragraph

Every axis is a straight line lying on one edge of the plot rectangle. Everything drawn for it is described by two numbers:

- **along**: the position along the axis (an x for a bottom axis, a y for a left axis). It comes from the scale: `scale.map(tickValue)`.
- **away**: the distance from the axis line, measured outward from the plot (so ticks, labels and the title all have an `away` value that grows as they move farther from the plot).

The renderer never writes "x = …, y = …" itself. It decides `along` and `away`, and one helper `at()` converts the pair to real `{x, y}` using the geometry row for that axis position. Orientation differences live in the table, not in the code.

```
          plot
   ┌──────────────────┐
   │                  │
   │                  │         bottom axis: along = x, away = +y (down)
   └──────────────────┘ ← edge  left axis:   along = y, away = -x (left)
     │ tick  (away 0 → TICK_LEN)
     │ label (away TICK_LEN + LABEL_GAP)
     │ title (away past the labels)
```

## 2. The table

```js
const AXIS_GEOMETRY = {
  bottom: { along: "x", edge: p => p.y + p.height, dir: +1, across: p => p.height, rotateTitle: false },
  left:   { along: "y", edge: p => p.x,            dir: -1, across: p => p.width,  rotateTitle: true  },
  // right: { along: "y", edge: p => p.x + p.width,  dir: +1, across: p => p.width,  rotateTitle: true  },
  // top:   { along: "x", edge: p => p.y,            dir: -1, across: p => p.height, rotateTitle: false },
};
```

| Field | Meaning |
|-------|---------|
| `along` | Which coordinate the scale controls. `"x"` means tick positions are x values. |
| `edge(plot)` | The fixed value of the *other* coordinate: where the axis line sits. Bottom: the plot's bottom y. Left: the plot's left x. |
| `dir` | Sign of "outward" on that other coordinate. Down is `+1` in SVG (y grows downward), left is `-1` (x grows rightward). |
| `across(plot)` | Plot size perpendicular to the axis. Only the grid needs it (section 6). Added to the table in the sketch in chart-bugs.md. |
| `rotateTitle` | Vertical axes rotate the title by -90°. |

The conversion helper:

```js
const at = (plot, g, along, away) =>
  g.along === "x"
    ? { x: along,                        y: g.edge(plot) + g.dir * away }
    : { x: g.edge(plot) + g.dir * away,  y: along };
```

Reading it: `along` goes straight into the coordinate the scale controls. `away` is multiplied by `dir` and added to the edge, so the same positive number means "down" for a bottom axis and "left" for a left axis.

## 3. Worked example

Chart 360 × 180, margins `top 24, right 12, bottom 32, left 42`.

```
plot = { x: 42, y: 24, width: 306, height: 124 }
bottom edge y = 24 + 124 = 148
left edge   x = 42
```

Scales (they live in the layout object, see A2). Note the Y range is inverted because SVG y grows downward:

```
x scale: domain [0, 4]    → range [42, 348]    ticks 0..4   → 42, 118.5, 195, 271.5, 348
y scale: domain [0, 100]  → range [148, 24]    ticks 0..100 → 148, 117, 86, 55, 24   (step 25)
```

Constants (named, in one place; A6):

```
TICK_LEN = 4    LABEL_GAP = 3    TITLE_GAP = 4    LABEL_H = 9 (font size)    TITLE_H = 10
```

### Bottom axis (`along = "x"`, `edge = 148`, `dir = +1`)

| Part | along | away | Result | Text attributes |
|------|-------|------|--------|-----------------|
| Axis line | `plot.x` → `plot.x + plot.width` | 0 | `(42,148) → (348,148)` | n/a |
| Tick at 195 | 195 | 0 → 4 | `(195,148) → (195,152)` | n/a |
| Tick label "2" | 195 | 4 + 3 = 7 | `(195,155)` | `text-anchor: middle`, `dominant-baseline: hanging` |
| Title | `plot.x + plot.width/2` = 195 | 4 + 3 + 9 + 4 = 20 | `(195,168)` | `middle`, `hanging` |

`hanging` means the `y` is the top of the text, so a label placed at `away = 7` hangs below the tick. The title's 10 px height ends at 178, inside the 180 px canvas.

### Left axis (`along = "y"`, `edge = 42`, `dir = -1`)

| Part | along | away | Result | Text attributes |
|------|-------|------|--------|-----------------|
| Axis line | `plot.y` → `plot.y + plot.height` | 0 | `(42,24) → (42,148)` | n/a |
| Tick at 86 | 86 | 0 → 4 | `(42,86) → (38,86)` | n/a |
| Tick label "50" | 86 | 7 | `(35,86)` | `text-anchor: end`, `dominant-baseline: middle` |
| Title | `plot.y + plot.height/2` = 86 | 4 + 3 + maxLabelWidth + 4 = 27 (for "100", about 16 px wide) | `(15,86)`, `rotate(-90 15 86)` | `middle` |

`text-anchor: end` makes the label's right edge touch x = 35, so the text grows leftward away from the tick, and `middle` centers it on the tick's y.

The rotated title has one subtlety. After `rotate(-90)` the text's "up" direction points left, so the glyphs extend to the *left* of the anchor point (here x = 5…15). That means the title's `away` is its **baseline**, and the default alphabetic baseline is right. The bottom title uses `hanging` because its `away` is the **top** of the text. This difference is why the CSS has `.cl-chart-axis--bottom .cl-chart-axis-title { dominant-baseline: hanging }` and nothing for left.

## 4. The code, using only `at()`

```js
function axisLine(ctx, g) {
  const p = ctx.plot, a = g.along === "x" ? p.x : p.y, len = g.along === "x" ? p.width : p.height;
  const s = at(p, g, a, 0), e = at(p, g, a + len, 0);
  return el("line", { class: "cl-chart-axis-line", x1: s.x, y1: s.y, x2: e.x, y2: e.y });
}

function axisTicks(ctx, scale, g, position) {
  return scale.ticks().flatMap(({ position: along, label }) => {
    const a = at(ctx.plot, g, along, 0);
    const b = at(ctx.plot, g, along, TICK_LEN);
    const t = at(ctx.plot, g, along, TICK_LEN + LABEL_GAP);
    return [
      el("line", { class: "cl-chart-axis-tick", x1: a.x, y1: a.y, x2: b.x, y2: b.y }),
      el("text", { class: `cl-chart-axis-label`, x: t.x, y: t.y }, text(label)),
    ];
  });
}

function axisTitle(ctx, spec, g, away) {
  const p = ctx.plot;
  const mid = g.along === "x" ? p.x + p.width / 2 : p.y + p.height / 2;
  const t = at(p, g, mid, away);
  return el("text", {
    class: "cl-chart-axis-title", x: t.x, y: t.y,
    transform: g.rotateTitle ? `rotate(-90 ${t.x} ${t.y})` : undefined,   // el() skips undefined attrs
  }, text(titleWithUnits(spec)));
}
```

Nothing here knows whether the axis is horizontal or vertical. Adding `right` or `top` is a new table row plus the two CSS selector lines for text alignment.

## 5. Where `away` for the title comes from, and why margins need it too

The title sits beyond the tick labels, so its `away` depends on how big the labels are:

```
bottom: TICK_LEN + LABEL_GAP + LABEL_H            + TITLE_GAP   (label height is the font size)
left:   TICK_LEN + LABEL_GAP + maxLabelWidth      + TITLE_GAP   (width estimated from the longest label)
```

The layout step needs the same number in reverse: the margin on that side must be at least `away + TITLE_H`. So put it in one function and use it twice:

```js
// distance from the axis line to the far edge of the title
function axisExtent(spec, scale, g) {
  const labels = scale.ticks().map(t => t.label);
  const labelSpan = g.along === "x" ? LABEL_H : Math.max(0, ...labels.map(estimateTextWidth));
  const titleAway = TICK_LEN + LABEL_GAP + labelSpan + TITLE_GAP;
  return spec.title ? titleAway + TITLE_H : TICK_LEN + LABEL_GAP + labelSpan;
}
```

- **Layout** (A2/A6) uses `axisExtent` to compute `margin.left`/`margin.bottom` (an explicit user margin wins, otherwise this value is used; see [layout.md](layout.md)). This replaces the hardcoded 32/42.
- **Render** uses `titleAway = axisExtent(...) - TITLE_H`, so the title is guaranteed to fit inside the margin that was reserved for it.

There is a circularity to be aware of: tick labels depend on the scale, the scale range depends on the plot rect, and the plot rect depends on the margins, which depend on label widths. Break it by generating labels from the *domain* (nice ticks do not depend on the range, only on `min`, `max` and the requested count). Pixel positions are computed afterwards.

## 6. Gridlines reuse the same helper

A gridline is a tick that is as long as the plot is deep. It starts on the axis edge (`away = 0`) and ends on the opposite edge, which is `away = -across(plot)`: negative because it goes back through the plot, away from the outward direction.

```js
function axisGrid(ctx, scale, g) {
  const span = -g.across(ctx.plot);
  return scale.ticks().map(({ position: along }) => {
    const a = at(ctx.plot, g, along, 0), b = at(ctx.plot, g, along, span);
    return el("line", { class: `cl-chart-grid-line`, x1: a.x, y1: a.y, x2: b.x, y2: b.y });
  });
}
```

Check with the example:

- bottom, tick x = 195: `(195, 148)` → `away = -124` → `y = 148 + 1·(-124) = 24` → `(195, 24)`. Reaches the top edge of the plot.
- left, tick y = 86: `(42, 86)` → `away = -306` → `x = 42 + (-1)(-306) = 348` → `(348, 86)`. Reaches the right edge.

Because it is a separate function, the grid layer calls it at its own z-order (below the series) and the axes layer never draws it.

## 7. Band (categorical) axes

The geometry is unchanged. Only the scale differs: with `n` categories the tick `position` is the center of each band, which is `map(i + 0.5)` over domain `[0, n]`, and the label is the category name. `axisTicks` receives `{position, label}` either way, which is why A9 depends on A1: if ticks still came from `AxisSpec` with a label offset, `axisTicks` would need an `if (band)` branch and the "one algorithm for every axis" claim would not hold.

## 8. Summary of who decides what

| Question | Decided by |
|----------|-----------|
| Where on the axis is this tick? (`along`) | The scale (`scale.ticks()`, `scale.map`) |
| Where is the axis line, and which way is outward? | The geometry table (`edge`, `dir`) |
| How far from the line is the tick, label, title? (`away`) | Named constants plus `axisExtent` (label size) |
| Final `{x, y}` | `at()` |
| Text alignment and baseline | CSS per position (`.cl-chart-axis--left …`), or `anchor`/`baseline` fields in the table |
| How big the margin must be | `axisExtent`, the same function the title placement uses |

## 9. The `Axis` object: what it is, and how it connects to Scales, Layout and Context

### 9.1 Short answers

| Question | Answer |
|----------|--------|
| One class for band and one for linear? | **No.** The only thing that differs between a band and a linear axis is how ticks are produced, and that already lives in the scale (`LinearScale.ticks()` vs `BandScale.ticks()`, see [scales.md](scales.md) §3, §6). `Axis` calls `scale.ticks()` and does not look at `scale.type`. Polymorphism sits in the scale, so an `Axis` subclass would only duplicate it. |
| One class per orientation (`XAxis`/`YAxis`)? | **No**, for the same reason: orientation differences are table rows (`AXIS_GEOMETRY`, §2). |
| Then what is `Axis`? | A thin, immutable object that **binds four things**: the axis spec (what the user asked for), its scale (domain and pixel range), its geometry row (which edge, which direction) and the plot rectangle. It exposes `extent` and the four renderers. It has no mutable state and no inheritance. |
| Does it need to be a class at all? | No. Plain functions taking `(spec, scale, g, plot)` work, and that is what §4 shows. A class is just a way to stop passing the same four arguments to every function. Either is fine, but do not subclass. |

If a new axis type later needs a different look (time axis with multi-level labels, say), first try to express it through the scale's `ticks()` output (more fields on a tick, such as `{position, label, major}`). Only add a branch in `Axis` when the *drawing* differs, never because the *type* differs.

### 9.2 The shape

```js
class Axis {
  // spec:     normalized AxisSpec { position, title, units, visible, ... }; configuration only (A1)
  // scale:    a scale that ALREADY has its pixel range (scale.withRange(...))
  // geometry: AXIS_GEOMETRY[spec.position]
  // plot:     layout.plot
  constructor({ spec, scale, geometry, plot }) {
    Object.assign(this, { spec, scale, g: geometry, plot });
    Object.freeze(this);
  }

  get position() { return this.spec.position; }
  get visible()  { return this.spec.visible !== false; }

  // position -> {x, y}: §2, with plot and geometry already bound
  at(along, away) { return at(this.plot, this.g, along, away); }

  // distance from the axis line to the far edge of its title (§5); same number the layout used for the margin
  get extent() { return axisExtent(this.spec, this.scale, this.g); }

  // each returns Element[]; [] when there is nothing to draw
  line()  { return this.visible ? [axisLine(this)]  : []; }
  ticks() { return this.visible ? axisTicks(this)   : []; }
  title() { return this.visible && this.spec.title ? [axisTitle(this)] : []; }
  grid()  { return this.spec.grid ? axisGrid(this) : [];  }   // note: not gated by `visible` if you want grid without axis; decide once, here

  render() { return [...this.line(), ...this.ticks(), ...this.title()]; }
}
```

The functions from §4 and §6 change only in their first parameter: `axisTicks(axis)` reads `axis.scale.ticks()`, `axis.at(...)`, `axis.position` for the CSS class. The `grid()` flag and the `visible` flag are decided in these methods and nowhere else, which is the fix for [#7](chart-bugs.md#7-visible-is-only-partly-honored).

What it deliberately does **not** do:

- It does not create its scale. The scale is built from the spec in `computeLayout` ([scales.md](scales.md) §7).
- It does not know about other axes, series or levels.
- It does not compute margins. It only *reports* `extent`; the layout turns that into margins.

### 9.3 Where it sits: spec, scale, axis, layout, layers

```
AxisSpec  (config)          "bottom axis, linear, 0..4, title 'Time'"
   │ buildScales
   ▼
Scale     (data ↔ pixels)   LinearScale | BandScale, domain only
   │ axisExtent(spec, scale, g)  ← needs ticks (domain only) → margins → plot
   ▼
Layout.plot, then scale.withRange(rangeFor(pos, plot))
   │ new Axis({ spec, scale: ranged, geometry, plot })
   ▼
Layout.axes[position] = Axis    ← frozen layout holds both scales and axes
   │
   ├── gridLayer:    layout.axes → axis.grid()
   ├── axesLayer:    layout.axes → axis.render()
   └── seriesLayer / levelsLayer / bandsLayer: layout.scales[pos].map(v)   (no Axis involved)
```

Two points:

1. **`Axis` is created after the range is known**, because scales are immutable (`withRange` returns a new one). Before that, the layout only needs the pure function `axisExtent(spec, domainScale, g)`. This is why `axisExtent` stays a free function, and `Axis.extent` just calls it.
2. **Series do not use `Axis`.** They need `scale.map` only. Both the axis and the series receive *the same ranged scale object*, which is what guarantees a tick and a data point at the same value land on the same pixel.

Sketch of the relevant part of `computeLayout` (extends [layout.md](layout.md) §2.2):

```js
const domainScales = buildScales(spec.axes);                       // by position, no range yet
const extents = mapValues(visibleAxes(spec), (ax, pos) =>
  axisExtent(ax, domainScales[pos], AXIS_GEOMETRY[pos]));
// ... margins, plot (unchanged) ...
const scales = mapValues(domainScales, (s, pos) => s.withRange(rangeFor(pos, plot)));
const axes   = mapValues(spec.axes, (ax, pos) =>
  new Axis({ spec: ax, scale: scales[pos], geometry: AXIS_GEOMETRY[pos], plot }));
return Object.freeze({ size, margin, plot, scales, axes });
```

`layout.axes` replaces the `{ extent }` record shown in layout.md §2.1, since `axis.extent` carries it.

### 9.4 And `Context`?

[A2](chart-bugs.md#a2-context-has-too-many-responsibilities) says the current `Context` mixes scale construction, range setup, margin math and lookup (`getAxis(orientation)`). In this design **`Context` stops being the home of axis logic**:

| Today in `Context` | Goes to |
|--------------------|---------|
| `configureScale` (linear and band branches) | `buildScales` + `scale.withRange` |
| margin and plot rectangle | `computeLayout` |
| `getAxis(orientation)` returning the first match | `layout.axes[position]` / `layout.scales[position]` |
| hardcoded 32/42 | `axisExtent` |

What remains is the frozen `Layout` value, passed to layers. If the name `Context` is kept for backward compatibility, it can be a thin wrapper over `Layout`, but an `Axis` must never hold a reference to a mutable context: it receives the `plot` rectangle and its own scale, nothing else. That keeps `Axis` testable alone: construct it with a made-up plot and a `LinearScale`, check the produced elements, no chart needed.

### 9.5 Where band and linear axes really do differ

Four places, none of which need a subclass:

| Difference | Handled by |
|------------|------------|
| Tick positions and labels (nice numbers vs one per category) | `scale.ticks()` |
| Number formatting vs category text | the scale's tick `label` (`formatTick` in linear, the name itself in band) |
| Label width for the margin | `axisExtent` uses the labels the scale returned, so long category names widen the margin the same way long numbers do |
| Gridlines at band *boundaries* rather than centers | Open. Today `axisGrid` draws at tick positions, i.e. through band centers, which looks wrong for bar charts. If needed, add an optional `scale.gridTicks()` (linear: same as `ticks()`; band: edges via the band-edge helper in scales.md §6) and have `axisGrid` call it. Still no subclass. |

Likewise, overlap handling for long category labels (skipping every second one, rotating) is a rendering concern. It would be one function used by `axisTicks`, driven by `bandwidth` and `estimateTextWidth`, and equally useful for dense linear ticks.

### 9.6 Tests this enables

- `Axis` with a fixed plot and a stub scale `{ ticks: () => [{position: 10, label: "a"}], ... }` produces the expected `x1/y1/x2/y2` for bottom and left (the numbers in §3 are the test vectors).
- The same `Axis` with `LinearScale` and `BandScale` produces the same element structure; only counts and texts differ.
- `axis.extent` equals the margin the layout reserved for that side minus `OUTER_PAD`.

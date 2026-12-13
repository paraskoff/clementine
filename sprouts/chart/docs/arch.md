# Chart architecture overview

The map for the other notes: [chart-bugs.md](chart-bugs.md) (findings), [axis.md](axis.md) (axis geometry), [layout.md](layout.md) (layout and layers), [helper.md](helper.md) (`svgEl`). This note shows how the pieces fit and where `Context` and `Layout` belong. It describes the target. Sections marked **today** are based on reading `context.js`, `svg.js`, `scale.js` and `chart.js`.

## 1. One-page picture

```
 ┌─────────────────────────────  INPUT  ─────────────────────────────┐
 │  fluent builder (Chart.setTitle, configureAxis, ...)               │
 │  declarative props (Chart.fromProps)                               │
 └───────────────┬────────────────────────────────────────────────────┘
                 ▼
        normalize + validate            defaults applied once, clear errors   (A5, #6)
                 ▼
 ┌──────────────────────────────  SPEC  ─────────────────────────────┐
 │  ChartSpec: plain, serializable data. Configuration only.          │
 │  size, margin, title, axes{}, series[], levels{}, bands, zones     │
 └───────────────┬────────────────────────────────────────────────────┘
                 ▼
        computeLayout(spec)             geometry, computed once, frozen       (A2, A6)
                 ▼
 ┌─────────────────────────────  LAYOUT  ────────────────────────────┐
 │  { size, margin, plot, scales{by axis position}, axes{extent} }    │
 └───────────────┬────────────────────────────────────────────────────┘
                 ▼
        layers: (spec, layout) → nodes   ordered list, one function each      (A4, #8)
                 ▼
 ┌─────────────────────────────  NODES  ─────────────────────────────┐
 │  svgEl(tag, attrs, children): plain {tag, attrs, children}         │
 └───────────────┬────────────────────────────────────────────────────┘
                 ▼
        serialize(root)                 the only place that escapes and quotes (A3)
                 ▼
          SVG string  (later: toDom(root) → SVG element)
```

Each arrow is a one-way, pure transformation. Data flows down and nothing reaches back up: renderers do not change the spec, and layers do not change the layout.

## 2. The stages and what each owns

| Stage | Owns | Does not do | Doc |
|-------|------|-------------|-----|
| **Facade** (`Chart`) | The public API: fluent methods, `fromProps`, `render()`, `toJSON()` | Geometry, drawing | A5, #2, #13 |
| **Normalize** | Defaults, type and range checks, enum validation, one error format | Anything that needs pixels | A5, #6 |
| **Spec** (`ChartSpec`, `AxisSpec`, `LevelSpec`, `SeriesSpec`) | What the user asked for | Derived values: ticks, scales, margins | A1 |
| **Scales** (`LinearScale`, `BandScale`, later `TimeScale`) | Domain, range, `map(v)`, `ticks(n)` returning `{value, position, label}` | Drawing, knowing the plot rectangle (they are given a range) | A1, #5 |
| **Layout** (`computeLayout`) | Margins, plot rectangle, scales with their pixel range, axis extents, named layout constants | Producing elements | A2, A6, layout.md |
| **Layers** | What to draw and in which order, using `layout` for every coordinate | Computing margins or scales, calling each other | A4, #8, layout.md |
| **Element helper** (`svgEl`, `serialize`) | Quoting, escaping, rounding, refusing `NaN` | Knowing anything about charts | A3, helper.md |
| **Synthesizer** (`SvgSynthesizer`) | The pipeline: layout, the `LAYERS` list, serialize | Any drawing logic | A4 |
| **CSS** | Appearance per layer, tokens, theming | Positions | A8, A10 |

## 3. Where `Context` and `Layout` fit

**Short answer: `Layout` is what `Context` should become.** `Context` is the first, mixed-up version of the same idea. The split below is the A2 recommendation, now concrete.

### 3.1 What `Context` does today

[context.js](clementine/sprouts/chart/js/context.js) has a constructor that, in one pass:

1. Computes margins from `spec.axes.*.options.visible`, with hardcoded 32/42 that override user values.
2. Computes the plot rectangle from those margins.
3. Creates `xScale` and `yScale` through `configureScale(orientation)`, asking the spec for the first axis with that orientation.
4. Keeps a reference to the whole `spec`, and the renderers use it (`ctx.spec.width`, `ctx.spec.title`, `ctx.spec.axes[...]`).

Item 4 is the one that matters. A `Context` is not just layout: it is layout plus a back door into the spec, so each renderer is free to compute geometry from spec fields (and does: the title at `y="16"`, the viewBox from `spec.x`/`spec.y`, the title band as `+ 32` in `top`).

### 3.2 What changes

| Today (`Context`) | Target | Why |
|-------------------|--------|-----|
| One class, constructor does the work | `computeLayout(spec)`: a pure function that returns a frozen object | It becomes testable on its own, and it cannot be modified during rendering |
| `ctx.spec` is available to renderers | Layers get `(spec, layout)` as two separate arguments | Geometry reads come from `layout`, configuration reads from `spec`; the split is visible at every call site |
| `margin` computed from `visible` with constants 32/42 | Computed from `axisExtent` of each visible axis; explicit user margin wins ([layout.md](layout.md) §2.2) | Fixes #7 |
| `xScale` / `yScale`, found by orientation | `scales` keyed by axis position (`left`, `bottom`, ...) | A second Y axis, and series that choose their axes |
| Scale range computed in `configureScale` from spec size and margins | Range set from `plot` by position ([layout.md](layout.md) §2.4) | One formula, no duplicate of the plot math |
| Band axis builds a `LinearScale` with domain `[0, n]` | `BandScale` with `ticks()` | Fixes ticks (A1) |
| Missing axis returns `undefined`, so `NaN` appears in output | Normalize rejects a level or series that names a missing axis; `svgEl` rejects `NaN` | #6 |

### 3.3 Concretely: how the existing code is reused

- `Context.margin`, `plot`, `xScale`, `yScale` → the same data, now `layout.margin`, `layout.plot` and `layout.scales.{bottom,left}`.
- `Context.configureScale` → split in two: building a scale from an axis spec (`buildScales`, lives next to the scales), and setting its range (`rangeFor(position, plot)`, lives in layout).
- `LinearScale.interpolate(v)` → `map(v)` (rename; keep `interpolate` as an alias during migration if the code is called from many places).
- `SvgSynthesizer.synthesize` → creates the layout, loops over `LAYERS`, serializes.

So the migration path is incremental: first make `Context` a plain function result with the *same numbers*, then change the numbers ([layout.md §7](layout.md)).

### 3.4 Dependency rule

```
spec  ◄── normalize ◄── builder / props
  │
  ▼
scales (domain only) ──► layout ──► layers ──► nodes ──► serialize
                           ▲          │
                           └──────────┘   layers read layout
```

- `layout` may read `spec` and `scales`.
- `layers` may read `spec`, `layout` and helpers.
- `spec` and `scales` read nothing downstream. In particular, the spec must not import or call layout, scale or renderer code. This is what keeps the spec serializable and renderer-independent, the main strength noted in the review.

## 4. File map

Target names, by role ([A7](chart-bugs.md#a7-script-order-loading-and-shared-names)); today's files in parentheses. Order is the `sprout.json` script order, since everything shares one scope.

```
js/
  enums.js              (axis/enums.js)         AxisType, AxisPosition, validateEnum users
  helper.js             (specs/helper.js)       validateEnum, formatNumber, svgEl, serialize
  constants.js                                  TICK_LEN, LABEL_GAP, OUTER_PAD, ...
  scale.js              (scale.js)              LinearScale, BandScale; ticks()
  axis-spec.js          (specs/axis.js)         AxisSpec: configuration only
  level-spec.js         (specs/level.js)        LevelSpec
  series-spec.js                                SeriesSpec
  chart-spec.js         (specs/chart.js)        ChartSpec, normalize()
  layout.js             (context.js)            computeLayout, axisExtent, estimateTextWidth
  layers/
    background.js  plot.js  bands.js  grid.js  series.js  levels.js  axes.js  title.js  legend.js
  synthesizer.js        (svg.js)                LAYERS, synthesize
chart.js                                        Chart facade
css/ tokens, frame, axis, annotations, series, legend    (see A10)
```

Note that today `js/axis.js` (renderer) and `js/specs/axis.js` (spec) share a base name; the target names `axis-spec.js` and `layers/axes.js` remove that.

## 5. One render, step by step

For `new Chart().setTitle("Sales").configureAxis("left", "linear", {min:0,max:100}).configureAxis("bottom","band",{labels:["Q1","Q2"]}).render()`:

1. **Facade** records the calls on the `ChartSpec`; `render()` calls `normalize(spec)`: defaults are filled (size 360×180, `tickCount`), `min < max` and label lists are checked.
2. **`computeLayout(spec)`**
   1. builds `LinearScale([0,100])` and `BandScale(["Q1","Q2"])` (domains only);
   2. asks them for tick labels to estimate each axis's extent;
   3. resolves margins (explicit value or computed), then `plot`;
   4. sets the pixel ranges from `plot`, and freezes the result.
3. **Synthesizer** runs each layer with `(spec, layout)`: background, plot, bands, grid, series, levels, axes, title, legend. Empty layers return `[]` and are dropped. Each non-empty layer is wrapped in `<g class="cl-chart-layer-…">`.
4. **`serialize(root)`** turns the node tree into one string, escaping and quoting everything once.
5. The facade returns the string. (If the project later wants a DOM element, `toDom(root)` runs on the same tree.)

## 6. Extension points

Adding a feature should touch a small, predictable set of places:

| To add | Touch |
|--------|-------|
| A new axis position (`right`, `top`) | One row in `AXIS_GEOMETRY`, two CSS selectors, one row in `rangeFor` |
| A new scale type (time, log) | A scale class with `map`, `ticks`; one case in `buildScales`; the axis spec's `type` enum |
| A new drawable (legend, annotations) | A layer function, one entry in `LAYERS`, one CSS file |
| A new option on an existing element | The spec class, `normalize` (default + check), the layer that reads it |
| A new output format (DOM, canvas) | A new serializer over the same node tree (DOM), or a new synthesizer over the same layout (canvas) |
| A second renderer reusing the spec | Take `spec` and `computeLayout`; skip layers and serialization |

If a change needs edits in more than these places, either the boundary is wrong or something is being computed in the wrong stage.

## 7. What is intentionally left out

- **No scene graph, plugin system or event bus.** A node is three fields. Layers are an array.
- **No separate model for interactivity.** Layers emit `data-series` / `data-index` attributes; the host attaches tooltips by event delegation ([A3](chart-bugs.md#a3-string-concatenation-is-the-only-intermediate-form)). Revisit only if tooltips need chart-level state.
- **No real text measurement.** `estimateTextWidth` is a single replaceable function.
- **No animation or transitions.** The model is "render a complete SVG for a spec".

## 8. Open decisions

These affect several stages, so they are worth settling early:

1. **Canonical props shape** ([#2](chart-bugs.md#2-props-format-and-new-api-are-not-bridged)). It determines what `normalize` accepts and what `toJSON` emits.
2. **`render()` return type**: string or DOM element ([#13](chart-bugs.md#13-api-clutter)). With node trees both are cheap, but the facade must pick one as its default.
3. **Are explicit margins allowed to clip content?** The proposal says yes (the user asked for it). The alternative is a `max(user, computed)` rule, which is safer but gives the user less control.
4. **Does the sprout format need the globals?** If the build only concatenates scripts, then every top-level name in these files is a global in the host page unless the bundle wraps them ([A7](chart-bugs.md#a7-script-order-loading-and-shared-names)). I have not read the build script.

## 9. Corrections to the earlier notes

Reading `context.js` and `svg.js` for this note showed three places where the earlier sketches differ from the code:

- The sketches write `spec.size.width`. The real `ChartSpec` has `spec.width` and `spec.height` directly. When `normalize` is added, either keep the flat fields or group them; the layout code is the same.
- The example margins use a 24 px title band. The code reserves 32 px (`context.js`, the `top` margin). The numbers in the examples are illustrative, so use whichever value the layout constants hold.
- The viewBox is currently built as `"${spec.x} ${spec.y} ${spec.width} ${spec.height}"`. If `x` and `y` are always 0 they can be dropped; if not, the plot and layers must account for an origin offset. I did not check whether anything sets them.

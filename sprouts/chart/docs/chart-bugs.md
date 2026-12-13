# Chart sprout review: bugs, improvements and architecture

Scope: `clementine/sprouts/chart/` (`chart.js`, `chart.css`, `js/*`, `js/specs/*`).
`chart.old.js` and `props.json` are the prototype and are used as the reference only.
Findings come from reading the code; nothing was executed.

## Executive summary

The structure is sound: spec → context → synthesizer is a reasonable split, and the spec stays independent of the renderer. The implementation is an early skeleton. It draws a frame with no data, and several of the pieces that exist produce wrong output for ordinary input (ticks, dash patterns, unescaped text). The architecture is right for a first step but needs three changes before series are added: a safe element-building helper, ticks that live in scales, and a common layer interface. Doing these first means the series port does not repeat the prototype's string-building problems.

### Bugs and improvements

| # | Finding | Priority | Type | Effort |
|---|---------|----------|------|--------|
| [1](#1-no-series-rendering) | No series rendering | High | Missing feature | L |
| [2](#2-props-format-and-new-api-are-not-bridged) | Props format and new API are not bridged | High | Design | M |
| [3](#3-text-is-not-escaped) | Text is not escaped (markup injection) | High | Bug / security | S |
| [4](#4-attribute-values-are-unquoted) | Attribute values are unquoted (dash pattern broken) | High | Bug | S |
| [5](#5-tick-generation-is-wrong) | Tick generation is wrong (duplicates, rounding) | High | Bug | M |
| [6](#6-missing-or-invalid-input-fails-confusingly) | Missing or invalid input fails confusingly | Medium | Robustness | M |
| [7](#7-visible-is-only-partly-honored) | `visible` is only partly honored, margins overridden | Medium | Bug | S |
| [8](#8-layering-will-be-wrong-once-series-exist) | Layering will be wrong once series exist | Medium | Design | M |
| [9](#9-positioning-errors) | Positioning errors (Y title, "null" title) | Medium | Bug | S |
| [10](#10-duplicated-code) | Duplicated code and wrong number formatting | Medium | Cleanup / bug | S |
| [11](#11-accessibility) | No accessible name or description | Medium | Accessibility | S |
| [12](#12-css) | CSS: dead rules, stroke on text, no fallbacks | Low | Cleanup | S |
| [13](#13-api-clutter) | API clutter and dead code | Low | Cleanup | S |
| [14](#14-float-noise-and-tests) | Float noise, no tests | Low | Quality | M |

### Architecture

| # | Finding | Priority | Couples with | Effort |
|---|---------|----------|--------------|--------|
| [A1](#a1-specs-mix-configuration-with-derived-data) | Specs mix configuration with derived data (ticks, scale choice) | Medium | #5 | M |
| [A2](#a2-context-has-too-many-responsibilities) | Context does layout, scales and spec introspection | Medium | #7, #9 | M |
| [A3](#a3-string-concatenation-is-the-only-intermediate-form) | String concatenation is the only intermediate form | High | #3, #4, #14 | M |
| [A4](#a4-no-common-layer-interface) | No common layer interface | High | #1, #8 | M |
| [A5](#a5-two-configuration-paths-and-scattered-defaults) | Two configuration paths and scattered defaults | Medium | #2, #6 | M |
| [A6](#a6-fixed-pixel-layout-with-no-measurement) | Fixed-pixel layout with no measurement | Low | #7, #9 | L |
| [A7](#a7-script-order-loading-and-shared-names) | Script-order loading and shared file names | Low | n/a | S |
| [A8](#a8-css-classes-and-inline-attributes-compete) | CSS classes and inline attributes compete | Low | #12 | S |
| [A9](#a9-axis-renderer-is-duplicated-per-orientation) | Axis renderer is duplicated per orientation (X/Y method pairs) | Medium | #7, #8, #9, #10, #13 | M |
| [A10](#a10-css-organization) | CSS organization: split per layer, tokens, root class leaks paint | Medium | #12, A4, A8, A9 | S |

Target design and migration steps: [Recommended target architecture](#recommended-target-architecture). Suggested order of work: [Suggested order](#suggested-order).

## High importance

### 1. No series rendering
- `js/series.js` is empty, and `Chart` has no `addSeries`, line/point rendering, legend or tooltip.
- The sprout draws a frame (background, title, axes, levels) with no data.
- Port from the prototype: line path and points (`chart.old.js:190-197`), Y bands (`141-147`), X zones with labels (`129-139`), `options.grid` handling (`169-171`).
- Why: this is the core purpose of the component.

### 2. Props format and new API are not bridged
- Prototype format: axis options at the top level of the axis (`axes.left.visible`), `label`, `unit`, `dashStyle`, `strokeWidth`, `at`, and `levels` as an array inside an axis.
- New code format: `axes.left.options.visible`, `title`, `units`, `dasharray`, `strokeSize`, `value`, and `levels` as a chart-level object keyed by name.
- Nothing converts props into a `Chart`, and `toJSON()` does not produce either shape.
- Decide the canonical shape, then add `Chart.fromProps(props)` and make `toJSON()` round-trip with it.
- Unsupported keys from the prototype (`time` axis type, `smooth`, `legend`, `tooltip`) should throw or be documented as planned.
- Why: this is the public contract. Without it there will be two incompatible formats.

### 3. Text is not escaped
- Affected: the title (`svg.js:62`), the level name (`level.js:73`), axis titles and tick labels.
- A title like `A < B & <script>` breaks the SVG, or becomes an injection when the result is used with `innerHTML`.
- Add an `escapeXml()` helper and use it on every text node and attribute value.
- Why: cheap to fix, and it matters more once series names and data labels exist.

### 4. Attribute values are unquoted
- Examples: `stroke-dasharray=${…}`, `class=${…}`, and every coordinate attribute.
- The default dasharray `"5 3"` renders as `stroke-dasharray=5 3`, so `3` becomes a stray attribute and the dash pattern is wrong. Colors like `rgb(1, 2, 3)` break the same way.
- Quote every attribute, or build elements with a small `el(tag, attrs, children)` helper that also escapes (see [A3](#a3-string-concatenation-is-the-only-intermediate-form)).
- The prototype has the same problem throughout, plus `class"chart"` (missing `=`) at `chart.old.js:122`. Do not copy it.
- Why: real rendering bug that already affects the default level style.

### 5. Tick generation is wrong
Location: `js/specs/axis.js:97-123`.
- **Band axis, 3 labels:** `count=3`, `max=2`, so `step=0.667`. After rounding the ticks are `[0, 1, 1, 2]` plus the offset, so one label is drawn twice and there are 4 ticks for 3 labels.
- **Linear axis:** `Math.round` on every tick breaks fractional ranges. `0..1` with 4 ticks gives `0, 0, 1, 1, 1`.
- `tickCount: 0` divides by zero.
- The `count < 0 && max < 0 && min < 0` guard is meaningless with the `-1` sentinels, and `-1` is a legitimate value.
- Fix:
  - Linear: port `niceTicks` / `tickStep` from `chart.old.js:71-93`.
  - Band: use `i + 0.5` for `i < n`.
  - Return `{value, label}` objects so the `labels[t - labelsOffset]` float indexing goes away.
- Why: wrong output for ordinary inputs. The prototype already had the right approach for linear axes, so this is a regression.

## Medium importance

### 6. Missing or invalid input fails confusingly
- `configureAxis("left", "band")` and `configureLevel("x", 5)` crash on `Object.keys(undefined)` / `Object.hasOwn(undefined, …)`. Add `options = {}` defaults.
- Error messages at `specs/axis.js:88,92` use plain `"…"` strings, so users see a literal `${key}`. They need backticks.
- `min >= max` causes a division by zero in `LinearScale`, and nothing validates it.
- With no matching axis, `configureScale` returns `undefined`, so `ctx.yScale?.interpolate()` writes `y1=undefined` / `NaN` into the SVG. A level on a chart with no Y axis does this silently.
- Validate in `ChartSpec` or at the start of `synthesize()` and throw clear errors.
- Why: wrong output with no error is the hardest kind of failure to debug.

### 7. `visible` is only partly honored
- `visible: false` on an axis hides only the axis line. Ticks, labels, title and gridlines still draw (`axis.js:215-230`).
- `LevelSpec.options.visible` is never read.
- A visible axis overrides user margins with hardcoded 32/42 (`context.js:6-8`), so `margin.left: 32` is ignored.
- Return early when `visible` is false. Treat 32/42 as defaults for an auto-margin computed from label widths (the TODO in the prototype), not as overrides.
- Why: the options promise behavior the code does not deliver.

### 8. Layering will be wrong once series exist
- Gridlines are emitted inside each axis, after the plot and before the levels, so series cannot be placed correctly relative to them.
- Render in explicit layers: background → plot → bands/zones → grid → series → levels → axes → title.
- Why: easier to fix now than after series exist. See [A4](#a4-no-common-layer-interface).

### 9. Positioning errors
- Y axis title is centered at `height/2 + margin.top` (`axis.js:159`). It should be `margin.top + plot.height/2`.
- It has no `text-anchor: middle`, and its x is fixed at 2px regardless of `margin.left`.
- `title: null` (the default) renders the text "null" (`svg.js:62`).
- Skip the title element when it is empty.

### 10. Duplicated code
- `fitTickLabel` is identical in `axis.js` and `level.js`.
- The X/Y title, tick and grid methods are copy-pasted pairs, dispatched through orientation ternaries.
- `fitTickLabel` thresholds are off:
  - `>= 100000000` divides by 1e9, giving `0.1B`.
  - `>= 100000` divides by 1e6, giving `0.1M`.
  - Negatives are never abbreviated.
  - It returns a number in one branch and a string in the others.
  - `toFixed(1)` gives `5.0K`.
- Move one `formatTick()` to a shared helper (use 1e3/1e6/1e9, handle negatives, always return a string). Share the title logic.

### 11. Accessibility
- `role="img"` is set, but there is no `<title>`, `<desc>` or `aria-label`.
- Generate `<title>` / `<desc>` from the spec, and later a text summary of the series.

## Low importance

### 12. CSS
- Unused or empty rules: `.cl-chart-axis-tick`, `.cl-chart-axis-tick-label`, `.cl-chart-band`, `.cl-chart-zone` (until bands exist), and `.cl-chart-level` has no rule.
- `text-align` has no effect on SVG text.
- `stroke` on `<text>` makes text look bold and blurry (`chart.css:37`, `55`, and the `stroke=` attribute on level text). Use `fill`.
- Missing semicolon at line 56.
- `var(--surface)` and the other custom properties have no fallbacks, so the chart is unstyled outside the theme. Use `var(--surface, #fff)`.
- `xx-small` / `x-small` font sizes are not controlled inside a scaled `viewBox`. Use numeric SVG units.
- The class `cl-chart` is used on both the `<svg>` root (`svg.js:13`) and the background `<rect>` (`svg.js:27`), so `fill` and `stroke` from `.cl-chart` are inherited by every child that does not set its own. Tick labels and level text have no `fill` rule, so they most likely inherit the surface fill plus a 1px stroke, which would explain the stroke-on-text workarounds. I have not rendered it to confirm.
- Reorganizing the CSS is covered in [A10](#a10-css-organization).

### 13. API clutter
- `render()` and `synthesize()` are identical. Decide whether `render()` returns a string or a DOM element.
- `chart.js` has large commented-out blocks, including the API sketch. Move the sketch to a README or issue.
- `LinearScale` stores both `domain` and a closure, and the private `#create` is used once.
- `Context` handles `right` and `top`, and `getAxis` assumes "up to two axes", but `AxisPosition` only allows `left` and `bottom`. Support all four or remove the dead code.
- `chart.old.js` is the reference prototype and should be kept until the port is finished.

### 14. Float noise and tests
- Coordinates are written unrounded (e.g. `143.33333333333334`). Round to 2 decimals in the `el()` helper.
- There are no tests. Unit tests for `ticks`, `LinearScale` and `formatTick`, plus a golden-SVG test, would have caught findings 5, 6 and 10.

## Prototype issues not to carry over when porting

- Leftover debug `<ul>` rendered above the SVG (`chart.old.js:121`).
- `el = [...]` at line 182 leaks an implicit global.
- Gridline ticks run from `0` to the last point's y, using `data.length` as the tick count (line 168). Use the axis min/max with `niceTicks`.
- Hardcoded `props.series[0]`. Multi-series needs a loop and per-series colors.
- `axis_x.zones.map` and `axis_y.bands.map` throw when the keys are absent.
- Level lines start at `x1=0` rather than the plot's left edge, and use hardcoded gray and dash values instead of the level options (line 183).
- `scaleX` maps the point index and ignores the actual `x` values. This is wrong for time data with gaps or series of different lengths, and zone `range: [1, 2]` means array indices rather than months.
- The `ChartOld` setter recurses infinitely (`this.title = …` inside `set title`), and `ChartBuilder` is superseded by `Chart`.

## Architecture review

Current flow:

```
Chart (fluent facade)
  └─ ChartSpec (mutable data: size, margin, axes{}, levels{})
       └─ SvgSynthesizer.synthesize(spec)
            └─ Context (margins, plot rect, scales)
                 └─ Axis / Level classes return SVG strings
```

### What works well
- **The spec is plain data and independent of rendering.** It is serializable (`toJSON`) and the synthesizer is injectable (`synthesize(syzr = new SvgSynthesizer())`), so another renderer could be added without touching the spec.
- **Context is a derived, per-render object.** Layout state is not stored in the spec.
- **Validation of enums is centralized** (`validateEnum`) and the enums are frozen.
- **Theming goes through CSS classes and custom properties,** which suits a themed set of guides.
- **Unit separation is fine for the size of the component.** Keep the shape; the changes below are additions inside it.

### A1. Specs mix configuration with derived data
- `AxisSpec.ticks` is a getter that computes tick positions, and `AxisSpec` is where the band-vs-linear difference lives (`labelsOffset`, `labels`).
- Ticks depend on the scale (nice steps, band centers), not on configuration. That is why #5 exists: the spec cannot know about the scale and approximates it.
- Band axes reuse `LinearScale` with domain `[0, labels.length]`, and the offset `0.5` is patched in later. The same hack is needed again for time axes.
- Recommendation: give scales a common interface (`domain`, `range`, `map(v)`, `ticks(n)`) with `LinearScale`, `BandScale` and later `TimeScale`. `AxisSpec` keeps only configuration, and the axis renderer asks the scale for ticks as `{value, position, label}`.
- Why: it removes the offset arithmetic, makes ticks testable in isolation, and adds a new axis type without touching the renderer.

### A2. Context has too many responsibilities
- `Context` computes margins, the plot rectangle and the scales, and reads spec internals (`spec.axes?.left?.options?.visible`) to do it.
- `getAxis(orientation)` returns the first axis with that orientation, while axes are stored by position. There are two models of the same thing, and a second Y axis (right) would be invisible to scales.
- Series will need to bind to a specific axis, so scales should be keyed by axis position, not orientation.
- Recommendation: split into a layout step that returns an immutable object `{margin, plot, scales: {left, bottom, …}}`, built from a normalized spec. Renderers receive it and never reach into the spec for geometry.
- Why: findings #7 and #9 both come from geometry being computed in several places with different formulas.

### A3. String concatenation is the only intermediate form
- Every renderer returns a string built from template literals. There is no way to test structure, enforce escaping or quoting (#3, #4), round numbers (#14) or add attributes consistently.
- Tooltips and a legend (both in the prototype props) need to find elements. With plain strings the only route is `data-*` attributes plus event delegation by the host.
- Recommendation, in proportion to the size of the component:
  1. Add `el(tag, attrs, children)` and `text(str)` helpers that escape, quote and round.
  2. Have renderers return arrays of these elements, and let `SvgSynthesizer` serialize them once.
  3. Emit `data-series` / `data-index` on points and the legend, so a host can attach tooltips without re-parsing.
- A full scene graph is not needed. `el()` is the 80% step and also fixes #3, #4 and #14 in one place.
- Decide now whether `render()` returns a string or a DOM element ([#13](#13-api-clutter)). It affects how interactivity is attached.

### A4. No common layer interface
- `Axis` and `Level` are stateless classes that are instantiated on every call (`new Axis()`, `new Level()`), and `SvgSynthesizer` knows about each one by name.
- Series, bands, zones, grid and legend would each add another hand-written call, and the draw order is whatever the call order happens to be (#8).
- Recommendation: every drawable is a layer with the same signature, `(spec, layout) => elements`, and the synthesizer holds an ordered list: background, plot, bands/zones, grid, series, levels, axes, title, legend.
- Layers can be plain functions. Classes are not needed when they hold no state.
- Why: adding series, bands, zones and legend becomes "write one function, add it to the list", and the z-order is visible in one place.

### A5. Two configuration paths and scattered defaults
- The component can be configured by the fluent builder (`setTitle`, `configureAxis`, …) and, per the prototype, by a declarative props object. They currently disagree (#2).
- Defaults live in several places: `ChartSpec` (360×180, margin 1), `setSize` (default parameters), `Context` (`?? 0`, 32/42), `AxisSpec.options` (`tickCount: 4`, `min/max: -1`), `LevelSpec.options`.
- Recommendation: make the declarative spec the single source of truth. Builder methods only mutate that spec. Add one normalization step (`fromProps` and builder both call it) that applies defaults and validates, so renderers can assume a complete valid spec.
- Why: removes the need for `?.` and `??` throughout the renderers and gives #6 a single place to live.

### A6. Fixed-pixel layout with no measurement
- Offsets such as 3, 5, 16, 32, 42 are scattered through the axis code, and the plot size is derived from them. The prototype has a TODO for this.
- SVG strings cannot measure text, so a character-width estimate based on the longest tick label is a reasonable substitute.
- Recommendation: collect these into one layout function and named constants (`TICK_LENGTH`, `LABEL_GAP`, …), with user margins winning over computed ones.
- Priority is low, but it should happen together with A2, because that is where the numbers will end up.

### A7. Script-order loading and shared names
- `sprout.json` lists scripts in dependency order, and everything shares one scope. A new file in the wrong position fails only at runtime.
- `js/axis.js` and `js/specs/axis.js` (and `chart.js` in two directories) share a base name, which is confusing in editors and stack traces.
- Recommendation: keep the build approach if the sprout format requires it, but name files by role (`axis-spec.js`, `axis-render.js`, `chart-spec.js`) and put a one-line dependency comment at the top of each. Check that the bundle in `dist` is wrapped so these globals do not leak to the page.
- I did not inspect the build scripts, so confirm that these constraints really come from the build before changing the layout.

### A8. CSS classes and inline attributes compete
- Some colors come from CSS classes (`.cl-chart-axis-*`) and some from attributes written by code (`stroke=${spec.options.color}`).
- A CSS rule beats an SVG presentation attribute, so any class that later gains a `stroke` or `fill` rule will silently override the user's color. The level text already mixes both.
- Recommendation: user data colors go in an inline `style` or a CSS custom property (`--series-color`), classes never set the properties that data controls, and text uses `fill` only (#12).

### A9. Axis renderer is duplicated per orientation
- `Axis` has an X and a Y variant of ticks, title and grid (`synthesizeXTicks` / `synthesizeYTicks`, `synthesizeAxisXTitle` / `synthesizeAxisYTitle`, `synthesizeAxisXGrid` / `synthesizeAxisYGrid`), chosen by orientation ternaries in `synthesize`.
- Each pair is the same algorithm with different geometry. Only four things differ:
  - which coordinate varies along the axis (x for bottom, y for left);
  - which plot edge the axis sits on;
  - the direction ticks and labels point away from the plot;
  - whether the title is rotated.
- Everything else is identical: iterating ticks, building the label, composing `title (units)`, and choosing the class name.
- Recommendation: do not add `XAxis` / `YAxis` subclasses, which would keep the duplication. Describe each position once in a table, and write one function per concern that uses it:

```js
const AXIS_GEOMETRY = {
  bottom: { along: "x", edge: plot => plot.y + plot.height, dir: +1, rotateTitle: false },
  left:   { along: "y", edge: plot => plot.x,               dir: -1, rotateTitle: true  },
  // top and right are one-line additions
};

// position along the axis + distance away from it -> {x, y}
const at = (ctx, g, along, away) =>
  g.along === "x"
    ? { x: along, y: g.edge(ctx.plot) + g.dir * away }
    : { x: g.edge(ctx.plot) + g.dir * away, y: along };

function axisLine(ctx, spec, g)   { /* one line element along the edge */ }
function axisTicks(ctx, spec, g)  { /* for each {position, label} from the scale: tick at away 0..TICK_LEN, label at TICK_LEN + GAP */ }
function axisTitle(ctx, spec, g)  { /* centered along the plot, offset past the labels, rotate(-90) if g.rotateTitle */ }
function axisGrid(ctx, spec, g)   { /* from the axis edge to the opposite plot edge */ }

function renderAxis(ctx, spec)     { /* line + ticks + title; returns nothing if !visible */ }
function renderAxisGrid(ctx, spec) { /* grid only, called by the grid layer */ }
```

- What this gives:
  - One tick function and one title function instead of two of each, which removes the duplicated title code ([#10](#10-duplicated-code)).
  - Right and top axes become one table row each, which also settles the dead `right`/`top` handling ([#13](#13-api-clutter)).
  - The grid is separate from the axis, so the layer order from [#8](#8-layering-will-be-wrong-once-series-exist) falls out naturally (grid layer calls `renderAxisGrid`, axes layer calls `renderAxis`).
  - `visible` is checked in two places instead of being half-applied ([#7](#7-visible-is-only-partly-honored)).
  - The title is centered once, as `plot` start + `plot` size / 2 along the axis, which fixes the Y title position ([#9](#9-positioning-errors)).
  - No orientation ternaries, and `AxisOrientation` can be dropped because `along` in the table replaces it.
- Depends on [A1](#a1-specs-mix-configuration-with-derived-data): ticks must come from the scale as `{position, label}`. Otherwise `axisTicks` needs a `type === LINEAR ? … : labels[t - offset]` branch, the one place where behavior differs by axis type rather than by position.
- Make these functions, not a class. `Axis` has no state and is created per call, so plain functions fit the layer interface from [A4](#a4-no-common-layer-interface).
- Keep in mind:
  - CSS sets `text-anchor` and `dominant-baseline` per position (`.cl-chart-axis-tick-left-label` etc.). That keeps working because the class name is still `cl-chart-axis-tick-${position}-label`, but each new position needs CSS rules. Alternatively put `anchor` and `baseline` in the geometry table and emit them as attributes.
  - Keep `cl-chart-axis-gridline-x` / `-y` unchanged if the theme targets them, and derive the suffix from `g.along`.

### A10. CSS organization
Question: should the axis get its own `.css` file? Yes, but split by layer, not by axis position, and only together with the JS layer split ([A4](#a4-no-common-layer-interface)).

- `sprout.json` has `"styles": ["chart.css"]` as an array, and `dist/component.css` starts with a `/* --- chart.css --- */` header, so several files are concatenated in the listed order. I did not read the build script, so confirm that before relying on it.
- Today everything is in one 100-line file, which is fine. It will not stay that way once series, legend, tooltip, bands and zones arrive.
- Rule of thumb: one CSS file per renderer layer, named the same as the layer. A change to a layer then touches one JS file and one CSS file, and unused rules are easy to spot.

Proposed layout:

```
css/
  tokens.css        custom properties (theme hooks, palette, sizes); no visual rules
  frame.css         root, background, plot area, chart title
  axis.css          axis line, ticks, tick labels, axis title, gridlines
  annotations.css   levels, bands, zones
  series.css        lines, points, series dash variants        (when series land)
  legend.css        legend                                     (when it lands)
```

```json
"styles": [
  "css/tokens.css",
  "css/frame.css",
  "css/axis.css",
  "css/annotations.css",
  "css/series.css"
]
```

Order matters: later files win on equal specificity, so keep tokens first and keep every rule at single-class specificity.

**1. Tokens, with fallbacks to the host theme** (`tokens.css`):

```css
.cl-chart {
  /* Public hooks: a host overrides these. The fallbacks keep the chart usable without a theme. */
  --cl-chart-surface:    var(--surface-2, #f3f4f6);
  --cl-chart-plot:       var(--surface,   #ffffff);
  --cl-chart-text:       var(--text,      #111827);
  --cl-chart-text-muted: var(--text-2,    #6b7280);
  --cl-chart-axis:       var(--text-2,    #6b7280);
  --cl-chart-grid:       var(--border,    #d1d5db);

  --cl-chart-font-title: 14px;   /* SVG user units, scale with the viewBox */
  --cl-chart-font-label: 10px;
  --cl-chart-font-tick:  9px;

  --cl-chart-series-1: #2563eb;
  --cl-chart-series-2: #16a34a;
  --cl-chart-series-3: #d97706;
}
```

The root rule only declares tokens. It sets no `fill` or `stroke`, so nothing leaks into children through inheritance.

**2. Separate the root from the background** (`frame.css`). This also needs the JS change of giving the `<rect>` its own class, for example `cl-chart-bg`:

```css
.cl-chart-bg    { fill: var(--cl-chart-surface); stroke: var(--cl-chart-axis); stroke-width: 1; }
.cl-chart-plot  { fill: var(--cl-chart-plot); stroke: none; }
.cl-chart-title { fill: var(--cl-chart-text); stroke: none; font-size: var(--cl-chart-font-title);
                  text-anchor: middle; dominant-baseline: central; }
```

**3. Axis: shared rules plus position modifiers** (`axis.css`). This matches [A9](#a9-axis-renderer-is-duplicated-per-orientation) if each axis is emitted as a group, `<g class="cl-chart-axis cl-chart-axis--left">`:

```css
/* Shared by every position */
.cl-chart-axis-line  { stroke: var(--cl-chart-axis); stroke-width: 1; fill: none; }
.cl-chart-axis-tick  { stroke: var(--cl-chart-text); stroke-width: 1; fill: none; }
.cl-chart-axis-label { fill: var(--cl-chart-text); stroke: none; font-size: var(--cl-chart-font-tick); }
.cl-chart-axis-title { fill: var(--cl-chart-text-muted); stroke: none;
                       font-size: var(--cl-chart-font-label); text-anchor: middle; }

/* Only what really differs per position */
.cl-chart-axis--bottom .cl-chart-axis-label { text-anchor: middle; dominant-baseline: hanging; }
.cl-chart-axis--left   .cl-chart-axis-label { text-anchor: end;    dominant-baseline: middle;  }
.cl-chart-axis--bottom .cl-chart-axis-title { dominant-baseline: hanging; }

/* Grid lives in the same file but is its own layer in the DOM */
.cl-chart-grid-line                    { stroke: var(--cl-chart-grid); stroke-width: 1; fill: none; }
.cl-chart-grid--x .cl-chart-grid-line  { stroke-dasharray: 1 1; }
.cl-chart-grid--y .cl-chart-grid-line  { stroke-dasharray: 3 3; }
```

Compare with the current file: `.cl-chart-axis-tick-left` and `.cl-chart-axis-tick-bottom` are identical, and the label rules differ only in alignment. With modifiers, adding a `right` or `top` axis is two selector lines. Renaming the classes is a breaking change for any host that overrides the old names, so check whether anyone does before changing them.

**4. Data-driven values go through custom properties** (`annotations.css`, `series.css`). Do not generate a class per color:

```css
/* annotations.css */
.cl-chart-band       { fill: var(--band-color, var(--cl-chart-surface)); opacity: 0.6; stroke: none; }
.cl-chart-zone       { fill: var(--zone-color, var(--cl-chart-grid)); stroke: none; }
.cl-chart-level-line { stroke: var(--level-color, var(--cl-chart-text-muted));
                       stroke-width: var(--level-width, 1);
                       stroke-dasharray: var(--level-dash, 5 3); fill: none; }
.cl-chart-level-text { fill: var(--level-color, var(--cl-chart-text-muted)); stroke: none;
                       font-size: var(--cl-chart-font-tick); text-anchor: start; }

/* series.css */
.cl-chart-series-line  { stroke: var(--series-color, var(--cl-chart-series-1)); stroke-width: 2; fill: none; }
.cl-chart-series-point { fill: var(--series-color, var(--cl-chart-series-1)); stroke: none; }
.cl-chart-series--dashed .cl-chart-series-line { stroke-dasharray: 5 3; }
```

The renderer then writes `style="--level-color: #16A34A"` (escaped, see [#3](#3-text-is-not-escaped)). This also removes the unquoted `stroke-dasharray=5 3` problem from [#4](#4-attribute-values-are-unquoted) for CSS-driven values, and it fixes [A8](#a8-css-classes-and-inline-attributes-compete), because classes no longer compete with presentation attributes.

Rules to keep the stylesheet healthy:
1. One file per renderer layer; do not split by axis position.
2. Every class sets the paint it needs (`fill` and `stroke`, using `none` where unused), so nothing relies on inheritance from the root.
3. Single-class selectors; the only descendant selectors are position and variant modifiers. No ids, no `!important`, no element selectors such as `svg text`, which would leak into the host page.
4. Class names follow `cl-chart-<layer>-<part>` with variants as `cl-chart-<layer>--<variant>`.
5. Tokens are namespaced `--cl-chart-*` and fall back to the host's theme variables and then to a literal.
6. Font sizes in px SVG user units, not `xx-small` keywords.
7. A rule is added in the same change that adds the element using it, and removed when the element goes ([#12](#12-css) lists the current dead rules).

### Recommended target architecture

```
props / fluent builder
        │  normalize + validate           (one place for defaults; A5, #6)
        ▼
   ChartSpec                              (plain serializable data)
        │  layout                         (A2, A6)
        ▼
   Layout = margins, plot rect, scales    (ticks come from scales; A1)
        │  ordered layers: (spec, layout) → elements   (A4, #8)
        ▼
   background · plot · bands/zones · grid · series · levels · axes · title · legend
        │  serialize via el()/text()      (A3, #3, #4, #14)
        ▼
   SVG string (or DOM)
```

Keep this proportionate: no generic scene graph, no plugin system. The pieces are `el()`, scales with `ticks()`, one normalize step, and a list of layer functions.

### Migration approach
1. **Add `el()` / `text()` / `formatTick()` helpers first** and switch the existing Axis and Level output to them. This fixes #3, #4, #10 and #14 and does not change the structure.
2. **Introduce the scale interface** (`LinearScale` with `niceTicks`, `BandScale`), and move ticks out of `AxisSpec` (A1, #5).
3. **Add the normalize step and `fromProps`** (A5, #2, #6), then settle the props shape.
4. **Convert existing renderers to layers** (A4) and collapse the axis X/Y method pairs into position-driven functions (A9), while adding series, bands, zones and grid from the prototype (#1, #8). Split the CSS per layer at the same time (A10).
5. **Use the prototype as a test oracle:** render the same props with `chart.old.js` and with the new code, and compare geometry (point coordinates, band and zone rectangles, tick positions). Differences should only be the prototype bugs listed above. This turns the prototype into a regression check instead of a thing to copy from.
6. **Layout cleanup** (A2, A6, #7, #9) once series are on screen, so the margins can be tuned against real data.

## Suggested order

1. [#4](#4-attribute-values-are-unquoted) and [#3](#3-text-is-not-escaped): quote attributes and escape text through shared helpers ([A3](#a3-string-concatenation-is-the-only-intermediate-form), step 1).
2. [#5](#5-tick-generation-is-wrong): port `niceTicks`, fix band ticks ([A1](#a1-specs-mix-configuration-with-derived-data)).
3. [#6](#6-missing-or-invalid-input-fails-confusingly) and [#2](#2-props-format-and-new-api-are-not-bridged): validation, normalization and the props contract ([A5](#a5-two-configuration-paths-and-scattered-defaults)).
4. [#1](#1-no-series-rendering) with [#8](#8-layering-will-be-wrong-once-series-exist): port series, bands and zones as layers ([A4](#a4-no-common-layer-interface)), using explicit order and the fixes in the prototype list above.
5. [A9](#a9-axis-renderer-is-duplicated-per-orientation), together with step 4: it needs the scale ticks from step 2 and removes most of [#10](#10-duplicated-code) and parts of [#7](#7-visible-is-only-partly-honored) and [#9](#9-positioning-errors).
6. [A10](#a10-css-organization): the small part (separate the root class from the background class, add `fill`/`stroke` to each rule) can be done at any time. The file split follows the layer split in step 4.
7. The rest of [#7](#7-visible-is-only-partly-honored), [#9](#9-positioning-errors), [#10](#10-duplicated-code), [#11](#11-accessibility), then the low-importance items and A6 to A8.

# Chart: TODO

Features that the BioMarkers trend chart ([grove/biomarkers/js/components.js](../../grove/biomarkers/js/components.js), `renderSparklineSvg`) draws by hand and that this Sprout cannot do yet. Each item has a short idea for how to add it. Goal: BioMarkers can replace its hand-written SVG with `Sprouts.Chart`.

What BioMarkers draws: one series of readings from several labs, converted to one unit; an "optimal" band and dashed risk lines that change with each lab period; a label and divider for each period; a marker shape per lab and a marker color per zone; the value above each point; the date under each point; a second mode that plots "% of optimal range".

## 1. Range from the data

BioMarkers computes the y range from the values and from every threshold, then pads it by 14%. The chart requires `setRange(min, max)` and throws when `min == max`.

Idea: let `ChartAxis.setRange("auto", { padding: 0.14, include: [0, 100] })` (or `setAutoRange()`). In `computeLayout`, before the scales are built, collect the values of every series that uses the axis, plus the values of levels and bands on it and any `include` values. Pad the span, and widen it by 1 on each side when the span is 0. Then continue with the existing nice-tick code. Resolve it once, in one place, so validation still sees a numeric range.

## 2. Date (time) axis and ticks at the data points

BioMarkers puts the points evenly in order and writes a short date under each one. The chart has only a linear and a band axis, so dates would have to be turned into numbers, with ticks at "nice" numbers that mean nothing as dates.

Idea: add a `time` axis type. Take `x` as `Date`, an ISO string or a timestamp, and map it linearly in milliseconds. Pick ticks from a table of steps (day, week, month, quarter, year), and format them to match the step. For the even spacing BioMarkers uses today, add `setTicksAt("data")` (a tick under each data point of the series on that axis) and use a band axis keyed by the date strings. A time axis with real spacing is the better default for a health chart, because velocity is per day.

## 3. Bands bounded on both axes

A band is a full strip across the plot. BioMarkers needs a rectangle: the optimal range (y) only for the x span of one lab period, because each lab has its own range.

Idea: add `ChartRegion` (or `Chart.addRegion(xFrom, xTo, yFrom, yTo)`) with an x range and a y range on two configured axes. `null` for either end means "to the plot edge", which gives one-sided ranges ("lower is better"). Add a `regions` layer next to `bands` in the `LAYERS` array. Let a band accept an optional second range, if it is simpler to reuse that code.

## 4. Levels with an x extent and on any axis

A level is a full-width line on the left axis. BioMarkers draws the risk-low and risk-high lines only inside the x span of the lab period that defines them, with a dashed style.

Idea: add `ChartLevel.setSpan(from, to)` in the x axis units, clipped to the plot, and `setAxis(position)` so a level can be measured on the right axis, or be vertical on a bottom/top axis (this also covers item 5). The dash and color setters already exist.

## 5. Vertical dividers and text labels on the plot

BioMarkers draws a dotted vertical line where the lab changes and a label (for example `■ Lab B`) at the top of each period. The chart has levels only for horizontal lines, and a level's name appears at one fixed place.

Idea: with vertical levels from item 4, the divider is a level. Add `setLabelPosition("start" | "end" | "above")` and `setLabel(text)` to levels and regions, so text can differ from the name and sit at the start of the span. For a general case, add `ChartAnnotation(x, y, text)` drawn in a new `annotations` layer, in data units, with `anchor` and `offset`.

## 6. Per-point marker style (shape and color)

All markers of a series are one circle in the series color. BioMarkers changes the shape per lab (circle, square, triangle, diamond) and the color per zone (ok, warn, danger).

Idea: let a point carry options: `{ x, y, color, shape }`. In `seriesLayer`, read `d.color` and `d.shape`, and write the color as a `--point-color` inline property that the CSS falls back from to `--series-color`. Put the shapes in a small table `SHAPES = { circle, square, triangle, diamond }` where each entry is a function `(cx, cy, r) => svgEl(...)`. Also add `ChartSeries.setShapeBy(fn)` / `setColorBy(fn)` as a convenience for the common case of a function of the point. Keep the line a single color.

## 7. Data labels

BioMarkers prints the value above each point (`fmtNum`, or `NN%` in percent mode), moved down when it would leave the plot.

Idea: add `ChartSeries.setDataLabels(true | formatter)`. Draw a `<text>` for each marker in the series layer (or a new `labels` layer after `series`, so text is above all lines). Put it 8 px above the point, with `text-anchor: middle`, and flip below the point when it would cross the top of the plot. Collision handling is out of scope: skip labels that would overlap the previous label by more than a few pixels.

## 8. Tick and label formatting

Tick labels are numbers formatted by the chart. BioMarkers needs `%` after a value in percent mode, a fixed number of decimals, and a short date `YY-MM-DD`.

Idea: add `ChartAxis.setTickFormat(fn | "percent" | "0.00" | "date:YY-MM-DD")`. Use the same formatter for the width estimate in `computeLayout`, so margins stay right. Use it for data labels (item 7) and level value ticks too. Keep the escaping in `svgEl`.

## 9. Legend

BioMarkers explains the marker shapes by a glyph and the lab name in the band label. The chart has no legend, and a series cannot say what a shape or a color means.

Idea: add a `legend` layer built from the series names, and from an optional `legend` list of `{ label, shape, color }` entries for the per-point styles of item 6. Place it at `top | bottom | right` through `setLegend(position)`, and reserve its size in `computeLayout` (the margin rules already exist for axes). Make it plain SVG text so there are still no ids and no DOM dependency.

## 10. Points outside the plot: clamp instead of drop

A marker outside the plot is not drawn, and a level outside the axis range is not drawn. BioMarkers clamps band edges and risk lines to the plot (lines that fall outside are skipped on purpose, edges are clamped).

Idea: add `Chart.setOverflow("clip" | "clamp")`. The default stays `clip`. For regions (item 3) always clamp the rectangle to the plot, which is what the band layer's clip does for strips. Keep risk-level lines hidden when outside, as they are now.

## 11. Several ranges for one series from a `ref` (convenience)

Not a gap in the engine, but BioMarkers builds the bands and lines from a timeline of lab rules. Without a helper the host repeats that loop for every chart.

Idea: after items 3 and 4, add a small host-side helper in the app (not in the Sprout) that turns "runs of points sharing a rule" into regions, levels and dividers. Keep the Sprout generic.

## What the Sell Orders chart draws

Sell Orders ([grove/sell-orders/js/components.js](../../grove/sell-orders/js/components.js)) has no line chart. Its popup draws a price "ladder" (`ladderSvg`): take profit on top, entry in the middle, stop loss below, a green zone between entry and take profit, a red zone between stop loss and entry, and a marker for the price now. The table rows and the stop-loss adjuster use two small horizontal bars made with HTML and CSS (`progressCell`, `stopAdjuster`). Items 1, 3, 4, 5 and 8 above also apply here (levels with a span, labels, a `$0.00` format, range from the levels). The items below are what is left.

## 12. A chart made of levels only

The ladder has no series and no x data. The chart can draw levels with no series, but it still needs a bottom axis with a numeric range, a title or margins that fit, and a left axis with the range typed by hand. BioMarkers and Sell Orders both want the range to come from the levels and the marker (item 1 with `include`), but here there is nothing else to measure.

Idea: allow a chart with only levels, zones and markers. Make the bottom axis optional when no series needs it (levels only need `left`), and let `setVisible(false)` hide the left axis fully, including its margin, so the ladder can fill the whole plot like the hand-drawn one. In `validate`, ask for the bottom axis only when there is a series. Add `Chart.setPadding(0)` (or `setMargins` with zeros, which exists) in an example test so it stays supported. Use `setRange("auto", { padding: 0.08 })` from item 1 to collect the levels.

## 13. A marker for one value (the price now)

The ladder shows the current price as a dot with a line to the right edge and the text `Now $12.34` end-aligned above it. A series of one point has no line and the text must be a data label of item 7, which cannot be placed freely. A level is a full-width line and cannot carry a dot.

Idea: add `ChartMarker(name, value)` (or give `ChartLevel` `setMarker(shape)` and `setSpan(from, to)` from item 4). It draws a point at `x` (default the plot center, or `setX(x)`) on the value, with a leader line to the plot edge, using the shapes of item 6. Its label comes from `setLabel(text)` and `setLabelPosition("end" | "above")` of item 5. Add it as a `markers` layer after `levels` in the `LAYERS` array.

## 14. Zones tied to levels

The green zone runs from the entry level to the take-profit level, and the red zone from the stop-loss level to the entry. A zone on an axis takes two numbers, so the host copies the values from the levels and the two can drift apart. A zone also cannot be stretched to fill when one end has no level (an order without a stop loss).

Idea: let `ChartZone` and `ChartBand` take a level name instead of a number: `addZone("Entry", "Take profit", color)`. Resolve the names in `computeLayout` to the level values, and report an error that names the missing level. Allow `null` for an open end (to the plot edge), the same convention as the regions of item 3. Do not add behavior to levels themselves.

## 15. Level labels with a value, a position and a weight

Each ladder line has its own text, `TP $12.00`, `Entry $10.00`, `SL $8.00`, bold, in the line color, left-aligned above the line, but the stop loss label below the line so it does not run into the zone. The level name is drawn once, in one style and one place, and the value is only in the axis tick.

Idea: build on `setLabel` and `setLabelPosition` of item 5 and add `"below"`, plus `setLabelColor(color)` (default the line color) and `setLabelWeight("bold")`. Support a template, `setLabel("TP {value}")`, formatted with the axis tick format of item 8. That keeps the name for the accessible text and the label for the picture. Flip a label from above to below when it would leave the plot, as in item 7.

## 16. Compact mode and bar gauges

The table rows draw a 78 px bar with a dot (`prog-track`, `range-track`), the adjuster draws a bar with colored sections, ticks and a marker, all with HTML. They are charts in all but name: one axis, a few zones and one marker. They have no title, no axes and no margins, and need a sensible size at 80 x 8 px, where the current defaults (24 px for a title, 12 px margins, 360 x 180) do not fit.

Idea: add `Chart.setCompact(true)` or a `Sprouts.ChartGauge` facade over the same pipeline. Compact mode removes the title, axes and margins, makes the plot fill the viewBox, and turns the series line and levels into a bar with zones and markers on a horizontal axis. Rotate the geometry through the axis table in `enums.js`, which already holds one row per position, so the gauge is the same code with the value axis at the `bottom`. Let a zone take a gradient of colors (`setColor(["#DC2626", "#D97706", "#16A34A"])`) as a plain list of stops, with the color check that already exists for each string. Ticks with a two-line label (`$9.00` over `1 : 1`) come from items 8 and 15.

## 17. Description for assistive technology

Sell Orders writes the aria-label by hand: `Take profit $12.00, entry $10.00, stop loss $8.00, price now $11.00`. The chart only uses its title and says that series data is not available. With levels carrying all the meaning of a ladder, the label would be empty, which is worse than for a line chart.

Idea: build the accessible description from the configuration. Add `Chart.setDescription(text)` for a manual text, and when it is missing, generate one: the title, then each level and marker as `name value` in the tick format of item 8, then for each series its number of points, first and last value, minimum and maximum. Put it in `aria-label`, or in `<title>` and `<desc>` children (no ids needed if `role="img"` and `aria-label` stay). This also replaces the "show a table next to the chart" advice in the README.

## Interactivity

The chart returns a static SVG string and has no behavior of its own. Today a host can only attach handlers through `data-series` and `data-index`. Ideas, from cheapest to most work. The Sprout must stay dependency-free and must keep working when it is only used as `innerHTML`, so behavior goes in an optional helper (`Sprouts.ChartInteraction.attach(container, chart, options)`) that uses event delegation and never changes the SVG string.

### 18. Tooltips

Idea: `attach` listens to `pointermove` on the container, finds the nearest marker (by `data-series` and `data-index`, or by nearest x in the plot when the pointer is not on a marker), and shows one absolutely positioned `div` outside the SVG. The text comes from `setTooltip(fn)` on the series, which gets the point (so BioMarkers can show date, lab, zone, original unit and value). Hide it on `pointerleave` and `Escape`. Position it with the pointer and flip it at the container edge. Add `role="tooltip"` and link it to the marker with `aria-describedby` set at runtime, since the SVG has no ids.

### 19. Crosshair and hover highlight

Idea: draw a `cl-chart-crosshair` group in the SVG, hidden by default, with a vertical line and an optional horizontal line. `attach` moves it by setting `transform` or `x1/x2` from the pointer. Mark the hovered marker with a `is-active` class (larger radius in CSS). The scale is needed to turn pixels into data: `Chart.scales()` (new, returns the frozen layout's scales) lets the helper do `invert(px)` on both scale types.

### 20. Keyboard and touch access

Idea: make markers focusable (`tabindex="0"` only when `setInteractive(true)`, so static charts stay out of the tab order). Left and right arrows move between points of a series, Home and End jump to the ends, and the tooltip text goes into a live region. On touch, a tap selects a point and a second tap elsewhere clears it, since there is no hover. Use pointer events for both mouse and touch.

### 21. Click and selection events

Idea: the helper dispatches `chart:pointclick` and `chart:pointhover` as `CustomEvent` on the container, with `{ series, index, point }` in `detail`. BioMarkers can open the edit-measurement modal from a click on a reading, which it cannot do now. Optional `setSelected(series, index)` adds a `cl-chart-series-point--selected` class on the next `render()`.

### 22. Legend toggles

Idea: with the legend of item 9, clicking an entry hides or shows its series, or its lab. Do it without re-render by toggling a `is-hidden` class on the `data-series` group (CSS `display: none`). Per-point groups (item 6) need a `data-group` attribute for the same trick. Keep the axis range fixed while toggling, or re-render when `setRange("auto")` should adapt.

### 23. Zoom and pan

Idea: the helper keeps a visible x domain and calls `chart.setDomain("bottom", from, to)` plus `render()` on wheel (with `Ctrl`), pinch and drag, and on a "Reset" button. Re-rendering a small SVG string is cheap, so this needs no clipping tricks. Add range buttons for a time axis (3m, 1y, All), which matter most for lab history. Limit zoom to the data extent.

### 24. Brush to select a range

Idea: drag on the plot to draw a rectangle (a temporary `ChartRegion` from item 3) and emit `chart:rangeselect` with the data range. The host can use it to filter the history table under the chart, or to compute the change over that period.

### 25. Draggable levels and thresholds

Idea: levels get `setDraggable(true)`. The helper drags the line vertically, snaps it to the axis step and emits `chart:levelchange` with the new value. This could drive the reference rule form in BioMarkers, where the zone strip is already redrawn live. Without the helper the level stays a plain line.

### 26. Animation

Idea: only through CSS, so the string stays static. Draw the line with `stroke-dasharray` and `stroke-dashoffset` transitions on first render, and fade markers in. Wrap it in `@media (prefers-reduced-motion: no-preference)` and an opt-in class `cl-chart--animated`.

## Needed to use the chart in BioMarkers

Replace `renderSparklineSvg` ([grove/biomarkers/js/components.js](../../grove/biomarkers/js/components.js)). Must have:

- Item 1: range from the data and thresholds, with padding and `include: [0, 100]` for the percent mode.
- Item 3: a region for each lab period's optimal band.
- Item 4: risk lines that span only one lab period.
- Item 5: period dividers and the lab label.
- Item 6: marker shape per lab and color per zone.
- Item 7: the value above each point.
- Item 8: tick format for `%`, decimals and the short date.

Can wait: item 2 (the app spaces points evenly, so a band axis with the date as the category is enough for now), items 9 and 10 (the period labels do the job of a legend, and clamping is a detail), item 11 (stays in the app) and all interactivity. Tooltips (item 18) would be the first nice addition.

## Needed to use the chart in Sell Orders

Replace `ladderSvg` ([grove/sell-orders/js/components.js](../../grove/sell-orders/js/components.js)). Must have:

- Item 1: range from the levels and the price now, with 8% padding.
- Item 12: a chart made of levels only, with no bottom axis.
- Item 13: the marker for the price now.
- Item 14: zones tied to the entry, take-profit and stop-loss levels, with an open end when there is no stop loss.
- Item 15: level labels with the value, placed above or below.
- Item 8: the `$0.00` format.
- Item 4: only the span of the "now" line (if item 13 is built on it).
- Item 17: the generated description, so the aria-label the app writes by hand can go.

Can wait: item 16 (compact gauges for the rows and the adjuster). The HTML bars work, so this is a later cleanup, and the adjuster's slider is a form control that stays anyway.

## Needed by both

Items 1, 4, 5, 8 and 15 serve both apps, so build them first, then 3 and 6 to 7 for BioMarkers and 12 to 14 and 17 for Sell Orders. Item 5's `setLabel` and `setLabelPosition` are the shared base for item 15. Items 1, 4 and 8 touch `computeLayout`, so do them one after the other, not in parallel.

## Suggested order

1. Items 1 and 8: they change nothing for charts that already work, and unlock the rest.
2. Item 3 (regions) and item 4 (level span): enough to show the lab bands.
3. Items 5, 6 and 7: dividers, labels, per-point style and data labels, which finish the BioMarkers look.
4. Items 2, 9 and 10 afterwards: time axis, legend, and clamping.
5. Sell Orders: item 15 and 13 (labels with a value, a marker) after item 5, then 14 (zones tied to levels) and 12 (levels-only chart). Item 17 (description) is small and can go in at any point. Item 16 (compact gauges) comes last, because it touches the layout.
6. Interactivity: item 18 (tooltips) first, since it needs only the existing `data-*` attributes, then 19 to 21 (crosshair, keyboard, events). Items 22 to 26 need the legend, regions or a time axis first.

## Not missing

These were checked and need no work: gaps in a series (a `null` y breaks the line), dashed lines, theme colors by CSS variables, accessible name from the title, any number of charts on one page, and a scaling SVG. BioMarkers stretches its chart non-uniformly (`preserveAspectRatio="none"`), but the Sprout keeps the aspect ratio, which is the better behavior and should stay.

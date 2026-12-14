# Chart

A small, dependency-free line chart for Clementine apps. You describe the chart with a fluent API, and `render()` returns an SVG string. The chart has axes, gridlines, bands, zones, levels and any number of data series. It is styled with CSS variables, so it follows the app theme.

```js
const svg = new Sprouts.Chart()
  .setTitle("Monthly Active Users")
  .configureAxis(new Sprouts.ChartAxis().setPosition("bottom").setRange(0, 12).setTitle("Month"))
  .configureAxis(new Sprouts.ChartAxis().setPosition("left").setRange(0, 60000).setTitle("Users").setGridlines())
  .addSeries(new Sprouts.ChartSeries("Web").setData([
    { x: 0, y: 24000 }, { x: 4, y: 31200 }, { x: 8, y: 45000 }, { x: 12, y: 52000 }
  ]))
  .render();

container.innerHTML = svg;
```

- [Using it](#using-it)
- [API](#api)
- [How the chart is laid out](#how-the-chart-is-laid-out)
- [Styling](#styling)
- [Errors](#errors)
- [Accessibility](#accessibility)
- [Limitations](#limitations)
- [Developing](#developing)

## Using it

Build the Sprout (see [Developing](#developing)) and load `dist/component.js` and `dist/component.css`. The bundle registers six classes on the global `Sprouts` namespace:

| Export | Purpose |
| --- | --- |
| `Sprouts.Chart` | The chart. Holds the configuration and renders it. |
| `Sprouts.ChartAxis` | One axis: position, range or categories, title, ticks, gridlines, bands and zones. |
| `Sprouts.ChartBand` | A shaded value range on an axis. |
| `Sprouts.ChartZone` | A shaded range on an axis. Same as a band, with its own CSS class. |
| `Sprouts.ChartSeries` | One data series: points, color, line style, axes. |
| `Sprouts.ChartLevel` | A labelled reference line, such as a threshold. |

`render()` returns a string, so it works anywhere you can set `innerHTML`. Nothing is attached to the DOM, and nothing is shared between charts: the SVG uses no `id` attributes, so any number of charts can be on one page.

### Two ways to configure

Every `Chart` method that takes a part of the chart accepts either a fluent builder or plain arguments. Both produce identical output.

```js
// fluent builders
chart.configureAxis(new Sprouts.ChartAxis().setPosition("left").setRange(0, 100).setGridlines());
chart.addSeries(new Sprouts.ChartSeries("Web").addPoint(0, 5).addPoint(10, 50).setColor("#2563EB"));
chart.configureLevel(new Sprouts.ChartLevel("Target", 70).setColor("#16A34A"));

// plain arguments
chart.configureAxis("left", "linear", { min: 0, max: 100, gridlines: true });
chart.addSeries("Web", [{ x: 0, y: 5 }, { x: 10, y: 50 }], { color: "#2563EB" });
chart.configureLevel("Target", 70, { color: "#16A34A" });
```

A builder is checked when it is added to the chart (`build()` runs then), so a mistake is reported where you wrote it.

## API

All setters return the object they were called on, so calls chain.

### `Chart`

| Method | Description |
| --- | --- |
| `setTitle(title)` | Title above the plot. It is also the accessible name of the chart. |
| `setSize(width = 360, height = 180)` | Size of the viewBox, in pixels. The SVG scales to its container. Throws `RangeError` for a size that is not a positive number. |
| `setMargins({ left, right, top, bottom })` | Sets margins explicitly. A side you leave out is computed (see [layout](#how-the-chart-is-laid-out)). `0` is a valid value. |
| `configureAxis(axis)` or `configureAxis(position, type, options)` | Adds the axis at a position, replacing any axis already there. |
| `addSeries(series)` or `addSeries(name, data, options)` | Appends a series. |
| `configureLevel(level)` or `configureLevel(name, value, options)` | Adds a level, replacing a level of the same name. |
| `render(synthesizer?)` | Returns the SVG string. Throws if the configuration is inconsistent. |
| `synthesize(synthesizer?)` | Same as `render`. |
| `toJSON()` | A plain copy of the configuration. |

### `ChartAxis`

```js
new Sprouts.ChartAxis("linear")      // or "band"
  .setPosition("left")               // "left" | "right" | "top" | "bottom"   (required)
  .setRange(0, 60000)                // linear axis: min and max             (required)
  .setLabels(["Q1", "Q2", "Q3"])     // band axis: categories                (required)
  .setTitle("Users")
  .setUnits("k")                     // title becomes "Users (k)"
  .setVisible(false)                 // hides line, ticks and title; gridlines can stay
  .setTicks(false)                   // hides tick marks and labels, and gives up their margin
  .setTickCount(4)                   // number to aim for; real ticks are rounded to nice values
  .setGridlines()                    // a line across the plot at every tick
  .addBand(5000, 12000, "#2563EB")   // or .addBand(new Sprouts.ChartBand(5000, 12000).setColor(...))
  .addZone(3, 5, "#16A34A");         // or .addZone(new Sprouts.ChartZone(3, 5).setColor(...))
```

A linear axis needs a numeric range, and the range may not be empty (`min` and `max` cannot be equal). A band axis puts one tick at the center of each category. The same position can hold only one axis. A chart may have up to four axes, one per side.

Bands and zones are the same mechanism: a shaded range along the axis, drawn behind the data and gridlines and clipped to the plot. On a vertical axis the range is a horizontal strip, and on a horizontal axis it is a vertical strip. On a band axis a range covers whole categories: `["b", "c"]` spans from the start of `b` to the end of `c`. The color is any CSS color. Without one, the stylesheet default is used.

### `ChartSeries`

```js
new Sprouts.ChartSeries("Web", points?)
  .setData([{ x: 0, y: 24000 }, { x: 4, y: null }, { x: 8, y: 45000 }])
  .addPoint(12, 52000)
  .setColor("#2563EB")               // default: a palette color chosen by position
  .setStrokeWidth(2)
  .setDashStyle("dashed")            // "solid" (default) | "dashed" | "dotted"
  .setShowPoints(false)              // markers on the points, on by default
  .setAxes("top", "right");          // which axes it is measured on; default "bottom" and "left"
```

- `x` is a number on a linear axis, or a category name (or index) on a band axis.
- A `y` of `null`, `undefined` or `NaN` is a gap: the line breaks and the point has no marker.
- The line is clipped to the plot. A marker on the plot edge keeps its whole circle, and a marker outside the plot is not drawn.
- A series can use any two configured axes, so a chart can show two scales at once (`setAxes("bottom", "right")`).
- Every series group has `data-series="<index>"`, and every marker has `data-index="<point index>"`. A host can use these to attach tooltips with event delegation.

### `ChartLevel`

```js
new Sprouts.ChartLevel("Target", 15000)
  .setColor("#16A34A")
  .setStrokeSize(2)
  .setDashArray("5 3")               // an SVG dash pattern
  .setShowValue(false)               // the value tick on the axis edge is on by default
  .setVisible(false);                // keep it in the configuration, draw nothing
```

A level is a horizontal line across the plot with its name above it. It is measured on the left axis, so the chart must have one. A level outside the axis range is not drawn.

## How the chart is laid out

Margins are computed from the content, so a longer axis label such as `1,000,000` widens the left margin automatically. A margin you set with `setMargins` always wins, even if it clips something.

| Side | Without an explicit margin |
| --- | --- |
| top | 24 px for a title, plus the top axis (its size and 2 px) if there is one; 12 px with neither |
| left, right, bottom | the width or height of the axis on that side (line, ticks, labels, title) plus 2 px, otherwise 12 px |

Layers are drawn in this order, from back to front. Each layer is skipped when it has nothing to draw:

| # | Layer | Contents |
| --- | --- | --- |
| 1 | `background` | The frame |
| 2 | `plot` | The plot area fill |
| 3 | `bands` | Bands and zones |
| 4 | `grid` | Gridlines |
| 5 | `series` | Lines and markers |
| 6 | `levels` | Level lines, labels and value ticks |
| 7 | `axes` | Axis lines, ticks, labels and titles |
| 8 | `title` | The chart title |

Each layer is wrapped in `<g class="cl-chart-layer-NAME">`, so you can style or hide a whole layer from CSS.

Label sizes are estimated (about 6 px per character), not measured. The estimate errs on the generous side. If a label is still clipped, set the margin yourself.

## Styling

`component.css` uses these CSS variables, which the app theme normally provides:

| Variable | Used for |
| --- | --- |
| `--surface` | Plot area fill |
| `--surface-2` | Frame fill, default band color |
| `--text` | Title, ticks, axis lines |
| `--text-2` | Axis labels and titles, frame border, gridlines |
| `--border` | Default zone color |

The color of a series, band, zone or level comes from your configuration through inline custom properties (`--series-color`, `--series-width`, `--band-color`) and attributes, so no CSS class is generated per color. To restyle, override the rules for these classes:

`cl-chart-svg` · `cl-chart` · `cl-chart-plot` · `cl-chart-title` · `cl-chart-band` · `cl-chart-zone` · `cl-chart-grid-line` · `cl-chart-series-line` · `cl-chart-series-point` · `cl-chart-series--dashed` · `cl-chart-series--dotted` · `cl-chart-level` · `cl-chart-level-text` · `cl-chart-level-tick` · `cl-chart-level-tick-label` · `cl-chart-axis-line` · `cl-chart-axis-tick` · `cl-chart-axis-label` · `cl-chart-axis-title` · `cl-chart-axis-at-left|right|top|bottom`

Series without a color take one from a four-color palette, in order: `#2563EB`, `#16A34A`, `#D97706`, `#DC2626`.

## Errors

`render()` checks the whole configuration before it draws anything, and throws an `Error` whose message names the part that is wrong:

```text
Series "Web": data[1].x = "2026-01" does not fit the linear axis "bottom".
Series "Web" uses the y axis "right", which is not configured.
Level "Target" needs a "left" axis to be measured on.
Axis "left": option 'min' is required when type is 'linear'.
Chart is too small for its margins
```

Because the checks run first, you never get a chart with `NaN` coordinates. The builders and `Chart` also check what they can at once: `setSize` rejects bad sizes, and an axis rejects an unknown position, a missing range or a malformed band.

Text you pass in (titles, labels, series and level names) is escaped, and numbers are checked to be finite. Series and band colors are placed in an inline style, so they may not contain `;`, `{`, `}`, `<`, `>` or `url(`.

## Accessibility

The root `<svg>` has `role="img"` and an `aria-label` taken from the chart title. A chart without a title has no label, so set one. Series data is not available to assistive technology yet. If the data matters, show it in a table next to the chart.

## Limitations

- Levels are measured on the left axis only.
- A linear axis needs an explicit range. A range derived from the data is planned.
- There are no time axes, legend, tooltips or smoothing yet. Only line series exist.
- Text is measured by an estimate, not by the browser (see [layout](#how-the-chart-is-laid-out)).

## Developing

```sh
# from the Clementine repository root
./sprout-build.sh sprouts/chart               # writes sprouts/chart/dist/component.js and component.css
sour/sour.sh --headless sprouts/chart/tests   # runs the tests in Chromium
./lint.sh sprouts/chart
```

The JavaScript files are ordinary scripts, loaded in the order listed in [sprout.json](sprout.json). Nothing but the exports leaves the bundle.

```text
chart.js                 Chart: the public facade
js/
  types.js constants.js enums.js    shared typedefs, named layout constants, enums and the axis geometry table
  specs/                 configuration only: ChartSpec, AxisSpec, SeriesSpec, LevelSpec, and validateSpec
  builders/              the fluent classes: ChartAxis, ChartBand, ChartZone, ChartSeries, ChartLevel
  scale/                 LinearScale and BandScale: data value <-> pixel, and ticks
  layout.js              computeLayout: margins, plot rectangle, scales with pixel ranges
  axis.js                axis geometry and the Axis class
  layers/                one function per layer: (spec, layout) => SVG nodes
  svg/                   svgEl and serialize (safe element building), toPath, clipToPlot, and SvgSynthesizer
tests/                   Sour tests
docs/                    design notes
```

Rendering is a pipeline: the spec is validated, `computeLayout` produces a frozen layout, and each layer turns the spec and layout into elements. Layers never compute geometry, and the layout never produces output. The design notes explain the reasoning: [arch.md](docs/arch.md) (overview), [layout.md](docs/layout.md) (layout and layers), [axis.md](docs/axis.md) (axis geometry), [scales.md](docs/scales.md) (scales and ticks), [helper.md](docs/helper.md) (`svgEl`), [ids.md](docs/ids.md) (why there are no ids) and [chart-bugs.md](docs/chart-bugs.md) (the review that started the refactor).

To add a layer: write `(spec, layout) => nodes` in `js/layers/`, add it to `sprout.json` and `tests/sour.include`, and put it in the `LAYERS` array in `js/svg/synthesizer.js`. That array is the only place where drawing order is decided.

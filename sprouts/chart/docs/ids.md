# The id problem

Companion to [helper.md](helper.md) (the fix is in [section 8](helper.md#8-ids-the-problem-and-how-to-handle-it)) and [layout.md](layout.md), which uses `id="cl-plot-clip"` as an example. This note explains only the problem. The markup below is hand-written to show the effect and has not been run.

## 1. The short version

An `id` must be unique in the whole HTML page. A chart is drawn as inline SVG, so its ids live in the page, not in the chart. If two charts both write `id="cl-plot-clip"`, the page has two elements with the same id. The browser does not report this. Every `url(#cl-plot-clip)` goes to the first one in the page, and the second chart ends up using the first chart's clip path.

## 2. Where the chart uses ids

An id is needed whenever one element refers to another:

| Use | Definition | Reference |
|-----|------------|-----------|
| Clip series to the plot area | `<clipPath id="cl-plot-clip">` | `clip-path="url(#cl-plot-clip)"` |
| Gradient fill (area under a line) | `<linearGradient id="...">` | `fill="url(#...)"` |
| Arrowheads, point markers | `<marker id="...">` | `marker-end="url(#...)"` |
| Reuse a shape | `<symbol id="...">` or any element | `<use href="#...">` |
| Accessible name | `<title id="...">` | `aria-labelledby="..."` |

Today only the clip path is planned ([layout.md](layout.md)). The others are the usual next features, and they have the same problem.

## 3. What goes wrong

The rule is in the HTML and SVG specs: a duplicate id is invalid, and a reference such as `url(#x)` or `href="#x"` resolves to the **first element with that id in document order**. Browsers do not check the whole page for duplicates and do not warn.

Take two charts on one page. Both come from the same code, so both use the same id:

```html
<!-- chart A: 360 x 180, plot area x 42..340, y 14..150 -->
<svg width="360" height="180">
  <defs><clipPath id="cl-plot-clip"><rect x="42" y="14" width="298" height="136"/></clipPath></defs>
  <g clip-path="url(#cl-plot-clip)"> ...series... </g>
</svg>

<!-- chart B: 600 x 300, plot area x 50..580, y 20..260 -->
<svg width="600" height="300">
  <defs><clipPath id="cl-plot-clip"><rect x="50" y="20" width="530" height="240"/></clipPath></defs>
  <g clip-path="url(#cl-plot-clip)"> ...series... </g>      <!-- uses chart A's rect -->
</svg>
```

Chart B's series are clipped to `x 42..340, y 14..150`, which is chart A's plot area. Most of chart B's data is cut off. Chart B's own `<clipPath>` is never used.

The error also goes the other way. If the first chart has the larger plot area, the smaller chart is clipped to a rectangle bigger than its own plot, so nothing is cut off. Series can then draw over the axes and outside the plot. That is harder to notice than missing data.

## 4. Why it is easy to miss

- **Every chart works alone.** The id is only wrong when a second chart is on the page. A test or demo with one chart always passes.
- **Two identical charts look fine.** If both charts have the same size, the first chart's clip rectangle is the right one for the second. The bug first appears when someone changes a size or adds a different chart.
- **No error anywhere.** There is no exception, no console message, and the SVG is well-formed. The result is only wrong when you look at it.
- **It depends on page order.** Remove or reorder the first chart (a tab switch, a filtered list, a re-render of just one chart) and the second chart's clip can change to a different rectangle, so the picture changes without any change to the chart's own data.
- **It is not caught by escaping, quoting or number checks.** [`svgEl`](helper.md) makes the id attribute well-formed, but a well-formed duplicate is still a duplicate.

## 5. When it does not apply

- A chart saved as a standalone `.svg` file, or shown through `<img src>` or `<object>`: the file is its own document, and ids only have to be unique inside it.
- A page with exactly one chart that is never rendered twice. This is the case that makes the bug look like it does not exist.

Inline SVG in HTML is the normal case for this library, so the problem applies by default.

## 6. Cases that look different but are the same bug

- The **same chart rendered twice** into different containers, for example a dashboard card and a print view.
- A chart **re-rendered** into its container while the old one is still in the page (a transition, or code that appends before removing). For a moment there are two charts with the same ids.
- SVG strings from **server-side rendering**, stored or cached, and later put on one page. Each was fine when it was made.
- A **different layer** using the same short name for its own purpose, for example two features that both pick `id="clip"`. Layers cannot know each other's names without a shared rule.

## 7. What a fix has to do

Without choosing the fix, the requirements are:

1. Every id written by the chart is unique per rendered chart, not per chart type.
2. The definition and its references use the same generated value, so they cannot disagree.
3. The generation is in one place, not in each layer.
4. Output for tests stays stable (no random values unless they can be set).
5. A missing or duplicate id fails loudly in the chart's own tests, because the browser will not report it.

[helper.md section 8](helper.md#8-ids-the-problem-and-how-to-handle-it) proposes avoiding ids where possible (a nested `<svg>` clips without one) and otherwise giving each render a prefix from the synthesizer, plus a `checkIds` pass that throws on duplicates and dangling references.

## 8. How to see it

Render two charts of different sizes on one page, with the same code and no prefix, and compare each one with itself rendered alone. The second chart's series will be clipped to the first chart's rectangle. In the browser dev tools, `document.querySelectorAll('[id="cl-plot-clip"]').length` returns `2`, which should never be more than 1.

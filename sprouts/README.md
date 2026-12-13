<p align="center">
  <img src="../blossoms/sprouts-web.png" alt="Clementine Sprouts: seedlings growing from the soil" width="480">
</p>

<h1 align="center">
  <img src="../florets/sprouts.svg" alt="" width="40" height="40" align="absmiddle">
  Clementine Sprouts
</h1>

<p align="center"><em>Reusable UI components for Clementine apps.</em></p>

<p align="center">
  <a href="https://github.com/paraskoff/clementine/actions/workflows/ci.yml"><img src="https://github.com/paraskoff/clementine/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
</p>

Sprouts are reusable UI components that can be developed as several small JavaScript and CSS files, then assembled for use in Clementine apps.

## Building a Sprout

A Sprout project contains a `sprout.json` manifest. For example:

```text
my-sprout/
├── sprout.json
├── src/
│   ├── helpers.js
│   ├── formatting.js
│   └── render.js
├── css/
│   ├── base.css
│   └── theme.css
└── dist/                 # generated
    ├── component.js
    └── component.css
```

Example `sprout.json`:

```json
{
  "name": "data-grid",
  "version": "1.0.0",
  "exports": [
    { "type": "function", "name": "renderComponent" }
  ],
  "scripts": [
    "src/helpers.js",
    "src/formatting.js",
    "src/render.js"
  ],
  "styles": [
    "css/base.css",
    "css/theme.css"
  ],
  "output": "dist"
}
```

`name`, `exports`, and `scripts` are required. `styles` defaults to `component.css` when that file exists, otherwise to an empty list. `output` defaults to `dist`. All paths are relative to the Sprout directory; source paths may use `..` to refer to shared files.

JavaScript files are ordinary scripts, not ES modules. List them in dependency order: helpers first, then code that uses those helpers.

### Exports

`exports` lists everything the Sprout makes public. Each item is registered on the global `Sprouts` namespace:

| Field | Meaning |
| --- | --- |
| `type` | `"class"` (default) or `"function"` |
| `name` | The class or function declared in any listed script |
| `as` | Public name on `Sprouts`. Defaults to `name` for classes and to the PascalCase Sprout name for functions |

A function export is registered as `{ render: fn }`, so `{ "type": "function", "name": "renderComponent" }` in the `data-grid` Sprout becomes `Sprouts.DataGrid.render(props)`. A class export is registered as the class itself.

A Sprout with a fluent API can export several classes:

```json
{
  "name": "chart",
  "version": "1.0.0",
  "exports": [
    { "name": "Chart" },
    { "name": "ChartAxis" },
    { "name": "ChartLevel", "as": "Level" }
  ],
  "scripts": ["src/scales.js", "src/axis.js", "src/level.js", "src/chart.js"],
  "styles": ["component.css"],
  "output": "dist"
}
```

An app then writes:

```js
const chart = new Sprouts.Chart()
  .setTitle("Monthly Sales")
  .configureAxis(new Sprouts.ChartAxis("linear")
    .setPosition("left")
    .setRange(500000, 10000000)
    .setTitle("Income"));
```

The build fails if a listed export has no matching declaration in any script, if a public name appears twice, or if a name is not a valid JavaScript identifier. At load time, the bundle throws if `Sprouts.<name>` is already defined by another Sprout.

All assembled JavaScript files execute inside one private IIFE (function scope). Top-level helpers and classes that are not listed in `exports` are private to that Sprout bundle unless you explicitly attach them to the global object. This is API encapsulation, not a security boundary: code running in the page can still inspect or modify public objects and shared browser APIs.

The builder provides the shared `escapeHTML(value)` helper to every Sprout.

CSS files are concatenated in manifest order. The build writes exactly two distribution files: `component.js` and `component.css`.

From the Clementine repository root, run:

```sh
./sprout-build.sh path/to/my-sprout
```

Options:

```text
--out DIR    Override the output directory (relative to the Sprout directory)
--check      Validate the manifest and source files without writing output
--help       Show command help
```

The builder requires Python 3.7 or newer and has no third-party dependencies. Builds are deterministic: unchanged inputs produce byte-identical output.

**Current limitation:** the builder concatenates ordinary scripts in the order listed. It does not resolve ES module `import`/`export`, transpile modern JavaScript, or minify the output. Exported functions and classes must be named declarations; anonymous exports and module syntax are not supported.

Nursery can still export a single-file, function-style Sprout as before. Use `exports` with `type: "class"` items for multi-file Sprouts that expose a class-based public API.
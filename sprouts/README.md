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
  "entry": "src/render.js",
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

`name`, `entry`, and `scripts` are required. `styles` defaults to `component.css` when that file exists, otherwise to an empty list. `output` defaults to `dist`. All paths are relative to the Sprout directory; source paths may use `..` to refer to shared files.

JavaScript files are ordinary scripts, not ES modules. List them in dependency order: helpers first, then code that uses those helpers. The `entry` file is the file that declares the Sprout's public API and must also appear in `scripts` (usually last).

### Function-style Sprouts (default)

When `export` is omitted, the builder preserves the original Nursery-compatible contract. The entry file must declare `function renderComponent(props)`, which is registered as `MyComponents.DataGrid.render` (the namespace is derived from the kebab-case Sprout name).

```json
"export": { "type": "function", "name": "renderComponent" }
```

The explicit form above is optional; omitting it has exactly the same behavior.

### Class-style Sprouts

For components with a builder or fluent API, declare the public class in the entry file and specify it in `export`:

```json
{
  "name": "chart",
  "version": "1.0.0",
  "entry": "src/chart.js",
  "export": { "type": "class", "name": "Chart" },
  "scripts": [
    "src/scales.js",
    "src/axis.js",
    "src/grid.js",
    "src/renderer.js",
    "src/chart.js"
  ],
  "styles": ["component.css"],
  "output": "dist"
}
```

The entry file declares `class Chart { ... }`. The builder registers it as `MyComponents.Chart`, so an app can use `new MyComponents.Chart()`.

All assembled JavaScript files execute inside one private IIFE (function scope). Top-level helpers and classes such as `Axis`, `Grid`, `Scale`, and `Renderer` are therefore private to that Sprout bundle unless you explicitly attach them to the global object. Only the configured public class is registered on `MyComponents`. Different Sprout bundles have separate scopes. This is API encapsulation, not a security boundary: code running in the page can still inspect or modify public objects and shared browser APIs.

The builder provides the shared `escapeHTML(value)` helper to both export styles. It validates that the configured function or class declaration appears in the entry file.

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

**Current limitation:** the builder concatenates ordinary scripts in the order listed. It does not resolve ES module `import`/`export`, transpile modern JavaScript, or minify the output. The configured public function/class must be a named declaration in the entry file; anonymous exports and module syntax are not supported.

Nursery can still export a single-file, function-style Sprout as before. Existing manifests that omit `export` continue to build unchanged. Use `export.type: "class"` for multi-file Sprouts that expose a class-based public API.
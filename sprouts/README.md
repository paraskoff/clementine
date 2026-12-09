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

JavaScript files are ordinary scripts, not ES modules. List them in dependency order: helpers first, then code that uses those helpers. The entry file must declare `function renderComponent(props)`. The builder places all scripts in one private scope, provides the shared `escapeHTML(value)` helper, and registers the renderer as `MyComponents.DataGrid.render` (the name is derived from the kebab-case Sprout name).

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

**Current limitation:** the first builder version concatenates ordinary scripts in the order listed. It does not resolve `import`/`export`, transpile modern JavaScript, or minify the output.

Nursery can still export a single-file Sprout as before. Use this builder when you want to maintain the source as multiple files.
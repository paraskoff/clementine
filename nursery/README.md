<p align="center">
  <img src="../blossoms/sprouts-nursery-web.png" alt="Sprouts Nursery: a greenhouse with seedlings in terracotta pots and orange trees" width="480">
</p>

<h1 align="center">
  <img src="../florets/nursery.svg" alt="" width="40" height="40" align="absmiddle">
  Sprouts Nursery
</h1>

<p align="center"><em>The place where Clementine sprouts (reusable components) are planted, watered and picked.<br>
A live workbench: write a component, see it on a phone-sized screen, export it.</em></p>

<p align="center">
  <a href="https://github.com/paraskoff/clementine/actions/workflows/ci.yml"><img src="https://github.com/paraskoff/clementine/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
</p>

Sprouts Nursery is itself a Clementine app, built into **one standalone HTML file** with no external requests. Open it in a
browser (or import the ZIP into [Crate](../crate/README.md)) and you get six tabs (five code editors and a README) and a live preview.

## What you can do

- **Edit** the component's JavaScript, CSS, action handlers, sample data, tests and README, with syntax colouring and a formatter for each.
- **Preview** it live, in a sandboxed frame, as a phone (375 px), tablet (768 px) or fluid desktop, in any of Clementine's
  palettes, in light or dark mode.
- **See mistakes at once**: syntax errors, bad JSON and runtime errors appear under the editor, and the last working preview stays on screen.
- **Export** a ready-to-use ZIP: the component, a demo app that uses it, your tests and your README.

## Quick start

```sh
./build.sh nursery                # out/sprouts-nursery.html
./build.sh nursery --zip          # also out/sprouts-nursery.zip (minified, for Crate)
```

Open `out/sprouts-nursery.html`. **Keep the file name stable**: it is the app id.

## The six tabs

They follow the order of the work: decide the data, render it, make it interactive, test it, style it, document it. Every tab has a
book button next to the format button: it opens a cheat sheet for that tab.

| Tab | What it holds |
|---|---|
| **Props** | The JSON props passed to `renderComponent` (the panel is titled "Component data"). Change them to try other content. |
| **JavaScript** | `renderComponent(props)`: pure, returns an HTML string. `escapeHTML` is provided. |
| **Actions** | An object of handlers (`{ "grid.sort"(ctx) { … } }`) that change the test state; the preview redraws after each one. |
| **Tests** | [Sour](../sour/README.md) tests for the component. They run in their own sandboxed frame; `component.root`, `component.render(props)`, `component.state` and `await component.confirm(true)` give them the live component. Every test starts from the Props tab data. |
| **CSS** | The component's styles. Above the editor, the paint pots show the colour tokens of the active palette and mode; click one to copy `var(--token)`. |
| **README** | Documentation that goes into the exported package. |

`Ctrl`/`Cmd` + `Enter` runs the preview immediately (in the Tests tab, it runs the tests); otherwise the preview updates when you stop typing.

## What the export contains

```
components/<name>.js        your renderComponent, wrapped as MyComponents.<Name>.render
components/<name>.css       your CSS
tests/<name>.nursery-tests.js  the Tests tab (uses the Nursery's `component` helper)
apps/<name>-demo/           manifest.json, app.js (createApp using the component), app.css, props.json
README.md                   the README tab
```

Drop the folders into a Clementine project and build the demo with `./build.sh apps/<name>-demo`.

The tests file starts with a comment: `component` is the Nursery's test helper, not part of Sour. The file is for the Nursery's
Tests tab. `./build.sh --tests` bundles only `*.test.js` files from an app's `tests/` folder, so it does not run this one. For
tests that run in your app, write `tests/app.test.js` (see the [Herbarium: Tests](../docs/herbarium/herbarium-4-tests.html) guide).

## How this folder is organised

It is a normal Clementine app, split into files that `manifest.json` lists in order (see "Splitting an app into several
files" in the [developer guide](../docs/DEVELOPER_GUIDE.md)). A file can only use what the files before it defined, so
`createApp` comes last.

| File | What it does |
|---|---|
| `body.html` | The header (with the Nursery logo, inlined from `florets/nursery.svg`), the six editor panels, the cheat-sheet popup and the preview |
| `css/nursery.css`, `theme-bridge.css`, `editor.css` | Layout, the bridge to Clementine's colour tokens, and the editor tabs |
| `js/boot.js` | Shows start-up errors in the diagnostics panel |
| `js/defaults.js`, `js/sour-src.js` | **Generated**: the starter component and the source of Sour (see below) |
| `js/tests-runner.js` | Runs the Tests tab in a sandboxed frame and shows the results |
| `js/cheatsheets.js` | The text of the cheat sheets |
| `js/paintpots.js` | The paint pots of the CSS tab |
| `js/highlight.js` | The syntax highlighter |
| `js/editors.js` | Line gutters, tabs, diagnostics, CSS check |
| `js/format.js` | Formatters for HTML, JavaScript, CSS and JSON |
| `js/export.js` | Builds the export ZIP |
| `js/preview.js` | The preview frame: viewport, theme, building and messaging |
| `app.js` | `Clementine.createApp`: state and actions |
| `defaults/` | The starter component as real files (a data grid) |
| `tests/` | Sour tests for the formatters, the starter component and the app |

The preview frame gets Clementine's CSS from the page's first `<style>` element, so it always matches the framework
version and palettes of the build.

### Changing the starter component

Edit the files in `defaults/`, then regenerate the constant the app reads (the build cannot embed plain files, and
minifying would damage code in the page):

```sh
python3 nursery/gen-defaults.py            # rewrite js/defaults.js and js/sour-src.js
python3 nursery/gen-defaults.py --check    # fail if it is out of date (./test.sh does this)
```

## Tests

```sh
./build.sh nursery --tests
./sour/sour.sh --headless out/sprouts-nursery.test.html
```

`./test.sh` runs them together with everything else. The Tests tab runs Sour in a sandboxed frame, and headless Chrome's virtual time never
loads such a frame unless sandboxed frames share the page's process, so `test.py` adds `--disable-features=IsolateSandboxedIframes` to
`SOUR_BROWSER_ARGS` for this one run. Do the same if you run the command above by hand.

## Limits

- The preview runs in a sandboxed `iframe`: it has its own origin, so a component cannot read the Nursery's page or its stored data.
- Errors thrown inside Clementine itself while it loads are not shown in the diagnostics panel (it loads before the Nursery's files).

Back to the [Clementine README](../README.md) · [Developer guide](../docs/DEVELOPER_GUIDE.md) · [Herbarium: Components](../docs/herbarium/herbarium-5-components.html)

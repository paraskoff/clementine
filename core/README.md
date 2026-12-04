<p align="center">
  <img src="../blossoms/core-web.png" alt="Clementine: a segment of clementine" width="480">
</p>

<h1 align="center">
  <img src="../florets/clementine.svg" alt="" width="40" height="40" align="absmiddle">
  Clementine
</h1>

<p align="center">
  <a href="https://github.com/paraskoff/clementine/actions/workflows/ci.yml"><img src="https://github.com/paraskoff/clementine/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
</p>

A small framework for **single-file web apps** that you build on a laptop and run on a phone (for example inside
[Crate](https://github.com/paraskoff/crate), the Android app that hosts them). You write the data, markup and actions; Clementine provides saving, light/dark themes with pastel palettes, modals,
toasts, backup and restore, optional cloud sync (Google Sheets, GitHub file, GitHub Gist), a settings screen, and a test
framework called **Sour**.

- **Mobile-first, offline-first.** Phone layout first; local state is the source of truth; the output is one HTML file with
  no external requests.
- **No Node.js.** Building needs only Python 3.7 or newer (standard library, nothing to install). Tests need Chromium or Chrome (GitHub Actions runs them on every push and pull request: see `.github/workflows/ci.yml`).
- **Plain JavaScript.** State in, HTML out, actions change state. No virtual DOM, no web components, no bundler.

```js
Clementine.createApp({
  id: "hello",
  state: { todos: [] },
  render: ({ state, html }) => html`<ul class="cl-list">${state.todos.map((t) => html`<li class="cl-item">${t.text}</li>`)}</ul>`,
  actions: { "todo.add": ({ state, form }) => { state.todos.push({ text: form.text }); } }
});
```

## Quick start

```sh
./new.sh hello                  # apps/hello: a working to-do app and a test
./new.sh hello --i18n           # the same, ready for several languages
./build.sh apps/hello           # out/hello.html  (one standalone file)
./build.sh apps/hello --zip     # also out/hello.zip (for Crate: minified index.html + manifest.json + icon; implies --min)
./test.sh                       # all tests, headless
```

Open `out/hello.html` in a browser, or send the ZIP to your phone and import it in [Crate](https://github.com/paraskoff/crate). **Keep the file name stable** (it becomes the
app id, which decides where the data lives).

New here (or teaching someone)? Start with Clementine Herbarium, the illustrated guides: [docs/herbarium/index.html](../docs/herbarium/index.html).
Next: [docs/DEVELOPER_GUIDE.md](../docs/DEVELOPER_GUIDE.md) (it also says what [1.x promises](../docs/DEVELOPER_GUIDE.md#14-versioning-and-stability); releases are listed in the [changelog](../CHANGELOG.md)). A live gallery of every component in every palette and mode is in
`../docs/kitchen-sink.html`. A complete example app is in `../examples/showcase/`. To write and preview your own components, use the [Clementine Nursery](../nursery/README.md).

## Commands

| Command | What it does |
|---|---|
| `./new.sh <id> [--dir apps] [--name "Title"] [--i18n]` | Scaffold an app (`--i18n`: ready for several languages) |
| `./build.sh <app-dir>` | Build `out/<id>.html` |
| `./build.sh <app-dir> --zip --tests` | Also `out/<id>.zip` (minified) and `out/<id>.test.html` |
| `./build.sh <app-dir> --min` | Also `out/<id>.min.html`: comments, blank lines and indentation removed (add `--tests` for `out/<id>.min.test.html`) |
| `./build.sh <app-dir> --shake` | Leave out framework modules the app does not use (dates; sync and forms when the app sets `sync: false`) and print what was dropped |
| `./build.sh <app-dir> --palette mint --palettes mint,sky --only-sync github,gist` | Default palette, bundle fewer palettes or sync providers (smaller file) |
| `./build.sh --lib` | Regenerate `dist/clementine.css` and `dist/clementine.js` (for pasting into a hand-written page) |
| `./build.sh --kitchen-sink` | Regenerate `docs/kitchen-sink.html` |
| `./sour/sour.sh [--headless] <test-dir or page.html>` | Run tests ([sour/README.md](../sour/README.md)) |
| `./test.sh [--verbose] [--grep TEXT]` | Rebuild `dist/`, then run every suite headless: the Python tests, Sour's and Clementine's own tests, every example app that has a `tests/` folder, every guide, and a freshly scaffolded app |
| `./herbarium/publish.sh` | Build every Clementine Herbarium guide and copy the pages to `docs/herbarium/` |

`build.sh`, `sour/sour.sh`, `new.sh` and `test.sh` are thin wrappers: the work is done by `build.py`, `sour/sour.py`, `new.py` and
`test.py` (Python 3.7 or newer, standard library only; no `zip` command needed either). Only `herbarium/publish.sh` is a real shell
script (POSIX `sh`, it runs under `dash`).
Build output is deterministic: the same sources give the same bytes.
An app can list several JS, CSS and body files in `manifest.json`: see "Splitting an app into several files" in the
[developer guide](../docs/DEVELOPER_GUIDE.md).

## Good to know

- Data lives in the page's `localStorage`; a backup file (Settings > Backup) is how you move or restore it.
- Sync is last-write-wins by timestamp, with the previous local data kept for "Restore previous data". `Clementine.sync.mergeById`
  merges lists by `id` but does not propagate deletions. See the guide, chapter 6.
- Sync tokens are stored on the device in plain `localStorage`. Use narrowly scoped tokens.
- State is JSON-like; `Date`, `Map` and `Set` inside state are not tracked. Store dates as ISO strings.
- Persistence is `localStorage` (about 5 MB). It sits behind a small adapter (`persist.adapter`), so IndexedDB can be added later
  without changing apps.
- The built file is not minified (it stays debuggable); the showcase is about 135 KB, of which roughly 30 KB is the eight palettes.
  Use `--palettes` and `--only-sync` to trim.

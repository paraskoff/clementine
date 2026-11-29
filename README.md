# Clementine

A small framework for **single-file web apps** that you build on a laptop and run on a phone (for example inside the Crate
hub app). You write the data, markup and actions; Clementine provides saving, light/dark themes with pastel palettes, modals,
toasts, backup and restore, optional cloud sync (Google Sheets, GitHub file, GitHub Gist), a settings screen, and a test
framework called **Sour**.

- **Mobile-first, offline-first.** Phone layout first; local state is the source of truth; the output is one HTML file with
  no external requests.
- **No Node.js.** Building is a POSIX shell script. Nothing to install. Tests need Chromium or Chrome.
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
./build.sh apps/hello           # out/hello.html  (one standalone file)
./build.sh apps/hello --zip     # also out/hello.zip (Crate import: minified index.html + manifest.json + icon; implies --min)
./test.sh                       # all tests, headless
```

Open `out/hello.html` in a browser, or send it to your phone and import it. **Keep the file name stable** (it becomes the
app id, which decides where the data lives).

New here (or teaching someone)? Start with the illustrated guides for kids: [docs/kids-home.html](docs/kids-home.html).
Next: [docs/DEVELOPER_GUIDE.md](docs/DEVELOPER_GUIDE.md). A live gallery of every component in every palette and mode is in
`docs/kitchen-sink.html`. A complete example app is in `examples/showcase/`.

## Guides for kids

Open [docs/kids-home.html](docs/kids-home.html) in a browser: a learning path, progress tracker and glossary that link the guides below.

| Level | Guide | What it teaches |
|---|---|---|
| 1 | [Clementine for Kids](docs/clementine-for-kids.html) | The big idea (state, render, actions), building Snack Votes, many frames and pop-up forms |
| 2 | [Styles for Kids](docs/clementine-styles-for-kids.html) | Classes, colour variables and palettes, a live tour of every component, layout helpers |
| 3 | [Testing for Kids](docs/clementine-testing-for-kids.html) | Testing with Sour, fakes, test-first, and a playground that runs real tests |
| 4 | [Pro Tips for Kids](docs/clementine-pro-tips-for-kids.html) | Custom components, cloud sync (Gist, GitHub file, Google Sheets), 23 tips |

The first guide is a hand-written page. The others are Clementine apps whose source is in `examples/` (`kids-home`, `styles-for-kids`,
`testing-for-kids`, `pro-tips-for-kids`); the files in `docs/` are generated copies. Regenerate one with
`./build.sh examples/<name>` and copy `out/<name>.html` to `docs/`. The testing guide ships as a test build
(`./build.sh examples/testing-for-kids --tests`, copy `out/testing-for-kids.test.html`) because it has Sour on the page; run its own
tests with `./sour/sour.sh --headless --grep guide out/testing-for-kids.test.html`.

## Commands

| Command | What it does |
|---|---|
| `./new.sh <id> [--dir apps] [--name "Title"]` | Scaffold an app |
| `./build.sh <app-dir>` | Build `out/<id>.html` |
| `./build.sh <app-dir> --zip --tests` | Also `out/<id>.zip` (minified) and `out/<id>.test.html` |
| `./build.sh <app-dir> --min` | Also `out/<id>.min.html`: comments, blank lines and indentation removed (add `--tests` for `out/<id>.min.test.html`) |
| `./build.sh <app-dir> --shake` | Leave out framework modules the app does not use (dates; sync and forms when the app sets `sync: false`) and print what was dropped |
| `./build.sh <app-dir> --palette mint --palettes mint,sky --only-sync github,gist` | Default palette, bundle fewer palettes or sync providers (smaller file) |
| `./build.sh --lib` | Regenerate `dist/clementine.css` and `dist/clementine.js` (for pasting into a hand-written page) |
| `./build.sh --kitchen-sink` | Regenerate `docs/kitchen-sink.html` |
| `./sour/sour.sh [--headless] <test-dir or page.html>` | Run tests ([sour/docs/SOUR.md](sour/docs/SOUR.md)) |
| `./test.sh` | Rebuild `dist/` and run every suite headless |

All scripts are strictly POSIX `sh` (they run under `dash`) and need only `cat`, `awk`, `sed` and `cksum` (plus `zip` for `--zip`).
Build output is deterministic: the same sources give the same bytes.

## Layout

```
build.sh new.sh test.sh template.html     tooling
src/        order.txt (load order), core/, ui/, data/, css/, themes/, assets/
dist/       clementine.css, clementine.js (generated; committed for pasting into any page)
sour/       the test framework (sour.js, sour.sh, runner page, docs, self-tests)
test/       Clementine's own tests
examples/   showcase (Reading List app) and its tests, plus the kids guides (kids-home, styles-for-kids, testing-for-kids, pro-tips-for-kids)
docs/       developer guide, kitchen sink, guides for kids, Apps Script for Google Sheets sync
apps/       your apps (any folder works: build.sh takes a path)
out/        build output (git-ignored)
```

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

## Moving this folder into its own repository

Everything here is self-contained. Copy or move the folder, then:

```sh
cd clementine && git init && git add -A && git commit -m "Clementine 0.1.0"
```

`out/` is ignored; `dist/` is meant to be committed. Put your own apps in `apps/` (or keep them in a separate repository and call
`./build.sh /path/to/app`).

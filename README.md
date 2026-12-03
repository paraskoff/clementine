<p align="center">
  <img src="docs/logo.svg" alt="Clementine logo: a clementine with a leaf" width="128" height="128">
</p>

<h1 align="center">Clementine</h1>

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

New here (or teaching someone)? Start with Clementine Grove, the illustrated guides: [docs/grove/grove-0-home.html](docs/grove/grove-0-home.html).
Next: [docs/DEVELOPER_GUIDE.md](docs/DEVELOPER_GUIDE.md) (it also says what [1.x promises](docs/DEVELOPER_GUIDE.md#14-versioning-and-stability); releases are listed in the [changelog](CHANGELOG.md)). A live gallery of every component in every palette and mode is in
`docs/kitchen-sink.html`. A complete example app is in `examples/showcase/`.

## Clementine Grove (the guides)

Open [docs/grove/grove-0-home.html](docs/grove/grove-0-home.html) in a browser: a learning path, progress tracker and glossary that link the guides below.
Written so that a curious beginner can follow, and a grown-up can too.

| Guide | What it teaches |
|---|---|
| 1 [Basics](docs/grove/grove-1-basics.html) | The big idea (notebook, artist, buttons), a live playground, building and testing Snack Votes |
| 2 [Looks](docs/grove/grove-2-looks.html) | Stickers (classes), paint pots (colour variables), palettes and dark mode, layout helpers |
| 3 [Bigger apps](docs/grove/grove-3-bigger-apps.html) | Many frames, forms in pop-ups, toasts and questions, data that stays on one device |
| 4 [Tests](docs/grove/grove-4-tests.html) | Testing with Sour, fakes, test-first, a playground that runs real tests, running tests like a pro |
| 5 [Components](docs/grove/grove-5-components.html) | Build your own components: a range meter, a smart arrow, a star rating |
| 6 [Sync](docs/grove/grove-6-sync.html) | Cloud sync with a Gist, a GitHub file or Google Sheets, and who wins when devices disagree |
| 7 [Tips](docs/grove/grove-7-tips.html) | A cookbook of tips, filtered by topic |

The guides are Clementine apps. Their source is in `examples/grove-<n>-<topic>/` (and the Snack Votes app they build is
`examples/snack-votes/`; `examples/snack-votes-languages/` is the same app with English and Bulgarian, from Bigger apps). The files in
`docs/grove/` are generated.

- Shared code, styles and the list of guides live in `examples/grove-shared/`. Each guide's `manifest.json` lists the shared
  files it includes before its own `app.js`, `app.css` and `body.html` (see "Splitting an app into several files" in the
  developer guide), so nothing is generated or copied: edit a file once and every guide follows.
- `./grove-publish.sh` builds every guide and copies the pages to `docs/grove/`. The tests guide is published as a test build,
  because it has Sour on the page.
- Run a guide's tests with `./build.sh examples/grove-2-looks --tests` and `./sour/sour.sh --headless out/grove-2-looks.test.html`.
  The tests guide needs `--grep guide`: `./sour/sour.sh --headless --grep guide out/grove-4-tests.test.html`.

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
| `./sour/sour.sh [--headless] <test-dir or page.html>` | Run tests ([sour/docs/SOUR.md](sour/docs/SOUR.md)) |
| `./test.sh [--verbose] [--grep TEXT]` | Rebuild `dist/`, then run every suite headless: the Python tests, Sour's and Clementine's own tests, every example app that has a `tests/` folder, every guide, and a freshly scaffolded app |
| `./grove-publish.sh` | Build every Clementine Grove guide and copy the pages to `docs/grove/` |

`build.sh`, `sour/sour.sh`, `new.sh` and `test.sh` are thin wrappers: the work is done by `build.py`, `sour/sour.py`, `new.py` and
`test.py` (Python 3.7 or newer, standard library only; no `zip` command needed either). Only `grove-publish.sh` is a real shell
script (POSIX `sh`, it runs under `dash`).
Build output is deterministic: the same sources give the same bytes.
An app can list several JS, CSS and body files in `manifest.json`: see "Splitting an app into several files" in the
[developer guide](docs/DEVELOPER_GUIDE.md).

## Layout

```
build.sh new.sh test.sh template.html     tooling (thin wrappers; the code is build.py, new.py and test.py)
templates/  the app that new.sh copies (app/), and the files that --i18n lays over it (app-i18n/)
src/        order.txt (load order), core/, ui/, data/, css/, themes/, assets/
dist/       clementine.css, clementine.js (generated; committed for pasting into any page)
sour/       the test framework (sour.js, sour.py and its sour.sh wrapper, runner page, docs, self-tests)
test/       Clementine's own tests
examples/   showcase (Reading List app) and its tests, the Clementine Grove guides (grove-*, grove-shared) and snack-votes
docs/       developer guide, kitchen sink, docs/grove (the guides), Apps Script for Google Sheets sync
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
cd clementine && git init && git add -A && git commit -m "Clementine 1.0.0"
```

`out/` is ignored; `dist/` is meant to be committed. Put your own apps in `apps/` (or keep them in a separate repository and call
`./build.sh /path/to/app`).

## Licence

MIT. See [LICENSE](LICENSE). Release notes are in the [changelog](CHANGELOG.md).

# Changelog

All notable changes to Clementine. Versions follow [semantic versioning](https://semver.org); what the promise covers is
described in the [Developer Guide](docs/DEVELOPER_GUIDE.md#14-versioning-and-stability).

## Unreleased

### Added

- **`./lint.sh`** (`lint.py`) checks that every `.js` file of the repository parses, and that no `*.test.js` file leaves an `it.only`
  behind. It reads each file in the headless browser Sour already uses (never runs it), so there is still no Node, and it prints
  `file:line:column message`. `./test.sh` runs it first.
- **BioMarkers** (`grove/biomarkers`, 1.0.0): track blood biomarkers over time with lab-specific, date-versioned reference
  ranges and trends; icon-only interface; Google Sheets sync through the framework.
- **Multiple languages (i18n).** An app lists extra languages in an `i18n` block of `manifest.json` and keeps its text in
  `locales/<id>.json`; `t("key", { name })` gives the text in the language the user picked. Settings gets a *Language*
  selector (System default or a language) when a build has two or more; the change applies at once, without a reload, and is
  saved apart from the app's data (not backed up, not synced). Clementine's own text (Settings, Backup, Sync, dialogs) is
  translated once, in `core/locales/` (English and Bulgarian), and an app can override any `cl.*` key. `build.sh` bundles only the
  selected languages (the default one is always included): `--locales bg,de` for one build, `--lenient`, `--allow-partial-framework`.
  `shell.title` may be a function. An app without an `i18n` block builds and behaves as before. See "Localization" in the
  Developer Guide; the Snack Votes (languages) example and Bigger apps (chapter 6) show it. The text of sync providers is not
  translated yet.
- **Plural forms, numbers and dates by language.** A message can be an object of plural forms (`{ "one": ..., "other": ... }`,
  exact numbers as `"=0"`); `t("votes", { count })` picks one with `Intl.PluralRules`. `app.i18n.formatNumber`, `formatCurrency`
  and `formatDate` use the language in use, and `Clementine.dates.human` and `relative` follow it too (`relative` is now
  translated, and says "1 day ago" instead of "1 days ago" where it applies).
- **`./new.sh my-app --i18n`** creates the same to-do app ready for several languages (`locales/en.json`, `t()`, and a comment
  that says how to add one).

- **GitHub Actions** (`.github/workflows/ci.yml`), on every push to `main` and every pull request: the Python tests on Python 3.7,
  3.10 and 3.13; Sour's own tests; and the whole of `./test.sh` (framework, examples, guides), followed by a check that the
  committed `dist/` and kitchen sink are up to date.
- `sour.sh` reads extra browser flags from `SOUR_BROWSER_ARGS` (for example `--no-sandbox`, which Chrome needs when it runs as
  root or in a container).
- `templates/app/`: the app that `new.sh` copies, as plain files (it used to be text inside the script).
- `docs/logo.svg`, a clementine logo, shown at the top of the README.

### Changed

- **A test file that does not load can no longer hide.** Before, a typo in a `*.test.js` file (the Basics guide had one) made Sour
  find no tests, and the run still passed. Now Sour names the file and the line (`LOAD ERROR tests/app.test.js:155:6 ...`), shows it as
  a failure, counts it in `loaderrors=` on the `RESULT` line and exits 2; the other files still run. Each test file is its own
  `<script>` (in `build.py --tests` and in `sour.py`). A file that registers no test, and a run in which no test ran (for example a
  `--grep` that matches nothing), also exit 2; `--allow-empty` accepts an empty run. Exit code 2 now means "no trustworthy result".
- **Apps moved.** Deadlines and Orders are now in `grove/` (`grove/deadlines`, `grove/sell-orders`), both at version 1.0.0; the Orders app
  id is now `sell-orders`. The showcase moved from `examples/showcase` to `docs/examples/showcase`. Links to Crate point to the
  `crate/` folder.
- **Sprouts Nursery drops its old names.** The app id is `sprouts-nursery` (build output `out/sprouts-nursery.*`), the actions are
  `nursery.*` and the stylesheet is `css/nursery.css`; "Studio", "Lab" and "Clementine Nursery" no longer appear in its source.
- **Herbarium for beginners.** Basics has a new chapter on `ctx.data` and the `data-*` tags (with a live "backpack" lab, a
  trace diagram, the four meanings of "data" and the tags Clementine reads); Components explains props, sprouts, Sprouts
  Nursery versus an app and how to move a sprout into an app; Looks has a panel recipe (borders, `overflow`, flexbox) with a
  live lab; the home page has a map of the Clementine family. Bigger apps now teaches with Chores only, and the guides no
  longer name the Deadlines and Orders apps. Every guide has a "Jump to"
  chapter box, and a botanical look: new guide pictures, leaf-and-stem diagrams, plate-style figures and new `icon.png`
  files (`herbarium/make_icons.py` redraws them, and exports the artwork to `florets/herbarium/`). The guides name each other by topic (Basics, Looks…), and the header logo is the picture of the guide. Clementine Nursery is called Sprouts Nursery in the docs.
- **Sprouts Nursery has a Tests tab, cheat sheets and paint pots.** The Tests tab runs Sour tests against the live component in
  a sandboxed frame (`component.root`, `component.render(props)`, `await component.confirm(true)`); the export includes them.
  Every tab has a cheat-sheet button, and the CSS tab shows the colour tokens of the active palette and mode.
- **Sprouts Nursery tabs follow the workflow:** Props, JavaScript, Actions, Tests, CSS, README.
- **The Developer Guide lists the `data-*` attributes** Clementine reads, and says every other one is yours.
- **One Snack Votes sample.** `herbarium/samples/snack-votes-languages` is now `herbarium/samples/snack-votes` (English and
  Bulgarian); the English-only copy is gone. Basics still teaches the English-only steps.

- **`new.sh` and `test.sh` are thin wrappers too**, around `new.py` and `test.py` (Python 3.7 or newer, standard library only).
  `new.sh` writes exactly the same files as before. `herbarium/publish.sh` is now the only real shell script.
- **`./test.sh` finds every example that has a `tests/` folder by itself.** A new example's tests can no longer be forgotten.
  It now also runs Orders (plain, shaken and minified), which was not tested before, builds and tests a freshly scaffolded
  app, and ends with a summary that names any failed step.
- **Deadlines and Orders are split into several files** (`js/helpers.js`, `js/components.js`, `js/actions.js` and so on, with
  `app.js` last), following the same recipe as the Chores example. Behaviour, ids and saved data are unchanged: the old and new
  builds were compared (action and function source, and the HTML of every frame for many states). New tests cover their
  helpers. The guides that teach from them (Bigger apps, Components) describe the new layout.

### Fixed

- `./new.sh --help` no longer prints a stray `set -eu` line at the end.

## 1.0.0 - 2026-11-30

The first stable release.

### Added

- **Apps in several files.** `manifest.json` can list the `scripts`, `styles` and `body` files of an app, in order. The paths
  may point outside the app folder, so apps can share files. See "Splitting an app into several files" in the Developer Guide.
- **Clementine Herbarium**, eight illustrated guides for beginners (basics, looks, bigger apps, tests, components, sync, tips),
  with a home page, a progress tracker, a glossary and live playgrounds. They replace the four "for Kids" guides and are
  Clementine apps themselves (`herbarium/<n>-<topic>`, shared files in `herbarium/shared`). Two sample apps go with them:
  `herbarium/samples/snack-votes` (the app the first guide builds) and `herbarium/samples/chores` (a small multi-file app).
- **Version and build id are documented** (Developer Guide, "Version and build id"). The build id tooltip in Settings now says
  what the number is.
- **Versioning and stability** section in the Developer Guide: what 1.x promises and what it does not.
- **Python tests** for the build (`test/build_test.py`), the test runner (`test/sour_runner_test.py`) and the code samples in the
  guides (`test/herbarium_snippets_test.py`). `./test.sh` runs them together with every other suite, example and guide.
- `herbarium/publish.sh` builds the Herbarium guides into `docs/herbarium/` (the home page is `index.html`).
- **Inline images in the build.** `src="inline:PATH"` in body HTML and `url(inline:PATH)` in CSS become `data:` URIs, so an app
  can show a picture and stay one file (the Herbarium home page uses it for its blossom and floret).
- A `LICENSE` file (MIT).

### Changed

- **`build.sh` and `sour/sour.sh` are thin wrappers** around `build.py` and `sour/sour.py` (Python 3.7 or newer, standard
  library only). Building now needs Python. Built files are byte-for-byte the same as before for every existing app, and the
  Crate `.zip` no longer needs the `zip` command (its contents are the same; its bytes differ from the old tool's).
- `manifest.json` is read with a real JSON parser. Before, the build read flat one-line values with `sed`.
- `sour.sh` has a new `--out DIR` option (where the runner page is written) and a clearer usage text.
- The Clementine Herbarium guides are part of the repository under `docs/herbarium/` (the old `docs/*-for-kids.html` pages are gone).

### Fixed

- The Settings screen's build id tooltip no longer just repeats the number.

## 0.1.0 - 2026-11-29

First version, before the public documentation was complete. See the git history.

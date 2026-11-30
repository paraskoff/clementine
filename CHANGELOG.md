# Changelog

All notable changes to Clementine. Versions follow [semantic versioning](https://semver.org); what the promise covers is
described in the [Developer Guide](docs/DEVELOPER_GUIDE.md#14-versioning-and-stability).

## Unreleased

### Added

- **GitHub Actions** (`.github/workflows/ci.yml`), on every push to `main` and every pull request: the Python tests on Python 3.7,
  3.10 and 3.13; Sour's own tests; and the whole of `./test.sh` (framework, examples, guides), followed by a check that the
  committed `dist/` and kitchen sink are up to date.
- `sour.sh` reads extra browser flags from `SOUR_BROWSER_ARGS` (for example `--no-sandbox`, which Chrome needs when it runs as
  root or in a container).
- `templates/app/`: the app that `new.sh` copies, as plain files (it used to be text inside the script).
- `docs/logo.svg`, a clementine logo, shown at the top of the README.

### Changed

- **`new.sh` and `test.sh` are thin wrappers too**, around `new.py` and `test.py` (Python 3.7 or newer, standard library only).
  `new.sh` writes exactly the same files as before. `grove-publish.sh` is now the only real shell script.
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
- **Clementine Grove**, eight illustrated guides for beginners (basics, looks, bigger apps, tests, components, sync, tips),
  with a home page, a progress tracker, a glossary and live playgrounds. They replace the four "for Kids" guides and are
  Clementine apps themselves (`examples/grove-*`). Two new examples go with them: `examples/snack-votes` (the app the first
  guide builds) and `examples/chores` (a small multi-file app).
- **Version and build id are documented** (Developer Guide, "Version and build id"). The build id tooltip in Settings now says
  what the number is.
- **Versioning and stability** section in the Developer Guide: what 1.x promises and what it does not.
- **Python tests** for the build (`test/build_test.py`), the test runner (`test/sour_runner_test.py`) and the code samples in the
  guides (`test/grove_snippets_test.py`). `./test.sh` runs them together with every other suite, example and guide.
- `grove-publish.sh` builds the Grove guides into `docs/grove/`.
- A `LICENSE` file (MIT).

### Changed

- **`build.sh` and `sour/sour.sh` are thin wrappers** around `build.py` and `sour/sour.py` (Python 3.7 or newer, standard
  library only). Building now needs Python. Built files are byte-for-byte the same as before for every existing app, and the
  Crate `.zip` no longer needs the `zip` command (its contents are the same; its bytes differ from the old tool's).
- `manifest.json` is read with a real JSON parser. Before, the build read flat one-line values with `sed`.
- `sour.sh` has a new `--out DIR` option (where the runner page is written) and a clearer usage text.
- The Clementine Grove guides are part of the repository under `docs/grove/` (the old `docs/*-for-kids.html` pages are gone).

### Fixed

- The Settings screen's build id tooltip no longer just repeats the number.

## 0.1.0 - 2026-11-29

First version, before the public documentation was complete. See the git history.

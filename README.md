<p align="center">
  <img src="blossoms/ecosystem-web.png" alt="Clementine ecosystem: a clementine branch with blossoms, fruit, bees and growing seedlings" width="480">
</p>

<h1 align="center">
  <img src="florets/ecosystem.svg" alt="" width="40" height="40" align="absmiddle">
  Clementine
</h1>

<p align="center">
  <a href="https://github.com/paraskoff/clementine/actions/workflows/ci.yml"><img src="https://github.com/paraskoff/clementine/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
</p>

Clementine is a small ecosystem for building **single-file web apps** on a laptop and running them on a phone (for example
inside [Crate](https://github.com/paraskoff/crate)). It is made of a framework and the tools, learning materials,
components, icons and apps around it.

## The parts

| Folder | Name | What it is |
|---|---|---|
| [`/core`](core/README.md) | **Clementine** | Core single-file web app framework |
| [`/sour`](sour/README.md) | **Sour Clementine** | Testing framework |
| [`/herbarium`](herbarium/README.md) | **Clementine Herbarium** | Interactive learning materials (coming soon; today these are the Clementine Grove guides in [`docs/grove/`](docs/grove/grove-0-home.html), to be renamed) |
| [`/nursery`](nursery/README.md) | **Clementine Nursery** | Interactive component builder and designer |
| [`/sprouts`](sprouts/README.md) | **Clementine Sprouts** | Reusable UI components (coming soon) |
| [`/florets`](florets/README.md) | **Clementine Florets** | Inline SVG icon collection, with a clementine floret as the emblem (coming soon) |
| [`/grove`](grove/README.md) | **Clementine Grove** | Collection of finished apps (coming soon) |

## Start here

- New to Clementine? Read the [core README](core/README.md): quick start, the build and test commands, and the project layout.
- Learning? Open the [Grove guides](docs/grove/grove-0-home.html) in a browser.
- Building components? Use the [Nursery](nursery/README.md).

## Layout

```
build.sh new.sh test.sh template.html     tooling (thin wrappers; the code is build.py, new.py and test.py)
grove-publish.sh                          refreshes the published Grove guides in docs/grove/
core/       Clementine, the framework: order.txt (load order), lib/, ui/, data/, css/, themes/, locales/, assets/
dist/       clementine.css, clementine.js (generated; committed for pasting into any page)
templates/  the app that new.sh copies (app/), and the files that --i18n lays over it (app-i18n/)
sour/       Sour Clementine, the test framework (sour.js, sour.py and its sour.sh wrapper, runner page, self-tests)
test/       Clementine's own tests
nursery/    Clementine Nursery, the component workbench (an app; see nursery/README.md)
herbarium/  Clementine Herbarium, learning materials (README only for now; the guides are in examples/ and docs/grove/)
sprouts/    Clementine Sprouts, reusable UI components (README only for now)
florets/    Clementine Florets, the SVG icons (the project logos for now)
grove/      Clementine Grove, finished apps (README only for now)
crate/      Crate, the Android app that runs Clementine apps (README only; the source is in its own repository)
blossoms/   illustrations used in the READMEs (*-web.png)
examples/   showcase (Reading List app) and its tests, the Clementine Grove guides (grove-*, grove-shared) and snack-votes
docs/       developer guide, kitchen sink, docs/grove (the guides), Apps Script for Google Sheets sync
apps/       your apps (any folder works: build.sh takes a path)
out/        build output (git-ignored)
```

## License

MIT. See [LICENSE](LICENSE). Release notes are in the [changelog](CHANGELOG.md).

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
inside [Crate](crate/README.md)). It is made of a framework and the tools, learning materials,
components, icons and apps around it.

## The parts

| Folder | Name | What it is |
|---|---|---|
| [`/core`](core/README.md) | **Clementine** | Core single-file web app framework |
| [`/sour`](sour/README.md) | **Sour Clementine** | Testing framework |
| [`/herbarium`](herbarium/README.md) | **Clementine Herbarium** | Interactive learning materials: illustrated guides for beginners, with sample apps (published in [`docs/herbarium/`](docs/herbarium/index.html)) |
| [`/nursery`](nursery/README.md) | **Sprouts Nursery** | Interactive workbench for growing sprouts: write a component, preview it, export it |
| [`/sprouts`](sprouts/README.md) | **Clementine Sprouts** | Reusable UI components, grown in Sprouts Nursery and assembled with `sprout-build.sh` |
| [`/florets`](florets/README.md) | **Clementine Florets** | Inline SVG icon collection, with a clementine floret as the emblem (coming soon) |
| [`/grove`](grove/README.md) | **Clementine Grove** | Collection of finished apps (coming soon) |

## Start here

- New to Clementine? Read the [core README](core/README.md): quick start, the build and test commands, and the project layout.
- Learning? Open the [Herbarium guides](docs/herbarium/index.html) in a browser.
- Building components? Use [Sprouts Nursery](nursery/README.md).

## Layout

```
build.sh sprout-build.sh bundle.sh new.sh test.sh lint.sh template.html bundle-shell.html     tooling (thin wrappers; the code is build.py, bundle.py, new.py, test.py and lint.py)
core/       Clementine, the framework: order.txt (load order), lib/, ui/, data/, css/, themes/, locales/, assets/
dist/       clementine.css, clementine.js (generated; committed for pasting into any page)
templates/  the app that new.sh copies (app/), and the files that --i18n lays over it (app-i18n/)
sour/       Sour Clementine, the test framework (sour.js, sour.py and its sour.sh wrapper, runner page, self-tests)
test/       Clementine's own tests
nursery/    Sprouts Nursery, the sprout workbench (an app; see nursery/README.md)
herbarium/  Clementine Herbarium, learning materials: the guides (<n>-<topic>), shared/, samples/ and bundle.json (packs the guides into one app for Crate: `./bundle.sh herbarium/bundle.json --zip`) and publish.sh (refreshes docs/herbarium/)
sprouts/    Clementine Sprouts, reusable UI components and Sprout project guide
florets/    Clementine Florets, the SVG icons (the project logos for now)
grove/      Clementine Grove, finished apps (BioMarkers, Deadlines, Sell Orders and Signals)
crate/      Crate, the Android app that runs Clementine apps (Gradle project and source)
blossoms/   illustrations used in the READMEs (*-web.png)
docs/       developer guide, kitchen sink, docs/examples (the showcase Reading List app and its tests), docs/herbarium (the published guides), Apps Script for Google Sheets sync
apps/       your apps (any folder works: build.sh takes a path)
out/        build output (git-ignored)
```

## License

MIT. See [LICENSE](LICENSE).
<p align="center">
  <img src="../blossoms/herbarium-book-web.png" alt="Clementine Herbarium, a beginner's guide: a book with a magnifying glass, plant cards and clementines" width="480">
</p>

<h1 align="center">
  <img src="../florets/herbarium.svg" alt="" width="40" height="40" align="absmiddle">
  Clementine Herbarium
</h1>

<p align="center"><em>Interactive learning materials for Clementine.</em></p>

<p align="center">
  <a href="https://github.com/paraskoff/clementine/actions/workflows/ci.yml"><img src="https://github.com/paraskoff/clementine/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
</p>

## The guides

Open [docs/herbarium/index.html](../docs/herbarium/index.html) in a browser: a learning path, progress tracker and glossary that link the guides below.
Written so that a curious beginner can follow, and a grown-up can too.

| Guide | What it teaches |
|---|---|
| 1 [Basics](../docs/herbarium/herbarium-1-basics.html) | The big idea (notebook, artist, buttons), a live playground, where a button's name tags go (`ctx.data`, `data-*`), building and testing Snack Votes |
| 2 [Looks](../docs/herbarium/herbarium-2-looks.html) | Stickers (classes), paint pots (colour variables), palettes and dark mode, layout helpers, a panel recipe with borders and flexbox |
| 3 [Bigger apps](../docs/herbarium/herbarium-3-bigger-apps.html) | Many frames, forms in pop-ups, toasts and questions, data that stays on one device, several files and more languages |
| 4 [Tests](../docs/herbarium/herbarium-4-tests.html) | Testing with Sour, fakes, test-first, a playground that runs real tests, running tests like a pro |
| 5 [Components](../docs/herbarium/herbarium-5-components.html) | Build your own components: a range meter, a smart arrow, a star rating; props, sprouts, Sprouts Nursery versus an app, and moving a sprout into your app |
| 6 [Sync](../docs/herbarium/herbarium-6-sync.html) | Cloud sync with a Gist, a GitHub file or Google Sheets, and who wins when devices disagree |
| 7 [Tips](../docs/herbarium/herbarium-7-tips.html) | A cookbook of tips, filtered by topic |

The guides are Clementine apps. Their source is in `herbarium/<n>-<topic>/` (and the Snack Votes app they build is
`herbarium/samples/snack-votes/`, the finished app with English and Bulgarian added in Bigger apps). The files in
`docs/herbarium/` are generated.

- Shared code, styles and the list of guides live in `herbarium/shared/`. Each guide's `manifest.json` lists the shared
  files it includes before its own `app.js`, `app.css` and `body.html` (see "Splitting an app into several files" in the
  developer guide), so nothing is generated or copied: edit a file once and every guide follows.
- Every guide has a "Jump to a chapter" box under the guide strip (palette and light/dark are Clementine's own header button and Settings). The chapter list is read from the page's `h2.kid-h2` headings, so a new chapter shows up by itself.
- The botanical pictures are one sprite in `herbarium/shared/top.html` (the `gi-*` symbols). `python3 herbarium/make_icons.py` redraws each guide's `icon.png` from them (needs Chromium), and `--svg` exports the artwork to `florets/herbarium/` as standalone SVG files.
- `./herbarium/publish.sh` builds every guide and copies the pages to `docs/herbarium/`. The tests guide is published as a test build,
  because it has Sour on the page. The pages stay separate there.
- To use the guides in Crate, `./bundle.sh herbarium/bundle.json --zip` packs them into ONE app, `out/herbarium.zip`. The guides link to
  each other, which Crate cannot do between separate apps. The bundle is only built for Crate; it is not published.
- Run a guide's tests with `./build.sh herbarium/2-looks --tests` and `./sour/sour.sh --headless out/herbarium-2-looks.test.html`.
  The tests guide needs `--grep guide`: `./sour/sour.sh --headless --grep guide out/herbarium-4-tests.test.html`.

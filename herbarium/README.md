<p align="center">
  <img src="../blossoms/herbarium-web.png" alt="Clementine Herbarium: a botanical plate of a clementine branch with flowers, fruit and segments" width="480">
</p>

<h1 align="center">
  <img src="../florets/herbarium.svg" alt="" width="40" height="40" align="absmiddle">
  Clementine Herbarium
</h1>

<p align="center"><em>Interactive learning materials for Clementine.</em></p>

<p align="center">
  <a href="https://github.com/paraskoff/clementine/actions/workflows/ci.yml"><img src="https://github.com/paraskoff/clementine/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
</p>

## Clementine Grove (the guides)

Open [docs/grove/grove-0-home.html](../docs/grove/grove-0-home.html) in a browser: a learning path, progress tracker and glossary that link the guides below.
Written so that a curious beginner can follow, and a grown-up can too.

| Guide | What it teaches |
|---|---|
| 1 [Basics](../docs/grove/grove-1-basics.html) | The big idea (notebook, artist, buttons), a live playground, building and testing Snack Votes |
| 2 [Looks](../docs/grove/grove-2-looks.html) | Stickers (classes), paint pots (colour variables), palettes and dark mode, layout helpers |
| 3 [Bigger apps](../docs/grove/grove-3-bigger-apps.html) | Many frames, forms in pop-ups, toasts and questions, data that stays on one device |
| 4 [Tests](../docs/grove/grove-4-tests.html) | Testing with Sour, fakes, test-first, a playground that runs real tests, running tests like a pro |
| 5 [Components](../docs/grove/grove-5-components.html) | Build your own components: a range meter, a smart arrow, a star rating |
| 6 [Sync](../docs/grove/grove-6-sync.html) | Cloud sync with a Gist, a GitHub file or Google Sheets, and who wins when devices disagree |
| 7 [Tips](../docs/grove/grove-7-tips.html) | A cookbook of tips, filtered by topic |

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

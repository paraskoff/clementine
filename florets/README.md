<p align="center">
  <img src="../blossoms/florets-web.png" alt="Clementine Florets: a clementine blossom with buds and leaves" width="480">
</p>

<h1 align="center">
  <img src="florets.svg" alt="" width="40" height="40" align="absmiddle">
  Clementine Florets
</h1>

<p align="center"><em>An inline SVG icon collection, with a clementine floret as the emblem.</em></p>

<p align="center">
  <a href="https://github.com/paraskoff/clementine/actions/workflows/ci.yml"><img src="https://github.com/paraskoff/clementine/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
</p>

**Coming soon.** Florets will be a set of small SVG icons that you paste straight into your markup, so they follow your text colour and need no extra requests.

## Herbarium artwork

The botanical pictures of the [Herbarium](../herbarium/README.md) guides, as standalone SVG files in [`herbarium/`](herbarium/). They use fixed pressed-specimen colours and no CSS, so you can paste them into any page or use them as images.

| | File | Used for |
|---|---|---|
| <img src="herbarium/home.svg" width="40" alt=""> | `herbarium/home.svg` | Home: a clementine cut in half |
| <img src="herbarium/basics.svg" width="40" alt=""> | `herbarium/basics.svg` | Basics: a seedling |
| <img src="herbarium/looks.svg" width="40" alt=""> | `herbarium/looks.svg` | Looks: a blossom |
| <img src="herbarium/bigger-apps.svg" width="40" alt=""> | `herbarium/bigger-apps.svg` | Bigger apps: a branch |
| <img src="herbarium/tests.svg" width="40" alt=""> | `herbarium/tests.svg` | Tests: a leaf under a magnifying glass |
| <img src="herbarium/components.svg" width="40" alt=""> | `herbarium/components.svg` | Components: a bud |
| <img src="herbarium/sync.svg" width="40" alt=""> | `herbarium/sync.svg` | Sync: roots drinking from a drop |
| <img src="herbarium/tips.svg" width="40" alt=""> | `herbarium/tips.svg` | Tips: a clementine with its leaf |
| <img src="herbarium/sprig.svg" width="80" alt=""> | `herbarium/sprig.svg` | The divider under chapter titles |
| <img src="herbarium/sprig-corner.svg" width="40" alt=""> | `herbarium/sprig-corner.svg` | The corner mark on notices |

These files are generated from the one drawing the guides use (`herbarium/shared/top.html` and `herbarium.css`). Do not edit them by hand: run `python3 herbarium/make_icons.py --svg` (`--check` fails when they are out of date, and `./test.sh` runs it).

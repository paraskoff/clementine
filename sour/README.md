<p align="center">
  <img src="../blossoms/sour-web.png" alt="Sour: a green, unripe sour citrus fruit with two leaves" width="480">
</p>

<h1 align="center">
  <img src="../florets/sour.svg" alt="" width="40" height="40" align="absmiddle">
  Sour Clementine
</h1>

A small test framework that runs in a browser page: no Node, no install, no build step. Write tests, bundle them with
`sour.sh` (a thin wrapper around `sour.py`: Python 3, standard library only), and look at the result in a browser, headless on a laptop, or on a phone inside a WebView.

Sour is independent of Clementine. `sour/sour.js` is one classic script with no dependencies; Clementine's tests simply use it.

## Running

```sh
sour/sour.sh <test-dir>                       # bundle every *.test.js under the dir into out/sour-<dir>.html
sour/sour.sh --headless <test-dir>            # run it in Chromium/Chrome, print failures, exit 0 / 1 / 2 / 3
sour/sour.sh --headless out/app.test.html     # run a page that already includes sour.js
sour/sour.sh --headless --verbose --grep "store" test
```

Exit codes with `--headless`: `0` all passed, `1` failures, `2` no trustworthy result (the page crashed or timed out; **a test file did
not load**, so its tests are missing; or **no test ran at all**, which `--allow-empty` accepts), `3` no Chromium/Chrome found (set `SOUR_BROWSER=/path/to/chrome`; `SOUR_BROWSER_ARGS="--no-sandbox"` adds browser flags, which Chrome needs when it runs as root or in a container). Without `--headless` the script prints the
path of the runner page (and opens it if you are in a terminal with `xdg-open`).

A test file that does not load (a typo such as an unescaped quote, or an error thrown at the top of the file) is reported as
`LOAD ERROR <file>:<line>:<column> <message>`, counted in `loaderrors=` on the `RESULT` line, and makes the run exit 2. The other files
still run. So does a file that registers no test. Each file is bundled as its own `<script>` after `Sour.file(name, offset)`, which is
how Sour knows the file's name and turns the page line into the line of the file. A run where every test was skipped (for example a
`--grep` that matches nothing) also exits 2, unless you pass `--allow-empty`.

Extra files can be bundled before the tests: put a `sour.include` next to your tests, listing paths relative to the repo root, one per
line (`#` comments). `.css` and `.js` files are inlined. Clementine's own tests use this to load `dist/clementine.{css,js}`.

The page shows a live tree of results, failure messages, **Run again**, **Re-run failed**, and supports `?grep=text` in the URL.
Results are also logged as `[sour] 42 passed...` for `adb logcat`.

## Writing tests

```js
describe("cart", () => {
  beforeEach(() => { /* fresh fixtures */ });
  it("adds up", () => { expect(1 + 2).toBe(3); });
  it("works with promises", async () => { await expect(Promise.resolve(1)).resolves.toBe(1); });
  it.skip("later", () => {});
  it.only("just this one", () => {});
});
```

Hooks: `beforeEach`, `afterEach`, `beforeAll`, `afterAll` (outer ones run first before, last after). Tests may be async. Each test has a
2 s timeout (`Sour.timeout = 5000` to change). Uncaught errors and unhandled rejections during a test fail that test. `Sour.cleanup(fn)`
registers something to undo after the current test (fakes and `mount` do this for you).

### expect

`toBe`, `toEqual` (deep; `undefined` properties are ignored), `toBeTruthy`, `toBeFalsy`, `toBeNull`, `toBeUndefined`, `toBeDefined`,
`toContain` (string or array), `toMatch`, `toHaveLength`, `toBeGreaterThan`, `toBeLessThan`, `toBeCloseTo(n, digits)`, `toBeInstanceOf`,
`toThrow(message | regexp | Class)`, `toHaveBeenCalled`, `toHaveBeenCalledTimes`, `toHaveBeenCalledWith`.
Add `.not` to invert. For promises: `await expect(p).resolves.toBe(x)` and `await expect(p).rejects.toThrow("msg")`.

### Test doubles

| Helper | What it does |
|---|---|
| `spy(impl?)` | A function that records `calls` and `results`. `.returns(v)`, `.impl(fn)`, `.reset()`. |
| `fakeTimers(startMs?)` | Replaces `setTimeout`, `setInterval`, `requestAnimationFrame`, `Date`. `advance(ms)`, `advanceAsync(ms)` (lets promise callbacks run between timers), `runAll()`, `pending()`, `restore()`. |
| `fakeStorage({ quota })` | In-memory `localStorage`. `failWrites()` simulates a full disk, `dump()`, `restore()`. |
| `fakeFetch(routes)` | Replaces `fetch`. Routes like `"GET https://x/*": { json }`, a function, or an array (a sequence). `calls`, `offline = true`, `on(method, url, handler)`. Unmatched requests fail like a network error. |
| `fakeHub(methods?)` | Installs a fake `window.AndroidHub` (default `saveFile` spy). |

Everything above is undone automatically after the test. `Sour.real` holds the real timers if you need them.

### DOM helpers

`mount(htmlOrNode)` renders into an off-screen 390 px wide sandbox (a phone width) and removes it after the test. `Sour.$(sel, root)` and
`Sour.$$`. Events: `click(el)` (ignores disabled), `type(el, text)` (focuses, sets value, fires `input`), `change(el, value)`, `submit(form)`
(uses `requestSubmit`, so validation runs), `press(el, "Escape")`. Timing: `tick()` waits a frame plus a few ms, `sleep(ms)`, `waitFor(fn, ms)`
(retries until `fn` stops throwing and does not return `false`/`null`). `snapshotHTML(el)` gives normalised markup for assertions.

### Colour

`Sour.contrast(fg, bg)` returns the WCAG contrast ratio of two colours (`#rgb`, `#rrggbb`, `rgb()`), and `expectContrast(fg, bg, min, label)`
throws when it is lower.

### Testing Sour itself

`Sour.isolated(() => { it(...) })` runs tests defined inside the callback in a throwaway registry and returns their results. Sour's own tests
(`sour/test/sour.test.js`) use it to check that failures, skips, timeouts and hooks are reported correctly.

## Limits (on purpose)

No module mocking, no code coverage, no parallel execution, no stored snapshots. If you need those, use a larger tool; Sour exists so that
tests are free to write and run anywhere.

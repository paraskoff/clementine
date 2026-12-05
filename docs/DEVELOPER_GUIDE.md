<p align="center">
  <img src="../blossoms/developers-guide-web.png" alt="Clementine Developer's Guide: an open book with a laptop, clementines and blossoms" width="480">
</p>

# Clementine developer guide

Clementine is a small framework for **single-file web apps** that you build on a laptop and run on a phone.
You write the app's data, markup and actions. Clementine provides everything around them: saving, light and
dark themes, pastel palettes, modals, toasts, backup and restore, cloud sync, a settings screen, and a test
framework (Sour).

It is built for two constraints:

- **Mobile-first.** Phone layout first, comfortable touch targets, bottom-sheet dialogs, safe-area padding.
- **Offline-first.** Local state is the source of truth. The app never waits for the network, and the output is one
  HTML file with no external requests.

Contents

1. [Quick start](#1-quick-start)
2. [Concepts](#2-concepts)
3. [Anatomy of an app](#3-anatomy-of-an-app)
4. [Reference](#4-reference)
5. [Themes](#5-themes)
6. [Sync](#6-sync)
7. [Mobile-first and offline-first rules](#7-mobile-first-and-offline-first-rules)
8. [WebView compatibility checklist](#8-webview-compatibility-checklist)
9. [Using it with Crate](#9-using-it-with-crate)
10. [Recipes](#10-recipes)
11. [Troubleshooting](#11-troubleshooting)
12. [Testing with Sour](#12-testing-with-sour)
13. [Contributing to Clementine](#13-contributing-to-clementine)
14. [Versioning and stability](#14-versioning-and-stability)

---

## 1. Quick start

You need a POSIX shell (Linux or macOS) and Python 3.7 or newer (standard library only, no packages to install; the tools are developed
and tested with Python 3.13). Tests also need Chromium or Chrome. Windows is not supported (use WSL).

```sh
./new.sh hello                  # creates apps/hello with a working to-do app and a test
./new.sh hello --i18n           # the same, with its words in locales/en.json, ready for more languages
./build.sh apps/hello           # writes out/hello.html  (one standalone file)
xdg-open out/hello.html         # try it in a browser
./build.sh apps/hello --zip     # also writes out/hello.zip for Crate (carries the minified build; implies --min)
```

Send `out/hello.html` (or `hello.zip`) to your phone and import it into Crate. The app id comes from the file
name, so **keep the file name stable**: same name means same storage, so updates keep your data.

A fast edit loop: edit `apps/hello/app.js`, run `./build.sh apps/hello`, reload the browser tab.

Run the tests of your app:

```sh
./build.sh apps/hello --tests && ./sour/sour.sh --headless out/hello.test.html
```

Run everything in this repository: `./test.sh`.

## 2. Concepts

```
            actions (data-action="...")
   user ───────────────────────────────► handler changes state
    ▲                                           │
    │                                           ▼
   DOM ◄────── render(state) ◄──────────── state (reactive)
                                                │
                                   saved to localStorage, queued for sync
```

- **State** is a plain JSON-like object. Any write to it (`state.items.push(x)`) is noticed.
- **render** is a pure function from state to HTML. It runs again after changes (once per burst of writes).
- **Actions** are named functions wired from markup with `data-action`. They are the only place state changes.
- Clementine only rewrites the DOM when the HTML changed, and it keeps focus, caret and scroll position when it does.

You never touch the DOM to show data, and you never write `addEventListener` for buttons that live in rendered
markup.

## 3. Anatomy of an app

An app is a folder:

```
apps/my-app/
  manifest.json     id, name, description, version, category, palette, icon
  body.html         static markup (forms, modals) and data-region placeholders
  app.js            Clementine.createApp({ ... })
  app.css           optional, app-specific styles
  icon.png          optional (192x192 is plenty)
  tests/*.test.js   optional Sour tests
```

### manifest.json

```json
{ "id": "my-app", "name": "My App", "description": "", "version": "1.0.0",
  "category": "Other", "palette": "clementine", "entry": "index.html", "icon": "icon.png" }
```

`id` may only contain `a-z`, `0-9` and `-`, and must equal the `id` in `createApp`. `palette` is the default
palette (see [Themes](#5-themes)). The file is ordinary JSON. Crate reads `name`, `description`, `version`,
`category` and `icon` when you import a zip. An optional `i18n` block turns on several languages, see
[Localization](#localization).

### Splitting an app into several files

By default an app is `app.js`, `app.css` and `body.html`. When one `app.js` gets long, list the files the app is
made of, in order, in `manifest.json`. Each list is optional; the build joins the files in exactly the order you
write them:

```json
{ "id": "my-app", "name": "My App",
  "scripts": ["js/helpers.js", "js/components.js", "js/actions.js", "app.js"],
  "styles":  ["css/layout.css", "app.css"],
  "body":    ["html/forms.html", "body.html"] }
```

- Paths are relative to the app folder. They may point outside it (`"../shared/shared.js"`), so several apps can share a file.
- The files are joined into the one page, as if you had written one long file. There are no modules: a `const` or
  `function` in one file is visible in the files after it, so put helpers first and `createApp` last.
- A missing file, a file listed twice, or an empty list stops the build with a message that names it.
- `--min` minifies each file separately, `--shake` looks at all of them, and the Crate `.zip` leaves these three lists
  (and the `i18n` block) out of the `manifest.json` it ships.
- Tests are not listed: every `tests/*.test.js` is still picked up.

### Bundling several apps into one

Crate gives every app its own address, so a link from one app to another (`href="other.html"`) cannot work there. When
apps belong together, pack them into one **bundle**: a single app that holds the others and shows one at a time.
List them in a `bundle.json` next to their folders:

```json
{ "id": "herbarium", "name": "Clementine Herbarium", "description": "", "version": "1.0.0",
  "category": "Demo", "icon": "0-home/icon.png",
  "start": "herbarium-0-home",
  "apps": [ { "dir": "0-home",  "file": "index.html" },
            { "dir": "4-tests", "file": "herbarium-4-tests.html", "tests": true } ] }
```

```
./bundle.sh herbarium/bundle.json --zip      writes out/herbarium.html and out/herbarium.zip
```

- `id`, `name`, `start` and `apps` are required. `dir` is an app folder, relative to `bundle.json`; its id comes from its own
  `manifest.json`. `start` is the app id that opens first; later the bundle reopens the one you used last.
- `file` is the name the other apps use in their links. A link such as `href="herbarium-4-tests.html#chapter"` opens that
  app and scrolls to the anchor; `#anchor` links stay in the app; `https:` and `mailto:` links open outside; the Back button
  returns to the previous app. The apps need no changes. A link to a file the bundle does not hold does nothing, and
  `bundle.py` warns about it.
- `"tests": true` builds that member with Sour on the page (as `build.sh --tests`).
- Each member is built by `build.py` (minified; `--no-min` keeps it readable) and keeps **its own copy of the framework**, so
  the bundle is as big as its members together. Every member keeps its own notebook and theme, stored under its own id.
- Options: `--out DIR`, `--no-min`, `--zip` (an `index.html` + `manifest.json` + icon package for Crate).
- The output is deterministic, and `bundle.py` uses only the Python standard library.

### body.html

Plain HTML. Mark the parts that `render()` fills with `data-region`:

```html
<form class="cl-row" data-action="todo.add"> ... </form>   <!-- static: typing here is never disturbed -->
<div data-region="main"></div>                              <!-- filled by render() -->
```

If `render` is a function and no `data-region="main"` exists, Clementine adds a `<main>` for you.

**Rule:** put forms people type into in static markup or in a modal, not inside a rendered region. A region is
rewritten when its HTML changes, so text typed into a control that is not bound to state would be lost.
(Focus and caret survive; typed text that is not in `state` does not.)

### app.js

```js
Clementine.createApp({
  id: "my-app",
  name: "My App",
  state: { todos: [] },

  render({ state, html }) {
    return html`<ul class="cl-list">${state.todos.map((t) => html`
      <li class="cl-item">${t.text}
        <button data-action="todo.remove" data-id="${t.id}">Remove</button>
      </li>`)}</ul>`;
  },

  actions: {
    "todo.add": ({ state, form, formEl }) => {
      state.todos.unshift({ id: Clementine.uid("todo"), text: form.text.trim() });
      formEl.reset();
    },
    "todo.remove": ({ state, id }) => { state.todos = state.todos.filter((t) => t.id !== id); }
  }
});
```

That is a complete app. Data is saved, there is a settings screen with backup, sync and themes, and the page
works offline.

### Version and build id

Every built file says which Clementine is inside it, with two numbers:

- **Version**, such as `1.0.0`. It comes from `core/VERSION`, and a person changes it for a release.
- **Build id**, a long number such as `1015911664`. The build works it out; it is not random and not a secret. It is a
  checksum (the number the POSIX `cksum` command prints) of the framework's CSS and JavaScript, exactly as they are bundled
  into your file. The same framework code always gives the same number, so builds are reproducible.

What changes the build id:

- any edit to the framework in `core/` (code, styles, a palette, `order.txt`);
- a different choice of bundled parts: `--palettes`, `--only-sync` and `--shake` put a different framework in the file.

What does not: your app's own code, CSS, body or manifest, the version number, or the date (a build has no date).
So two different apps built with the same options show the same build id. It tells you **which framework a file contains**,
not which app it is.

You can see both numbers in Settings, under About (`Clementine 1.0.0 (build 1015911664)`), in the comment near the top of
the built HTML file, in `window.__CLEMENTINE_BUILD__` (`version` and `build`), on the first line of `dist/clementine.js` and
`dist/clementine.css`, and in the last line `./build.sh` prints. Use them to tell builds apart. For example, after changing the
framework, check that Settings on your phone shows the same build id that `./build.sh` printed.

## 4. Reference

All of it lives on the global `Clementine` object.

### createApp(options)

| Option | Meaning |
|---|---|
| `id` | Required. `a-z 0-9 -`. Namespaces all storage keys. |
| `name` | Title in the header. Defaults to the manifest name. |
| `state` | Default state. Saved data is merged over it, so adding a key later is safe. |
| `seed()` | Returns first-run data (instead of `state`). Seed data has `updatedAt = 0`, so it never overwrites cloud data. |
| `persist` | `{ key, version, migrate, ephemeral, adapter }`, see [Saving](#saving-and-migrations). |
| `render` | `fn(ctx)` returning `html`...``, or `{ regionName: fn }` for several regions. Returning `undefined` leaves the DOM alone. |
| `actions` | `{ "name": fn(ctx) }`. Clementine owns some names (`modal.open`, `modal.close`, `lang.set`, `theme.*`, `backup.*`, `sync.*`, `settings.open`). Reusing an exact one throws; do not start your own names with `modal.`, `theme.`, `backup.`, `sync.`, `settings.` or `lang.`. |
| `settings` | `fn({ app, state, html, t, i18n, locale })` returning an extra block at the top of Settings. |
| `sync` | `false` to disable, or `{ auto, merge }`, see [Sync](#6-sync). |
| `merge` | `fn(local, incoming)` used when restoring a backup with "Merge". Default: `Clementine.sync.mergeById`. |
| `shell` | `false`, or `{ title, logo, version, actions, footer }`. `title` may be a function, `({ t }) => t("app.title")`, so it follows the language. |
| `theme` | Default palette name, or `{ palette, mode }`. |
| `body` | Markup string to use instead of `body.html` (handy in tests). |
| `autoStart` | `false` to start manually with `app.start(root)`. |
| `onStart(app)` | Called once after the first render. |

`render` context: `{ state, html, esc, app, $, t, i18n, locale }`. Never write to `state` inside `render` (Clementine warns).

**Action context:**

| Field | Value |
|---|---|
| `state`, `app` | The reactive state and the app object. |
| `el`, `event` | The element with `data-action`, and the DOM event. |
| `data` | `el.dataset` copy (`data-foo-bar` becomes `data.fooBar`). |
| `id` | Shortcut for `data.id`. |
| `value` | The control's value (`checked` for checkboxes). |
| `form`, `formEl` | For `<form data-action>`: the values as an object, and the form element. |
| `html`, `$`, `toast`, `confirm` | Helpers. |
| `t`, `i18n`, `locale` | Translate text, the language object and the language in use, see [Localization](#localization). |

An action may be `async`. Errors (thrown or rejected) are shown as a toast and logged.

**Which event triggers an action** (override with `data-on="click|change|input|submit|keydown"`):
`<form>` submits, selects/checkboxes/radios/date inputs fire on change, text inputs and textareas fire on input,
everything else on click. `data-confirm="Question?"` asks first (add `data-danger` for a red button). An unknown
action name is a bug and fails loudly: console, toast, and an exception.

**`data-*` attributes.** Any `data-*` attribute on the element with `data-action` reaches the action in `data`
(dashes become camelCase, and every value is a string, so use `Number(data.votes)` to count). Clementine itself reads
these (Settings and pop-ups use a few more internally, such as `data-field` and `data-shell`; leave those alone), and every other `data-*` name is yours to invent:

| Attribute | Meaning |
|---|---|
| `data-action` | Names the action to run. |
| `data-id` | Arrives as `id` (the same as `data.id`). |
| `data-on` | The event that runs the action (`click`, `change`, `input`, `submit`, `keydown`). |
| `data-confirm`, `data-danger` | Ask first. With `data-danger` the title is "Are you sure?" and the OK button is a red Delete. |
| `data-native` | On a link with `data-action`: let the browser follow the link too (without it, only the action runs). |
| `data-region` | Names a frame that `render` paints. |
| `data-keep` (`="name"`) | Restore this element's scroll position after a redraw. |
| `data-key` | Helps Clementine find the same input again after a redraw, so focus and caret stay. |
| `data-modal`, `data-static`, `data-keep-form` | Pop-ups: which one `modal.open` opens, ignore Escape and the backdrop, keep the form's values on close. |
| `data-theme`, `data-palette` | Set by Clementine on `<html>`. Do not use them for your own values. |

The word "data" has four meanings: `state` (the app's notebook; pages listed in `persist.ephemeral` stay on the device),
`ctx.data` (this section: the tapped element's tags, alive for one tap), and the props you hand to a component. The
[Herbarium](herbarium/index.html) explains the difference with a live example (Basics, chapter 5).

**The app object:** `app.state`, `app.$(sel)`, `app.$$(sel)`, `app.toast`, `app.confirm`, `app.dialog`,
`app.modal.open(id)` / `.close(id)`, `app.theme`, `app.sync`, `app.i18n`, `app.t(key, vars)`, `app.snapshot()`, `app.render()`, `app.flush()`,
`app.updatedAt`, `app.start(root)`, `app.destroy()`.

### html``

Tagged template that **escapes everything you interpolate**. Nested `html` and arrays are inserted as markup.

```js
html`<p>${user.name}</p>`                       // name is escaped
html`<ul>${items.map((i) => html`<li>${i}</li>`)}</ul>`
html`${cond && html`<b>yes</b>`}`               // false, null, undefined and true print nothing
html.raw("<b>trusted</b>")                      // opt out: only for markup you wrote
```

Gotcha: booleans print nothing, so write `aria-pressed="${String(on)}"`, not `aria-pressed="${on}"`.

### Saving and migrations

State is saved to one localStorage key, wrapped as `{ __clementine: 1, version, updatedAt, state }`.

```js
persist: {
  key: "my-app:data",            // default: "<id>:clementine:data"
  version: 2,
  migrate(old, fromVersion) { /* return the new state shape */ },
  ephemeral: ["ui"]              // device-local keys
}
```

- **migrate** runs when the saved `version` differs, and also for data without the envelope (an older app that
  saved raw state: `fromVersion` is `0`). That is how you adopt an existing app's data.
- **ephemeral** top-level keys are UI state for this device (filters, open panels). They are saved locally, but they
  are not data edits, never sync and never appear in backups.
- Corrupt data is kept under `<key>:corrupt` and the app starts from seed data, with a warning in Settings.
- If saving fails (storage full or blocked) the app keeps working and Settings shows a warning with a hint to export a backup.

### Dialogs, toasts, modals

```js
Clementine.toast("Saved");                                  // { tone: "danger", ms }
if (await Clementine.confirm("Delete it?", { danger: true })) { ... }
await Clementine.alert("Something happened");
const choice = await Clementine.dialog({
  title: "Pick", body: html`<p>Which one?</p>`,
  buttons: [{ label: "A", value: "a" }, { label: "B", value: "b", variant: "primary" }]
});                                                          // value of the button, or undefined if dismissed
```

Use these instead of `alert/confirm/prompt`: native dialogs are unreliable in embedded WebViews.

A **static modal** lives in `body.html`:

```html
<div class="cl-backdrop" id="edit-modal" aria-hidden="true">
  <section class="cl-modal" role="dialog" aria-modal="true" aria-labelledby="edit-title">
    <form data-action="item.save">
      <header class="cl-modal-head"><h2 id="edit-title">Edit</h2>
        <button type="button" class="cl-btn cl-btn-ghost cl-btn-icon" data-action="modal.close" aria-label="Close">×</button></header>
      <div class="cl-modal-body"> ...fields... </div>
      <footer class="cl-modal-foot">
        <button type="button" class="cl-btn" data-action="modal.close">Cancel</button>
        <button type="submit" class="cl-btn cl-btn-primary">Save</button></footer>
    </form>
  </section>
</div>
```

Open it with `app.modal.open("edit-modal")` or `<button data-action="modal.open" data-modal="edit-modal">`. It is a
bottom sheet below 640px and a centred dialog above. Escape and a tap on the backdrop close it, focus moves in and is
restored, Tab stays inside, and forms reset on close (add `data-keep-form` to keep values). Add `data-static` to ignore
Escape and backdrop taps.

### Forms

```js
Clementine.forms.field({ label: "Title", name: "title", required: true, hint: "Shown in the list" })
// types: text (default), textarea, select (options), checkbox, and any <input type>
Clementine.forms.fill(formEl, { title: "x", done: true })   // set controls by name
Clementine.forms.validate(formEl)                           // -> { ok, errors }; shows messages, focuses the first bad field
Clementine.formData(formEl)                                 // plain object (repeated names become arrays, checkboxes true/false)
```

Validation uses the browser's own rules (`required`, `pattern`, `min`, `type="email"`...). Add `novalidate` to the form
and call `validate` yourself so messages look the same everywhere.

### Dates

`Clementine.dates` works on `"YYYY-MM-DD"` strings in local time: `today()`, `fmt(date)`, `parse(iso)` (strict, `null` when
invalid), `addDays`, `addMonths` (clamps month ends), `add(iso, n, "days|weeks|months|years")`, `diffDays(a, b)`,
`relative(iso)` ("Today", "In 3 days"), `human(iso)` (locale text; both follow the app's language, see [Localization](#localization)).

### Localization

An app can speak several languages. Two sets of text are involved, and each is translated once:

- **Clementine's own text** (Settings, Backup, Sync, the dialogs' buttons). Clementine ships it in `core/locales/<id>.json`
  (English and Bulgarian so far). An app never has to translate it.
- **The app's own text**, in `<app>/locales/<id>.json`. You write these files.

Turn it on in `manifest.json`:

```json
{ "id": "my-app", "name": "My App",
  "i18n": { "defaultLocale": "en", "locales": ["bg"] } }
```

`defaultLocale` (default `"en"`) is the language the other files are measured against, and `locales` are the extra
languages to put in the build. Ids are [BCP 47](https://www.rfc-editor.org/info/bcp47) codes: `en`, `bg`, `pt-BR`.
Add `"dir": "text"` to keep the files in another folder (the path may point outside the app). A locale file:

```json
{ "meta": { "label": "Български", "direction": "ltr" },
  "messages": { "task.add": "Добави задача", "task.left": "{n} от {total}" } }
```

`label` is how the language is named in the Settings selector (write it in that language). Use any keys you like;
keys starting with `cl.` belong to Clementine (see below). `./new.sh my-app --i18n` makes an app that is already set up like this.

**Using it.** `t("key")` gives the text in the current language, and `{name}` marks a place to fill in:

```js
render({ state, html, t }) {
  return html`<button data-action="task.add">${t("task.add")}</button>
              <p>${t("task.left", { n: 2, total: state.tasks.length })}</p>`;
}
```

`t` is in the context of `render`, actions and `settings` (also `i18n`, and `locale`, the id in use). Elsewhere use
`app.t(...)`. Text from `t` is escaped by `html`, like any other value. Anything in `body.html` is fixed markup and cannot
change language: draw words that must change in a `render` region instead (see Snack Votes (languages) in the Clementine Herbarium).

**Plurals.** Languages count differently: English has "1 vote" and "2 votes", Bulgarian the same, Russian has four forms. So a
message can be an object with one entry per form instead of a text, and you pass the number as `count`:

```json
"votes": { "=0": "No votes yet", "one": "{count} vote", "other": "{count} votes" }
```

```js
t("votes", { count: snack.votes })     // "No votes yet", "1 vote", "2 votes"...
```

The forms are the ones of `Intl.PluralRules` for the language in use: `zero`, `one`, `two`, `few`, `many`, `other`. `other` is
required, and each language lists the forms it needs (the build only checks the names and that `other` is there). An exact number
written `"=0"` wins over the form for that number. Without a `count`, `other` is used. `{count}` is filled in as a plain number; to
show it grouped (`1 234`), pass `{ count, n: i18n.formatNumber(count) }` and write `{n}` in the text.

**Numbers, currency and dates.** These follow the language in use too, through `Intl`:

| Call | Example (`en`, then `de`) |
|---|---|
| `i18n.formatNumber(1234567.5)` | `1,234,567.5`, `1.234.567,5` |
| `i18n.formatNumber(0.256, { style: "percent" })` | `26%` |
| `i18n.formatCurrency(1250, "EUR")` | `€1,250.00`, `1.250,00 €` |
| `i18n.formatDate("2026-12-03")` | `Dec 3, 2026`, `3. Dez. 2026` |
| `i18n.formatDate(date, { month: "long", day: "numeric" })` | `December 3` |

`formatDate` takes a `"YYYY-MM-DD"` string (read as that calendar day, as in [Dates](#dates)), a `Date` or a timestamp, and gives
back the text unchanged when it is not a date. The second argument is any `Intl.DateTimeFormat` / `Intl.NumberFormat` option. Without
translations (an app with no `i18n` block) they use the browser's own language, as before. `Clementine.dates.human(iso)` and
`Clementine.dates.relative(iso)` ("Today", "In 3 days") follow the language of the running app as well.

**The language object**, `app.i18n`:

| Call | Result |
|---|---|
| `locale()` | The language in use, e.g. `"bg"`. |
| `choice()` | What the user picked: a language id, or `"system"` (follow the browser). |
| `available()` | `[{ id, label }]`, the languages in this build. |
| `setLocale(id)` | Switch language (`"system"` is allowed). An unknown id returns `false` and changes nothing. |
| `subscribe(fn)` | `fn(locale)` runs after every change. Returns a function that stops it. |
| `t(key, vars)` | The same as `t` in the contexts. |
| `formatNumber`, `formatCurrency`, `formatDate` | See above. |
| `intlLocale()` | The id to give your own `Intl` calls (`undefined`, the browser's, when the app has no translations). |

**What the user sees.** When a build has two or more languages, Settings gets a *Language* section with *System default*
and each language. The choice applies at once, with no reload: `render`, the header and Settings are drawn again, and the page's
`lang` and `dir` follow. It is saved in the browser under `<id>:clementine:lang`, apart from the app's data, so it is not part of a
backup and is not synced; the next start uses it. *System default* picks the first of the browser's languages that the build has
(`bg-BG` matches `bg`), otherwise the default language. A saved language that is no longer in the build is ignored.

**Where text is looked up.** The first hit wins; for `cl.*` keys: the app in the chosen language, Clementine in the chosen
language, the app in the default language, Clementine's English. For other keys: the app in the chosen language, then the app in
the default language. Nothing found: you get the key back and one console warning. So you can rename any of Clementine's words for
your app by defining its `cl.*` key (all keys are in `core/locales/en.json`).

**Building.** `build.sh` bundles only the languages you choose, so the file stays small. The default language is always in
the build. `--locales bg,de` replaces the manifest list for one build; with no extra language (`"locales": []`, or `--locales en`) the app is
English-only and has no selector. The build stops with a message when a locale file is missing, is not valid JSON, has a different set of
keys than the default (`--lenient` turns that into warnings), or when Clementine has no translation of its own for a language
(`--allow-partial-framework` keeps Clementine's own text in English for it). Mistakes in `cl.*` keys are only warnings. The
payload is added to the page as `window.__CLEMENTINE_LOCALES__`; an app with no `i18n` block gets none.

**Not yet:** right-to-left layout (`dir` is set, the styles are not mirrored), and the text of sync providers, which stays
English. To test a language, call `app.i18n.setLocale("bg")` in a
Sour test (see `herbarium/samples/snack-votes/tests`).

### Other helpers

`Clementine.uid(prefix)`, `clone(value)`, `debounce(fn, ms)`, `esc(text)`, `icon(name)` (inline SVG: `theme`, `settings`, `close`,
`plus`, `check`, `circle`, `circle-half`, `circle-full`), `patch(el, html)` (the render writer), `store(initial)` (the reactive store
on its own), `base64.encode/decode` (UTF-8 safe), `version`, `build`.

### CSS building blocks

Prefix `cl-`. Colours always come from variables, so every palette works.

| Group | Classes |
|---|---|
| Layout | `cl-app`, `cl-stack` (`-lg`), `cl-row`, `cl-between`, `cl-grow`, `cl-grid`, `cl-mt`, `cl-mb`, `cl-hide-sm` |
| Header | `cl-topbar`, `cl-brand`, `cl-logo`, `cl-title`, `cl-ver`, `cl-actions`, `cl-footer` |
| Buttons | `cl-btn` + `-primary`, `-danger`, `-ghost`, `-sm`, `-icon`, `-block` |
| Content | `cl-card` (`-head`, `-body`), `cl-section-title`, `cl-list`, `cl-item` (`-main`, `-title`, `-meta`, `is-done`, `is-flash`), `cl-empty`, `cl-notice` (`is-ok/warn/danger`) |
| Forms | `cl-field` (`has-error`), `cl-field-hint`, `cl-field-error`, `cl-input`, `cl-check`, `cl-seg`, `cl-chips`, `cl-chip`, `cl-swatch` |
| Status | `cl-badge` (`-primary/-ok/-warn/-danger`), `cl-dot` (`is-ok/busy/error`), `cl-muted` |
| Overlays | `cl-backdrop`, `cl-modal` (`-head/-body/-foot`, `-lg`), `cl-toasts`, `cl-toast` |
| Misc | `cl-icon`, `cl-sr-only`, `cl-truncate`, `cl-wrap`, `cl-center`, `cl-scope` |

Open `docs/kitchen-sink.html` in a browser to see them all, in every palette and mode. Regenerate it with
`./build.sh --kitchen-sink`.

## 5. Themes

Every app has a **light** and a **dark** theme, and a colour **palette**. Eight pastel palettes are included:
`clementine` (default), `peach`, `butter`, `sage`, `mint`, `sky`, `lavender`, `rose`. Light variants are pastel;
dark variants are deeper and calmer, with the same hue.

- The mode is `auto` (follow the phone), `light` or `dark`. Users change mode and palette in Settings, or flip
  light/dark with the header button. The choice is saved per app.
- A tiny script in the page head applies the saved choice before the first paint, so there is no flash.
- Set the default palette in `manifest.json` (`"palette"`), with `createApp({ theme: "mint" })`, or when building:
  `./build.sh apps/x --palette lavender`.
- Bundle only some palettes to save space: `./build.sh apps/x --palettes clementine,mint`.
- Smaller files: `--shake` leaves out framework modules the app does not use (`dates`; `sync` and `forms` when the app sets `sync: false` and never calls the sync API) and prints what it dropped. `--min` also writes `<id>.min.html`, with comments, blank lines and indentation removed (it never renames or rewrites code, so it is safe; `--tests` adds `<id>.min.test.html` so you can run the same tests against the minified code). Palettes and sync adapters are never dropped automatically: use `--palettes` and `--only-sync`.
- From code: `app.theme.get()`, `app.theme.set({ mode: "dark", palette: "sky" })`, `app.theme.toggle()`.

### Using colours in your CSS

Use the variables, never fixed colours:

```css
.my-banner { background: var(--primary-soft); color: var(--primary); border: 1px solid var(--primary-soft-b); }
```

| Token | Use |
|---|---|
| `--bg`, `--surface`, `--surface-2`, `--surface-hover` | Page, cards, inset areas, hover |
| `--border`, `--border-strong`, `--control` | Decorative borders, stronger borders, borders of inputs and buttons (3:1) |
| `--text`, `--text-2`, `--text-3` | Body, secondary (still readable), placeholders only |
| `--primary`, `--primary-hover`, `--primary-contrast` | Accent, its hover, text on top of it |
| `--primary-soft`, `--primary-soft-b` | Tinted background and its border |
| `--danger`, `--warn`, `--ok` (+ `-soft`, `-b`) | Status colours, tinted backgrounds, borders |
| `--shadow-sm/md/lg`, `--backdrop` | Elevation and modal scrim |

Also available: `--font`, `--r-sm/md/lg/pill`, `--tap` (44px), `--gap`, `--z-*`, `--safe-t/r/b/l`.

### Adding your own palette

Copy `core/themes/mint.css` to `core/themes/plum.css`, rename the selectors to `[data-palette="plum"]`, set the
colours (opaque `#rrggbb` only), and add `themes/plum.css` to `core/order.txt`. Then run `./test.sh`: the theme audit
checks every palette in both modes: all tokens present, text at least 4.5:1 on every surface, primary readable as text
and as a button fill, status colours readable, form borders at least 3:1. A palette that fails the audit does not ship.

For a palette used by one app only, define the same token set in that app's `app.css` under your own
`[data-palette="..."][data-theme="light|dark"]` selectors and pass its name as the default.

## 6. Sync

Sync keeps one copy of an app's data in the cloud so a phone and a laptop share it. It is **optional, automatic and
in the background**: you work offline, changes upload shortly after, and the app pulls when you come back to it.

Users set it up in **Settings → Sync**. Three backends are built in:

| Provider | What it uses | Good for |
|---|---|---|
| **Google Sheets** | A small Google Apps Script web app (`docs/sync-gsheets-Code.gs`) | You already have it |
| **GitHub repository file** | One JSON file in a repo you own (Contents API) | Versioned history for free |
| **GitHub Gist** | One file in a secret gist | Simplest: just a token |

### How it behaves

- Each data edit sets `updatedAt`. **Last write wins** by timestamp: newer cloud data replaces local data, newer local
  data is uploaded, equal means nothing to do.
- A fresh install uses seed data with `updatedAt = 0`, so it takes the cloud copy instead of overwriting it.
- Uploads are debounced (about 1.2 s after the last edit). The app also syncs when it returns to the foreground (if the last
  sync is over a minute old) and when the connection comes back.
- **Failures never block you.** Offline or server errors show a status in the header dot and Settings, and retry with
  growing delays (5 s, 15 s, 1 min, 5 min). Auth or configuration errors do not retry; they explain what to fix.
- GitHub and Gist detect concurrent edits (file sha / gist version). On a conflict the engine re-reads the cloud copy once and
  reconciles; a second conflict is reported as an error (no further retry). In merge mode the upload after a merge has no retry
  at all, so a conflict there shows as an error straight away; the merged data is already saved locally and marked changed, so the
  next automatic sync (about 1.2 s later; with `auto: false`, tap *Sync now*) tries again. Google Sheets never raises a
  conflict: last write wins.
- Rate limits: the Gist and GitHub adapters report a rate-limit 403 as `auth` (their message mentions the rate limit); any other
  4xx (for example 429) maps to `config` in `Clementine.sync.http`. Neither retries. Wait a few minutes and tap *Sync now*;
  the settings are fine.
- Automatic syncing can be switched off per app with `sync: { auto: false }` (the user then taps *Sync now*; the Settings
  checkbox *Sync automatically after changes* overrides it per device), or sync can be removed entirely with `sync: false`.
- Before the cloud replaces local data, the previous local data is kept (one copy, made at pull time). Settings then shows
  **Restore previous data**. It is not a real backup: the next pull overwrites it. Use *Download backup* for that.
- **Device-local state (`ephemeral` keys) and the sync credentials are never uploaded.**

### Keeping both sides' edits

Last write wins can drop edits made on two devices at the same time. If your data is lists of items with an `id`
(and ideally an `updatedAt` per item), merge instead:

```js
Clementine.createApp({
  ...,
  sync: { merge: Clementine.sync.mergeById }       // or your own (local, remote) => merged
});
```

`mergeById` unites arrays by `id`, takes the item with the newer `updatedAt` (ISO string or number), and keeps items that
exist on one side only. Details (`core/lib/merge.js`):

- A key is merged only if **every item in both copies** has an `id`. One id-less item makes that whole list "locker wins".
- Only **top-level** keys are merged. A list nested inside an object is replaced as a whole.
- Keys that exist on one side only are kept. Other keys take the locker's value (when it is newer).
- The result is in local order, with new remote items appended.
- Merge only runs when the cloud copy is newer than local; otherwise the local copy is uploaded.
- **Deletions do not propagate** under merge (an item deleted on one device comes back from the other). Mark items
  `deleted: true` (a tombstone) and hide them. Without `merge`, plain last-write-wins carries deletes along, so no tombstones are
  needed. To purge tombstones, do it rarely, by hand, after every device has synced.

Backups (`core/data/backup.js`) never contain sync credentials or `ephemeral` keys. Restoring offers *Replace* (discard current
data) or *Merge* (`def.merge` or `mergeById`, backup wins ties).

### Setting up each provider

**GitHub Gist** (easiest). github.com → Settings → Developer settings → Personal access tokens → **Tokens (classic)** →
Generate new token (classic). Tick **only the `gist` scope**. (GitHub's docs list a "Gists" account permission for fine-grained
tokens with write access only and no read level, and the gist API docs say "you need the gist OAuth scope", so the classic
token is the documented, safe choice.) In the app choose *GitHub Gist*, paste the token, tap *Connect and sync*; a
secret gist is created and its id is remembered. On your other devices paste the same token and the gist id. A secret gist
is unlisted, not encrypted, so do not store things you would not put behind an unlisted link. If GitHub's screens look different,
search for "create a personal access token" in the [GitHub docs](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens).

**GitHub repository file.** Create a (preferably private) repository. Create a fine-grained token limited to that
repository with **Contents: Read and write**. In the app choose *GitHub repository file*, enter owner, repository, an
optional path (default `clementine-<app>.json`) and branch, and the token. Prefer a private repository: in a public one,
anyone on the internet can read your data.

**Google Sheets.** Create a Google Sheet, open Extensions → Apps Script, paste `docs/sync-gsheets-Code.gs`, set a secret under
Project Settings → Script properties (`TOKEN`), and deploy as a Web app (execute as you, access *Anyone*). Paste the `/exec`
URL and your token into the app. Use one script (or at least one sheet) per app.

Tokens are stored **unencrypted** in the app's localStorage on that device only: anyone who can open that browser or phone
profile can read them, so do not sync on shared computers. Use narrowly scoped tokens with an expiry, one per app, and revoke
them on GitHub if a device is lost or a token leaks (then create a new one and paste it again). Never paste tokens into chats,
screenshots, `app.js` or `manifest.json`. For Sheets use a long random `TOKEN`, never a password; rotate it by changing the
script property and redeploying. "Execute as Me, access Anyone" means the script runs with your Google account's power and the
web address plus the secret are the only protection. Clementine replaces the token with `***` in error messages only when its
exact text appears in the message (and the token is longer than 3 characters), so it is a safety net, not a guarantee.

"Test connection" checks credentials without touching your app's data or the cloud copy. One exception: for Sheets, the script
may add an empty `ClementineData` tab (`insertSheet` in `sync-gsheets-Code.gs`) if it does not exist yet.

### Writing your own adapter

An adapter is a factory returning four functions. This is the whole contract (the showcase app has a working example):

```js
Clementine.sync.register("my-backend", (config, ctx) => ({
  validate: () => (config.url ? null : "Enter a URL"),         // message or null
  test: async () => "Connected",                                // throw on failure
  pull: async () => null,                                       // or { state, updatedAt, rev }
  push: async ({ state, updatedAt }, rev) => ({ rev: newRev })  // throw Clementine.sync.error("conflict", "...") if rev is stale
}), {
  label: "My backend",
  help: "Shown above the form.",
  fields: [{ name: "url", label: "URL", type: "url", required: true }]
});
```

`ctx.appId` and `ctx.saveConfig(patch)` are available. Errors should carry a code: `network`, `auth`, `conflict`, `config` or
`server` (`Clementine.sync.error(code, message)`; `Clementine.sync.http(url, init, explain)` does the mapping for `fetch`).
Never put secrets into error messages.

Drop providers you do not use to save space: `./build.sh apps/x --only-sync github,gist` (or `none`).

## 7. Mobile-first and offline-first rules

Do:

- Design for 360 to 400 px wide first. Use `cl-stack`, `cl-row` and `cl-grid` and let things wrap.
- Keep touch targets at least 44 px (`cl-btn` already is; `cl-btn-sm` is 38 px, use it for secondary list actions only).
- Use `font-size: 16px` or more in inputs (smaller text makes some phones zoom on focus). `cl-field` does this.
- Put primary actions where a thumb reaches them, and use modals (bottom sheets) for editing.
- Treat state as the truth. Render from it, save it, and let sync catch up later.
- Handle empty states (`cl-empty`) and long text (`cl-wrap`, `overflow-wrap: anywhere`).
- Bundle everything: no CDN scripts, web fonts or remote images. The build does not need the network and neither does the app.
- Use `var(--safe-b)` etc. (or the provided classes) near screen edges.

Do not:

- Hover-only features. Use buttons.
- `alert()`, `confirm()`, `prompt()`: use `Clementine.confirm/alert/dialog`.
- `onclick="..."` attributes: use `data-action`.
- Fixed colours: use palette variables so dark mode and palettes keep working.
- Block the UI on a network call. Update state first; sync runs by itself.
- Put forms people type into inside a rendered region.

## 8. WebView compatibility checklist

These are the things that work in a desktop browser but broke in embedded Android WebViews. Clementine already handles
them. They matter if you write your own CSS or JS.

| Rule | Why |
|---|---|
| No `<dialog>` / `showModal()` | Unreliable top-layer behaviour in some WebViews. Use `cl-backdrop` + `cl-modal`. |
| Modals have no `max-height` and no `100vh`/`100dvh`: the dialog takes its natural height and the backdrop scrolls | A WebView can report a wrong viewport height; height-based clipping then hides the dialog or its buttons. |
| One delegated listener (`data-action`), no inline handlers | Survives re-rendering and works for dynamically created buttons. |
| `viewport-fit=cover` plus safe-area padding | Notches and gesture bars. |
| `touch-action: manipulation` on buttons | Removes the double-tap-zoom delay. |
| Guard `localStorage` (try/catch) | Blocked or full storage must not crash the app. |
| Downloads via `Blob` + `<a download>`, revoke the URL after about 1.5 s; inside Crate use the bridge | WebViews read blob URLs lazily. |
| Prefer plain hex colours; avoid very new CSS (`oklch`, `color-mix`, and the `inset` shorthand: write `top/right/bottom/left`) | Older System WebViews. A fixed overlay whose `inset` is ignored ends up off-screen. |
| No `?.` / `??` in framework code; the framework sticks to ES2017 | Android System WebView versions vary. (Your own app code can use modern syntax if your phone's WebView is current.) |
| Do not rely on `requestAnimationFrame` for correctness | It does not run in hidden tabs. Clementine renders on a microtask. |
| An edge-to-edge host (`setDecorFitsSystemWindows(false)`) must apply `imePadding()` to the WebView | `adjustResize` does nothing in edge-to-edge mode, so otherwise the keyboard covers the page and the bottom of dialogs. Crate does this; the template viewport also sets `interactive-widget=resizes-content` for phone browsers. |

## 9. Using it with Crate

- Import `out/<id>.html` (or `.zip`) from the Crate dashboard. The app id is derived from the **file name**. Re-importing
  the same name with "Update" keeps the app's storage.
- Apps cannot link to each other in Crate (each has its own address). Pack apps that belong together with `bundle.sh`, see
  [Bundling several apps into one](#bundling-several-apps-into-one).
- A zip contains `index.html`, `manifest.json` and `icon.png`. Crate reads `name`, `description`, `version`, `category`, `icon`.
- Inside Crate, backups use the native "save file" dialog (`AndroidHub.saveFile`). In a browser they are normal downloads.
- When Crate offers it, the theme code calls `AndroidHub.setSystemBars(bgColor, isDark)` so the status and navigation bars match
  the palette. On older builds the call is skipped silently.
- `Clementine.env.isHub` tells you whether you run inside Crate; `Clementine.hub.call("method", ...)` calls a bridge method if it exists.
- Debugging: connect the phone and use `adb logcat` (Crate logs console output under the tag `Crate.WebView`), or for debug
  builds open `chrome://inspect` on the laptop.

## 10. Recipes

**A list with a filter and search that does not lose focus.** Keep `filter` and `query` under an `ephemeral` key, render the
search `<input value="${state.ui.query}" data-action="search">` in a region, and set `state.ui.query = value` in the action.
The input re-renders on each keystroke and Clementine restores focus and caret. See `docs/examples/showcase/app.js`.

**Add/edit in a bottom sheet.** One static modal with a form. `book.new` calls `forms.fill(form, defaults)` and opens it;
`book.edit` fills it from the item; `book.save` validates, then updates or adds and closes. See the showcase.

**Confirm before deleting.** `<button data-action="item.delete" data-id="${i.id}" data-confirm="Delete it?" data-danger>`.

**Import from pasted text.** A modal with a textarea and a preview region bound to `state.ui.draft`; parse in `render`, commit in an action.

**Recurring or dated items.** Use `Clementine.dates.add(iso, n, "months")` (month-end safe) and `dates.relative(iso)` for labels.

**Per-item timestamps for merge-friendly sync.** Set `item.updatedAt = Date.now()` whenever you change an item and use
`sync: { merge: Clementine.sync.mergeById }`.

**Adopting an app that already saved data.** Pass its old storage key and a `migrate` that returns the new shape:
`persist: { key: "old_key_v1", migrate: (old) => ({ items: old.items }) }`. Old data without the Clementine envelope is passed to
`migrate(old, 0)`, and `old.updatedAt` is honoured if present.

**A custom section in Settings.** `settings({ html, state }) { return html`...`; }` plus actions for its buttons.

## 11. Troubleshooting

| Symptom | Likely cause |
|---|---|
| `Unknown action "x"` toast and console error | A typo in `data-action`, or the action is not in `actions`. |
| `action name "x" is reserved` | That exact action name is Clementine's. Do not start your own names with `modal.`, `theme.`, `backup.`, `sync.`, `settings.` or `lang.`. |
| Text typed in a field vanishes | The field is inside a rendered region and not bound to state. Move the form out (static markup or modal) or bind `value`. |
| Warning "state was modified during render" | `render` must not write state. Move the write into an action. |
| `aria-pressed=""` or other empty attributes | Booleans interpolate as nothing. Use `String(flag)`. |
| Data gone after updating the app in Crate | The id (file name) changed, so it is a different app with different storage. Import with the same name, or restore a backup. |
| "Could not save on this device" in Settings | Storage is full or blocked. Download a backup. |
| Sync shows "Apps Script returned a web page" | Deploy the script as a Web app with access *Anyone* and paste the `/exec` URL. |
| GitHub says "refused access" | The token lacks permission on that repository or gist, or it expired. Use *Test connection*. |
| The page is blank | Open the console (`adb logcat` or browser dev tools). A syntax error in `app.js` or an `id` mismatch with `manifest.json`. |
| The phone still behaves like the old build | Compare the build id in Settings, under About, with the one `./build.sh` printed. If they differ, the old file is still installed (and remember that an app's own changes do not change the build id). |
| A link to another of my apps does nothing in Crate | Apps are separate in Crate. Pack them into one app with `./bundle.sh` and list the link's file name as `file` in `bundle.json`. |
| Build says "contains a literal </script" | Write `<\/script>` inside inline JavaScript strings. |
| Tests report "no result from the page" | A script error before the tests ran: open `out/sour-*.html` in a browser to see it. |

## 12. Testing with Sour

Sour is the test framework in `sour/`. It needs no installation: a test run is one HTML page, which runs in any browser,
headless on the laptop, and inside Crate on the phone.

```js
describe("my app", () => {
  it("adds a to-do", async () => {
    fakeStorage();                          // isolate from the real localStorage
    const app = Clementine.lastApp;         // the app defined by app.js (test builds do not auto-start it)
    app.start(mount(""));                   // render it into a sandbox
    Sour.cleanup(app.destroy);

    type(app.$("#todo-text"), "Buy milk");
    submit(app.$("form"));
    await tick();                           // let the render happen
    expect(app.$$(".cl-item-title").map((n) => n.textContent)).toEqual(["Buy milk"]);
  });
});
```

Run it:

```sh
./build.sh apps/my-app --tests                         # writes out/my-app.test.html
./sour/sour.sh --headless out/my-app.test.html         # prints failures; exit code 0, 1, 2 or 3 (see below)
./sour/sour.sh out/my-app.test.html                    # (no --headless) just prints the page path to open in a browser
```

Exit codes of `--headless`: **0** all tests passed; **1** some tests failed; **2** no trustworthy result (the page crashed or timed out, a test file did not load and shows as `LOAD ERROR file:line`, or no test ran at all);
**3** no Chromium/Chrome found (set `SOUR_BROWSER` to its path).

The page shows a live report with a "re-run failed" button and a `?grep=text` filter. To run the tests **on the phone**, import
`out/my-app.test.html` into Crate like any app: that tests the real WebView, which is where compatibility bugs appear.

Helpers worth knowing (full list in `sour/README.md`): `fakeStorage()`, `fakeFetch(routes)`, `fakeTimers()`, `fakeHub()`, `mount(html)`,
`click`, `type`, `change`, `submit`, `press`, `tick`, `waitFor`, `snapshotHTML`, `expectContrast`.

What to test in an app: the actions (state after a click or submit), what is rendered for key states (empty, long text, many items),
persistence across `destroy()` + `start()`, and, if you use sync, a custom adapter against `fakeFetch`. Use `Clementine.lastApp.destroy()`
(through `Sour.cleanup`) so each test starts clean.

## 13. Contributing to Clementine

Layout of the framework (source of truth is `core/`; `dist/` is generated):

```
core/order.txt         the load order: every framework file is listed here
core/lib/              util, env, store, html, patch, storage, dates, actions, app
core/ui/               toast, modal, confirm, forms, theme, icons, settings, shell
core/data/             backup, sync (+ gsheets, github, gist adapters)
core/css/              base, components, modal
core/themes/           one file per palette (light + dark)
build.sh  new.sh  test.sh  lint.sh  template.html     thin wrappers; the code is build.py, new.py, test.py and lint.py
templates/app/         the app that new.sh copies (__ID__ and __NAME__ are filled in)
templates/app-i18n/    the files that new.sh --i18n lays over it (locales, t() in app.js)
sour/                  the test framework
test/                  Clementine's own tests (Sour), and Python tests for the build, the runner and the guides' code samples
docs/examples/showcase/  the example app and its tests
grove/                 finished apps (Deadlines, Sell Orders)
docs/                  this guide, kitchen sink, Apps Script
```

Rules: framework files are classic scripts (an IIFE that attaches to `window.Clementine`), not ES modules, so building is just
concatenation. Stay with ES2017 syntax. No literal `</script` in any source. The tools are Python 3 with the standard library only (`build.py`, `sour/sour.py`, `new.py`, `test.py`); the `.sh` files are thin wrappers, and `herbarium/publish.sh` is the only real shell script (strictly POSIX `sh`).

Adding a component: write the CSS in `core/css/components.css` using only palette variables, add it to `docs/kitchen-sink.src.html`,
add behaviour (if any) as a file under `core/ui/` listed in `order.txt`, and write Sour tests in `test/`.

Adding a palette: see [Themes](#adding-your-own-palette).

Before committing: `./test.sh` (builds `dist/`, checks that every `.js` file parses with `./lint.sh`, then runs the Python tests and the Sour, Clementine, example and guide suites headless; any example with a `tests/` folder is picked up by itself). Regenerate the
gallery with `./build.sh --kitchen-sink`. Bump `core/VERSION` for a release; it is stamped into every built file together with the build id (see [Version and build id](#version-and-build-id)).

## 14. Versioning and stability

Clementine uses [semantic versioning](https://semver.org): `MAJOR.MINOR.PATCH`, starting at 1.0.0.

- **Patch** (1.0.1): bug fixes. Nothing to change in your app.
- **Minor** (1.1.0): new features that are backwards compatible. Your app and its saved data keep working.
- **Major** (2.0.0): may break things. The release notes say what and how to move over.

**What the promise covers (the public API).** Everything this guide documents:

- `Clementine.createApp` and its options, and the contexts passed to `render`, `actions`, `settings` and `migrate`;
- the `Clementine.*` helpers described in [Reference](#4-reference) (`html`, forms, dates, toasts, dialogs, modals,
  themes, icons) and the [sync adapter contract](#writing-your-own-adapter);
- the `data-*` attributes this guide documents (such as `data-action`, `data-region` and `data-confirm`);
- the `cl-*` classes and palette variables listed in [Themes](#5-themes) and *CSS building blocks*;
- the app folder, the keys of `manifest.json` (including `scripts`, `styles`, `body` and `i18n`), the format of locale files and the options of `build.sh`;
- the localization API: `t`, `app.i18n` and the `cl.*` keys of `core/locales/en.json` (a key may be added in a minor release, and is then English until translated);
- the data formats: saved data (the envelope with its `version`), backup files and sync files. A later 1.x release reads
  what an earlier 1.x release wrote.

**What it does not cover.**

- Anything this guide does not document, and anything whose name starts with an underscore (such as `app._ui`).
- Where things live inside `core/`, the exact HTML and CSS a build produces, and the value of the build id.
- Small visual refinements: spacing, shadows and the exact colours of a palette may change in a minor release.
- Sour, the test framework, has its own version (still 0.x) and its helpers may change. Examples and the Clementine Herbarium
  guides are not part of the API either.

**Removing something.** A documented feature is not removed in 1.x. If it has to go, it is marked deprecated in a minor release
(in the release notes, and with a console warning where that is practical) and removed in the next major release.

The same promise applies to the tools: `build.sh` and `sour.sh` need Python 3.7 or newer (see [Quick start](#1-quick-start)).

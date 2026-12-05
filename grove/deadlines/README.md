<p align="center">
  <img src="icon.png" alt="" width="128" height="128">
</p>

<h1 align="center">Deadlines</h1>

<p align="center"><em>Projects, recurring tasks and an overview of approaching deadlines.</em></p>

A [Clementine](../../core/README.md) app in the [Grove](../README.md).

## What you can do

- **Group tasks into projects.** Add, rename, collapse or delete a project; tasks have a name, a description and a deadline.
- **See what is coming.** The overview lists overdue, today's and upcoming tasks, so nothing slips.
- **Repeat tasks.** Daily, weekly, monthly, yearly or a custom interval. The next date counts from the deadline or from when you completed the task.
- **Reschedule overdue work in one go.** Select the overdue tasks and move them to today, tomorrow, or a date you pick.
- **Import a plain-text list.** Paste one task per line into the importer; duplicates are skipped.
- **Keep your data.** It is saved on your device. Backup, restore and optional sync (Google Sheets, GitHub or Gist) are in Settings. Light/dark mode and palettes too.

## Quick start

From the repository root:

```sh
./build.sh grove/deadlines          # out/deadlines.html
./build.sh grove/deadlines --zip    # also out/deadlines.zip (minified, for Crate)
```

Open `out/deadlines.html` in a browser, or import the ZIP into [Crate](../../crate/README.md). **Keep the file name stable**: it is the app id, and so decides where your data lives.

## Tests

```sh
./build.sh grove/deadlines --tests && ./sour/sour.sh --headless out/deadlines.test.html
```

`./test.sh` also runs them, in plain, shaken and minified builds.

## How it is organised

The code is split into several files, listed in `manifest.json` in load order (there are no modules, so a file can only use what the files before it made):

| File | Job |
|---|---|
| `js/helpers.js` | constants and pure functions (dates, recurrence, the importer's parser) |
| `js/overview.js` | the approaching-deadlines overview |
| `js/components.js` | the rendered regions (summary, controls, projects) |
| `js/modals.js` | opening and filling the task and project forms |
| `js/actions.js`, `js/batch-actions.js`, `js/import-actions.js` | what the buttons do |
| `app.js` | `Clementine.createApp`: state, saving, seed data, merge |
| `body.html`, `app.css` | the page and its forms, and the styles |

To learn how to build an app like this, see the [Herbarium](../../herbarium/README.md).

<p align="center">
  <img src="icon.png" alt="" width="128" height="128">
</p>

<h1 align="center">BioMarkers</h1>

<p align="center"><em>Track blood biomarkers over time against your lab's own reference ranges.</em></p>

A [Clementine](../../core/README.md) app in the [Grove](../README.md).

## What you can do

- **Monitor the markers you care about.** Biomarkers are grouped by panel (Lipids, Metabolic, Vitamins...) and each card shows the latest result, its zone (optimal, borderline, low or high risk) and the change since the previous checkup.
- **Use the right ranges.** Reference rules are specific to a lab and versioned by date, so an old result is judged by the rule that applied then. A default rule fills the gaps.
- **Mix labs and units.** A rule records the unit its lab prints plus a *factor to chart unit* (Vitamin D: 1 nmol/L = 0.4006 ng/mL; common factors are pre-filled). Every reading is converted for the chart, deltas and velocity; each lab period gets its own band, and each lab its own marker shape. A toggle switches to "% of optimal range". Readings in a unit with no rule are kept but flagged *unit?* and left off the chart.
- **Set zones visually.** The rule form has *Two-sided / Lower is better / Higher is better* presets and a live zone strip that redraws as you type, and it checks that the four thresholds are in order.
- **See the trend.** Each marker shows the absolute and percentage change, days since the previous result and the velocity per 30 days, with a chart and full history.
- **Log and review checkups.** Add, edit or delete a result with its lab, unit, fasting flag and notes; the *Results* view lists everything and exports the current view as CSV.
- **Clear controls.** Every button pairs an icon with a text label (including the zone filters), plus a tooltip and an accessible name.
- **Keep your data.** It is saved on your device. Backup, restore and optional sync to **Google Sheets** (or GitHub or Gist) are in Settings. Light/dark mode and palettes too.

## Quick start

From the repository root:

```sh
./build.sh grove/biomarkers          # out/biomarkers.html
./build.sh grove/biomarkers --zip    # also out/biomarkers.zip (minified, for Crate)
```

Open `out/biomarkers.html` in a browser, or import the ZIP into [Crate](../../crate/README.md). **Keep the file name stable**: it is the app id, and so decides where your data lives.

## Google Sheets sync

Sync keeps your results the same on every device. It is built into Clementine, so the app needs no code for it: you only set up the Sheet once.

1. Create a Google Sheet, then open *Extensions > Apps Script* and paste in [`docs/sync-gsheets-Code.gs`](../../docs/sync-gsheets-Code.gs).
2. In *Project Settings > Script properties*, add `TOKEN` with a long random secret you invent.
3. *Deploy > New deployment*, type *Web app*, *Execute as: Me*, *Who has access: Anyone*. Copy the URL that ends in `/exec`.
4. In BioMarkers open *Settings > Sync*, choose *Google Sheets*, paste the URL and the token, then *Test* and *Connect*.

Use one Sheet and one script for this app. The data is stored as JSON in a sheet called `ClementineData`; "Anyone" only means someone who knows both the URL and the token. When two devices change data at once, the newer copy wins, and results are merged by id so a log entry is not lost. *Restore previous* in Settings undoes a sync you did not want.

## Tests

```sh
./build.sh grove/biomarkers --tests && ./sour/sour.sh --headless out/biomarkers.test.html
```

`./test.sh` also runs them, in plain, shaken and minified builds.

## How it is organised

The code is split into several files, listed in `manifest.json` in load order (there are no modules, so a file can only use what the files before it made):

| File | Job |
|---|---|
| `js/seed.js` | default reference rules and sample checkups |
| `js/helpers.js` | zones, date-versioned reference lookup, timelines and velocity, state normalising |
| `js/units.js` | unit conversion: chart unit per marker, factor lookup, preset factors |
| `js/icons.js` | the icon set and the label helper for the buttons |
| `js/components.js` | the rendered regions (toolbar, monitor, references, log) |
| `js/modals.js` | opening and filling the measurement, rule and monitor forms |
| `js/actions.js` | what the buttons do, including the CSV export |
| `app.js` | `Clementine.createApp`: state, saving, seed data, sync merge |
| `body.html`, `app.css` | the forms, and the styles |

To learn how to build an app like this, see the [Herbarium](../../herbarium/README.md).

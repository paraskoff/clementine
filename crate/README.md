<p align="center">
  <img src="../blossoms/crate-web.png" alt="Crate: a wooden crate full of clementines" width="480">
</p>

<h1 align="center">
  <img src="../florets/crate.svg" alt="" width="40" height="40" align="absmiddle">
  Crate
</h1>

<p align="center"><em>The Android home for Clementine apps.</em></p>

<p align="center">
  <a href="https://github.com/paraskoff/clementine/actions/workflows/ci.yml"><img src="https://github.com/paraskoff/clementine/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
</p>

Clementine turns a few files into a single offline HTML app. Crate is the Android app that runs those apps. Install Crate
once, then import, update, export and remove apps as often as you like without rebuilding anything.

Crate is not limited to Clementine. Any self-contained HTML file, or a ZIP with an `index.html` at its root, will run.

The source code lives in this folder, next to the rest of Clementine.

## What it does

- Keeps your apps in one library, each with its own name, description, category and icon.
- Opens an app full screen inside a WebView, below the status bar and above the navigation bar.
- Pins any app to the home screen as its own shortcut.
- Imports and exports apps as a single HTML file or a ZIP, using Android's file picker.
- Starts in dark theme. A button on the dashboard switches to light.

Every app gets its own origin (for example `https://my-app.apps.local/`), so LocalStorage and IndexedDB are never shared
between apps. Crate does not run a server: the app's files are read from private storage through `WebViewAssetLoader`,
with no open port. The apps themselves can still use the internet. An app might, for example, sync its data to a Google
Sheet over HTTPS, which is why Crate holds the INTERNET permission. Apps that never make requests work fully offline.

## Using it with Clementine

Build your app as a ZIP, copy it to the phone, and import it in Crate:

```sh
./build.sh apps/hello --zip     # from the repo root: writes out/hello.zip
```

The ZIP carries the minified `index.html`, a `manifest.json` and an icon, so Crate fills in the name and icon for you. The
build removes its own file lists (such as `scripts`) from the shipped manifest, since everything is already inlined into
`index.html`. Keep the file name stable, because it becomes the app id and decides where the data lives. The
[core README](../core/README.md) covers the build commands, and the [Nursery](../nursery/README.md) exports ZIPs that Crate can import.

## Build

You need Android Studio, Android SDK Platform 35 and JDK 17. The Gradle project is this `crate/` folder, not the repo root.

1. Open `crate/` in Android Studio and let Gradle sync.
2. Connect a device or start an emulator.
3. Choose **Build → Build APK(s)**, or run `./gradlew assembleDebug` from `crate/`.
4. Install `app/build/outputs/apk/debug/app-debug.apk`.

## Import formats

**Single HTML file.** It is installed as `index.html`. The registration dialog lets you edit the name, description and category, and pick an icon.

**ZIP package.** Put `index.html` at the root, along with any CSS, scripts, images and fonts it uses by relative path. An optional `manifest.json` supplies defaults:

```json
{
  "name": "Shopping List",
  "description": "Groceries and household items",
  "version": "1.3",
  "entry": "index.html",
  "icon": "icon.png",
  "category": "Home"
}
```

Crate reads only the fields above and ignores any others (a Clementine manifest also has `id` and `palette`, for example).
Anything you type in the registration dialog overrides the manifest, and an icon you pick replaces the packaged one.
A package may hold several Clementine apps: `bundle.sh` (in the Clementine repo) packs apps that link to each other into one app, because Crate cannot follow a link from one app to another. The result is an ordinary single `index.html` or ZIP.
Extraction rejects path traversal and stops at 2,000 entries or 100 MB of expanded data.

## Managing apps

The overflow menu on each app lets you:

- open it, or edit its name, description, category and icon;
- pin a home-screen shortcut;
- update it from a new HTML file or ZIP, keeping its id and stored data;
- export it as a ZIP;
- remove it, keeping or erasing its stored data.

## Your data

LocalStorage and IndexedDB belong to the WebView, not to the app's files. Updating an app keeps them. Exporting an app does
not include them, so use the app's own backup feature (Clementine apps have one in Settings). Removing an app lets you
choose whether its data goes too.

## Debugging

Debug builds log the WebView console to Logcat under the tag `Crate.WebView` and allow remote inspection. Connect the phone
over USB with USB debugging on, open `chrome://inspect/#devices` in desktop Chrome, and inspect the WebView to see console
errors and failed requests.

## Security

Imported HTML is executable code, so only import apps you trust. There is no general JavaScript-to-Kotlin bridge. The one
exception is `AndroidHub.saveFile`, which writes a file only after you confirm in Android's save dialog. Crate has the
INTERNET permission so apps can make their own HTTPS requests, for example for cloud sync. Whether those succeed depends on
the app and the server.

## Status

The project has not yet had a full test pass on a range of devices. Try it with your own apps before trusting it with data you cannot replace.

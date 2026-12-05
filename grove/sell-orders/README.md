<p align="center">
  <img src="icon.png" alt="" width="128" height="128">
</p>

<h1 align="center">Sell Orders</h1>

<p align="center"><em>Track how close your stocks are to their sell-at prices.</em></p>

A [Clementine](../../core/README.md) app in the [Grove](../README.md).

## What you can do

- **Add sell orders**: a ticker symbol and the price you want to sell at.
- **See the distance to target.** Each order shows the current price, today's move, the 52-week range and how far the price is from your target, sorted with the closest first.
- **Refresh prices.** Quotes come from [Finnhub](https://finnhub.io) (you enter your own free API key in Settings), with Yahoo Finance as a fallback. Results are cached for 24 hours.
- **Edit or delete** orders one at a time or several at once.
- **Export and import** your orders as JSON.
- **Keep your data.** Orders are saved on your device. Backup, restore and optional sync are in Settings, with light/dark mode and palettes.

Prices need a network connection; the orders themselves work offline. This is a personal tracker, not financial advice.

## Quick start

From the repository root:

```sh
./build.sh grove/sell-orders          # out/sell-orders.html
./build.sh grove/sell-orders --zip    # also out/sell-orders.zip (minified, for Crate)
```

Open `out/sell-orders.html` in a browser, or import the ZIP into [Crate](../../crate/README.md). **Keep the file name stable**: it is the app id, and so decides where your data lives.

## Tests

```sh
./build.sh grove/sell-orders --tests && ./sour/sour.sh --headless out/sell-orders.test.html
```

`./test.sh` also runs them, in plain, shaken and minified builds.

## How it is organised

The files are listed in `manifest.json` in load order:

| File | Job |
|---|---|
| `js/helpers.js` | constants and pure functions (validation, sorting, distance to target) |
| `js/icons.js` | the small status icons |
| `js/quotes.js` | the parts that touch the network: Finnhub, Yahoo Finance, saving a file |
| `js/components.js` | the rendered toolbar and list |
| `js/actions.js` | what the buttons do: orders, refresh, export, import, the API key |
| `app.js` | `Clementine.createApp`: state and saving |
| `body.html`, `app.css` | the page and the add/edit form, and the styles |

To learn how to build an app like this, see the [Herbarium](../../herbarium/README.md).

<p align="center">
  <img src="icon.png" alt="" width="128" height="128">
</p>

<h1 align="center">Sell Orders</h1>

<p align="center"><em>Track how close your stocks are to their take-profit and stop-loss prices.</em></p>

A [Clementine](../../core/README.md) app in the [Grove](../README.md).

## What you can do

- **Add sell orders**: a ticker symbol, your entry price, a take profit and, optionally, a stop loss.
- **See the distance to target.** Each row shows the current price, today's move, the 52-week range and a progress bar from stop loss to take profit with the distance still to go, sorted with the closest first.
- **Buy a ticker more than once.** Adding a ticker you already have records another buy. With shares on each buy, the entry is your average cost weighted by shares (a fixed monthly amount averages below the plain mean of the prices), and the popup shows your position and the money at risk and at stake. Buys are listed in the popup, where you can add or remove them.
- **Check the risk and reward.** Tap a ticker for a popup, in the spirit of the Stop Loss & Take Profit lab in the Herbarium: risk and reward per share, the risk-to-reward ratio and a verdict (1 : 2 or better is healthy).
- **Refresh prices.** Quotes come from [Finnhub](https://finnhub.io) (you enter your own free API key in Settings), with Yahoo Finance as a fallback. Results are cached for 24 hours.
- **Edit or delete** orders one at a time or several at once.
- **Keep your data.** Orders are saved on your device. Backup, restore (export and import) and optional sync are in Settings, with light/dark mode and palettes.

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
| `js/helpers.js` | constants and pure functions (validation, risk and reward, sorting, distance to target) |
| `js/icons.js` | the small status icons |
| `js/quotes.js` | the parts that touch the network: Finnhub, Yahoo Finance, saving a file |
| `js/components.js` | the rendered toolbar, list and risk/reward popup |
| `js/actions.js` | what the buttons do: orders, refresh, the API key |
| `app.js` | `Clementine.createApp`: state and saving |
| `body.html`, `app.css` | the page, the add/edit form and the popup, and the styles |

To learn how to build an app like this, see the [Herbarium](../../herbarium/README.md).

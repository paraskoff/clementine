<p align="center">
  <img src="icon.png" alt="" width="128" height="128">
</p>

<h1 align="center">Signals</h1>

<p align="center"><em>Technical-analysis signals for the stocks in your portfolio, each explained in plain words.</em></p>

A [Clementine](../../core/README.md) app in the [Grove](../README.md).

## What you can do

- **Two views**, like BioMarkers. **Signals** comes first and is the default: the feed, its filters, the log and the guide. **Portfolio** is where you manage tickers: add, remove, refresh, and open a ticker. Each tab shows a count.
- **Keep a portfolio.** Add a ticker (it joins once its price history has loaded, so a typo never leaves a dead row) and remove one or several at once.
- **See the signals that matter.** The **Signals** feed lists every active signal across your portfolio, most important first, with how many sessions ago it fired. Chips narrow it to **Bullish** or **Bearish**. Sort by **Importance** (the default) or **Newest** (the latest date on top). With 4 or more tickers a **Stock** dropdown narrows the feed to one of them, and the chips and the Log button follow it.
- **Know what you have seen.** A signal you have not seen yet is marked **NEW**; once you open its explanation it shows a small green **✓ Seen** pill instead. Opening a ticker marks nothing, and there is no button to tap: reading is what counts.- **Signals stay as long as they matter.** A High signal (golden cross, 52-week high) stays for 10 sessions (about 2 weeks), Medium for 5, Low for 3. A signal you have not opened stays for up to 20 sessions, so a week away hides nothing.
- **Keep a log.** Whenever a stock's history refreshes, the app records what changed: a signal appeared, a signal expired, or the stock's overall lean changed (Bullish, Mixed, Bearish). Open the log from the toolbar, or from a stock's popup for that stock only.
- **Export the log.** Export one stock or all of them as **CSV** (columns: logged_at, symbol, event, signal, signal_kind, direction, importance, signal_date, price, bias_from, bias_to, detail) or **JSON**, for analysis outside the app. Times are UTC. The log is saved with your data (backup, restore and sync), keeps up to 5,000 entries, and stays when you remove a stock.
- **Understand every signal.** Tap a signal, or the **?** button for the whole guide. Each one answers four questions: what is it, why does it matter, how is it usually read, and when can it mislead. The numbers of this time (for example "RSI fell from 74 to 68") are shown with it.
- **Open a ticker** for its chart (price, 50-day and 200-day averages, a dot on each signal), RSI, long-term trend, year range and its signals.
- **Refresh when you want.** History is cached for 24 hours per ticker. Signals are worked out from the saved history, so looking at them costs no API calls; the refresh button bypasses the cache.

## The signals

| Importance | Signal |
|---|---|
| High | Golden cross / death cross (50-day vs 200-day average), 52-week high / low, MACD turn that agrees with the 50-day trend |
| Medium | RSI leaving oversold / overbought, price crossing the 50-day or 200-day average, Bollinger band breakout, volume surge (2× usual) on a move of 3% or more |
| Low | MACD turn against the trend, price crossing the 20-day average |

Signals describe what the chart did. They do not predict what comes next. This is not financial advice.

## Data

One call per ticker fetches a year of daily candles, from the first source that answers:

1. **[Finnhub](https://finnhub.io)**, if you gave a key in Settings. Price history is a paid Finnhub feature, so a free key is skipped.
2. **[Twelve Data](https://twelvedata.com)**, with a free key from Settings (800 calls a day; a ticker costs one call per day). **This is what makes the app work in a browser**: it allows web pages to call it.
3. **Yahoo Finance**, with no key. Yahoo does not allow web pages to call it (CORS), and the free public proxies that used to work have gone, so this only works where that block does not apply, for example inside Crate.

The keys and the saved history stay on your device (never synced or backed up). The portfolio itself is saved on your device, with backup, restore and optional sync in Settings. Tickers are fetched one at a time, as the free Twelve Data plan allows 8 calls a minute.

Prices need a network connection; the portfolio and the saved history work offline.

## Quick start

From the repository root:

```sh
./build.sh grove/signals          # out/signals.html
./build.sh grove/signals --zip    # also out/signals.zip (minified, for Crate)
```

Open `out/signals.html` in a browser, or import the ZIP into [Crate](../../crate/README.md). **Keep the file name stable**: it is the app id, and so decides where your data lives.

## Tests

```sh
./build.sh grove/signals --tests && ./sour/sour.sh --headless out/signals.test.html
```

`./test.sh` also runs them, in plain, shaken and minified builds.

## How it is organised

The files are listed in `manifest.json` in load order:

| File | Job |
|---|---|
| `js/helpers.js` | constants and pure functions (candles, parsing, the 24-hour freshness check) |
| `js/indicators.js` | the maths: moving averages, RSI, MACD, Bollinger bands, volume ratio |
| `js/signals.js` | `SIGNAL_INFO` (the explanation of every signal), `detectSignals`, ranking and the portfolio feed |
| `js/log.js` | the signal log: what changed since last time, CSV and JSON export (pure) |
| `js/icons.js` | the small icons |
| `js/quotes.js` | the parts that touch the network: Finnhub, Twelve Data, Yahoo Finance, the 24-hour cache |
| `js/components.js` | the rendered toolbar, feed, table, chart, signal explanations and guide |
| `js/actions.js` | what the buttons do: add, remove, details, refresh, the log and its export, the API keys |
| `app.js` | `Clementine.createApp`: state and saving |
| `body.html`, `app.css` | the page, the popups and the styles |

To learn how to build an app like this, see the [Herbarium](../../herbarium/README.md).

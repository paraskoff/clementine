<p align="center">
  <img src="icon.png" alt="" width="128" height="128">
</p>

<h1 align="center">Signals</h1>

<p align="center"><em>Technical-analysis signals for the stocks in your portfolio, each explained in plain words.</em></p>

A [Clementine](../../core/README.md) app in the [Grove](../README.md).

## What you can do

Four sections, in a strip of tabs at the top: **Signals** (the first, and the default), **Portfolio**, **Log** and **Learn**. The strip works the same on a phone (icon over label) and on a laptop (one row, with the cards in two columns), and stays in view as you scroll. Built for a phone first, with 10 or more stocks in mind.

### Signals

- **See the signals that matter.** A status line ("82 active signals · updated today 14:05", with a Refresh button), then every active signal across your portfolio, most important first, with how many sessions ago it fired. Chips narrow it to **Bullish** or **Bearish**; the **Sort** picker orders by **Importance** (the default) or **Newest** (the latest date on top). With 4 or more tickers a **Stock** picker narrows the feed to one of them, and the chips count within it.
- **Confluence.** When one stock fires two or more signals the same way within 5 sessions, and their importance adds up to 4 or more (so two Low signals do not count), the cards carry a **Confluence ×N** badge and a Confluence chip appears (an icon on phones). A cluster also adds a point to the stock's lean.
- **Know what you have seen.** A signal you have not seen is marked **NEW**; once you open its explanation it shows a green **✓ Seen** pill instead. Opening a ticker marks nothing, and there is no button to tap: reading is what counts.
- **Signals stay as long as they matter.** A High signal stays for 10 sessions (about 2 weeks), Medium for 5, Low for 3. A signal you have not seen stays up to 20 sessions, so a week away hides nothing.
- **A track record on every signal.** Cards show how that kind of signal has done on your stocks ("Your stocks: 8 of 12 higher after 10 sessions"), and its explanation adds the numbers for this stock and for all of yours: how many cases, how often the price moved the way the signal pointed 10 sessions later, and the median move. It is measured on the history saved on the device, always shown with the number of cases, and a few cases are called out as too few.
- **Understand every signal.** Tap a card and its short explanation answers four questions: what is it, why does it matter, how is it usually read, and when can it mislead, with the numbers of this time (for example "RSI fell from 74 to 68"). The words that have a dictionary card are dotted links, and **Read the full guide** at the bottom opens that signal in Learn.
- **Compact cards.** The first row holds the arrow, the ticker, its NEW or Seen status and the importance; the signal's name is on the second row (with the Confluence badge beside it), then what happened, and one row with the date and the explanation link.

### Portfolio

- **Add** a ticker (it joins once its price history has loaded, so a typo never leaves a dead row), **refresh**, and **remove** one or several at once.
- **One row per stock**, the ones with the most important signals first: price, today's move, the stock's lean (Bullish, Mixed, Bearish), its strongest signal, and a **strip of its lean over the last 10 sessions** (oldest on the left, each cell coloured green or red with the day's score). One glance across 10 or 20 rows answers "what changed while I was away?". If a refresh failed, the row says the history is **stale** and from which day.
- **Tap a ticker** for its popup.

### A stock's popup

A fixed header (price, today's move, lean) and three tabs, so there is no long scroll:

- **Signals**: the stock's signals, newest on top, each explained as on the feed.
- **Chart**: 30, 90 or 150 sessions with the 50-day and 200-day averages and a dot on each Medium or High signal in the whole saved history (fainter when it is past its window). Add **Volume**, the **RSI** (with its 30 and 70 lines) or the **Bollinger bands** with the buttons below it. RSI, long-term trend and year range sit under it.
- **History**: every signal the stock fired in the saved year, newest first, not only the last few sessions the feed shows. It is rebuilt from the prices each time; the **Log** is the record of what the app noticed and can be exported, and the tab links to it.

### Log

- **A record of changes.** Whenever a stock's history refreshes, the app records what changed: a signal appeared, a signal expired, or the stock's overall lean changed (Bullish, Mixed, Bearish). After a gap, every session you missed is replayed and logged under **its own date and that day's price** (up to 60 sessions), so the log is as accurate as if you had opened the app every day.
- **Filter it** by stock, event, importance, signal and dates, and order it newest or oldest first. A line at the top sums up what you see ("14 new, 9 expired, 3 lean changes · 62% of new signals bullish"). It shows 100 rows at a time, with a button for more.
- **Export** what the screen shows (the stock and the filters) as **CSV** (columns: logged_at, session_date, symbol, event, signal, signal_kind, direction, importance, signal_date, price, bias_from, bias_to, detail) or **JSON**, for analysis outside the app. A full JSON export also lists your tickers. Times are UTC.
- **Import** a JSON file exported from the app: it adds the entries the log does not have yet (never twice) and the tickers in the file that you do not have. Useful for a new phone.
- The log is saved with your data (backup, restore and sync), keeps up to 5,000 entries (the screen says when it is full), and stays when you remove a stock. **Clear** removes what the screen shows; clearing a whole stock also forgets what was standing, so the log starts clean.

### Learn

- **Signal guide.** Written for people who have never read a chart. Each of the 18 signals opens to its indicator in plain words, a worked example with simple numbers, how people use it, what to check before you act, and the usual mistakes, plus its track record on your stocks.
- **Dictionary.** 31 chart words in six categories, in the spirit of the Trading Herbarium's A-Z dictionary: search, filter by letter or category, save terms, and open a card with a small picture, the meaning in plain English, an everyday analogy, the trap beginners fall into, and links to the signals that use it. A dotted word in an explanation or in the guide links to its card (once per text), and a card opens over whatever you were reading.

### Settings: signal rules

- **Confirm 20- and 50-day average crosses with a second close.** A price that pokes through a moving average and falls back is a false alarm. With this on, the signal waits for a second close across the line: fewer, better signals, one session later. Off by default; saved and synced with your data.
- **Fold low-importance signals into one row per stock.** Keeps the feed short. Only changes how this device draws the feed.

### Refreshing

- History is cached for 24 hours per ticker. Signals, the Portfolio strips, the track record and the log's replay are worked out from the saved history, so looking at them costs no API calls; the Refresh buttons bypass the cache.

## The signals

| Importance | Signal |
|---|---|
| High | Golden cross / death cross (50-day vs 200-day average), 52-week high / low, MACD turn that agrees with the 50-day trend |
| Medium | RSI leaving oversold / overbought, price crossing the 50-day or 200-day average, Bollinger band breakout, volume surge (2× usual) on a move of 3% or more |
| Low | MACD turn against the trend, price crossing the 20-day average |

18 kinds in all. When the saved history is shorter than a year, a "52-week" signal says how many sessions it really looked back. Signals describe what the chart did. They do not predict what comes next. This is not financial advice.

## Data

One call per ticker fetches a year of daily candles, from the first source that answers:

1. **[Finnhub](https://finnhub.io)**, if you gave a key in Settings. Price history is a paid Finnhub feature, so a free key is skipped.
2. **[Twelve Data](https://twelvedata.com)**, with a free key from Settings (800 calls a day; a ticker costs one call per day). **This is what makes the app work in a browser**: it allows web pages to call it.
3. **Yahoo Finance**, with no key. Yahoo does not allow web pages to call it (CORS), and the free public proxies that used to work have gone, so this only works where that block does not apply, for example inside Crate.

The keys and the saved history stay on your device (never synced or backed up). The portfolio, the log, the track record and the rules are saved with your data, with backup, restore and optional sync in Settings. The free Twelve Data plan allows 8 calls a minute, so every call to it, from a refresh or from adding a ticker, waits its turn and a big portfolio simply takes a little longer.

Prices need a network connection; the portfolio, the log and the saved history work offline.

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
| `js/signals.js` | `SIGNAL_INFO` (the explanation of every signal), the full-history scan, confluence, ranking, the lean, the portfolio feed |
| `js/guide.js` | the long texts of the Signal guide: the indicators, and per signal an example, uses, checks and mistakes (data only) |
| `js/dictionary.js` | the dictionary: 31 terms with meaning, analogy, trap and a picture, and the word-to-card links (data and two small functions) |
| `js/scorecard.js` | the track record: what the price did after each signal (pure) |
| `js/log.js` | the signal log: the session-by-session replay, filters, CSV and JSON export, import (pure) |
| `js/icons.js` | the small icons |
| `js/quotes.js` | the parts that touch the network: Finnhub, Twelve Data, Yahoo Finance, the 24-hour cache |
| `js/components.js` | the rendered section strip, the Signals feed, Portfolio rows, stock popup (chart, tabs), log, guide and dictionary |
| `js/actions.js` | what the buttons do: add, remove, details, refresh, the log and its export, the API keys |
| `app.js` | `Clementine.createApp`: state and saving |
| `body.html`, `app.css` | the page, the popups and the styles |

To learn how to build an app like this, see the [Herbarium](../../herbarium/README.md).

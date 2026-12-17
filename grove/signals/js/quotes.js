/* Quotes: getting price history from the network. These are the parts of the app that touch the outside world, so
   they are kept apart from the pure helpers.
   Sources, in order: Finnhub (if you gave a key; history is a paid feature there), Twelve Data (free key, works from
   any web page), then Yahoo Finance (no key, but it only answers pages that are not blocked by CORS, for example
   inside Crate). One call per ticker gets a year of daily candles, and the answer is kept for 24 hours: signals are
   worked out from that saved history, so looking at them costs no calls at all. */

async function fetchJsonWithin(url, ms) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFinnhubCandles(symbol, apiKey) {
  const to = Math.floor(Date.now() / 1000), from = to - 400 * 24 * 3600;
  const json = await fetchJsonWithin(`https://finnhub.io/api/v1/stock/candle?symbol=${encodeURIComponent(symbol)}&resolution=D&from=${from}&to=${to}&token=${encodeURIComponent(apiKey)}`, 10000);
  const candles = parseFinnhubCandles(json);                    // a free key answers HTTP 403, which throws above
  if (!candles || candles.c.length < MIN_CANDLES) throw new Error(`No Finnhub history for ${symbol}`);
  return candles;
}

/* The free Twelve Data plan allows 8 calls a minute. Every call waits here until it would stay under that, whoever makes it
   (a refresh of many tickers, or a ticker being added in the middle of one). */
const TWELVE_PER_MINUTE = 8;
let twelveCalls = [];
async function waitForTwelveSlot() {
  for (;;) {
    const now = Date.now();
    twelveCalls = twelveCalls.filter((t) => now - t < 60000);
    if (twelveCalls.length < TWELVE_PER_MINUTE) { twelveCalls.push(now); return; }
    await new Promise((resolve) => setTimeout(resolve, twelveCalls[0] + 60000 - now + 50));
  }
}

async function fetchTwelveDataCandles(symbol, apiKey) {
  await waitForTwelveSlot();
  const json = await fetchJsonWithin(`https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(symbol)}&interval=1day&outputsize=260&order=ASC&apikey=${encodeURIComponent(apiKey)}`, 10000);
  if (json && json.status === "error") throw new Error(`Twelve Data: ${json.message || json.code}`);
  const candles = parseTwelveData(json);
  if (!candles || candles.c.length < MIN_CANDLES) throw new Error(`No Twelve Data history for ${symbol}`);
  return candles;
}

async function fetchYahooCandles(symbol) {
  const path = `/v8/finance/chart/${encodeURIComponent(symbol)}?range=1y&interval=1d`;
  let lastErr = null;
  for (const host of ["query1", "query2"]) {
    try {
      const candles = parseYahooChart(await fetchJsonWithin(`https://${host}.finance.yahoo.com${path}`, 8000));
      if (candles && candles.c.length >= MIN_CANDLES) return candles;
      lastErr = new Error(`No Yahoo history for ${symbol}`);
    } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

/* One ticker. `keys` is { finnhub, twelve } (either may be empty). Returns a series, or throws an Error whose
   message lists what each source said. */
async function loadSeries(symbol, keys) {
  keys = keys || {};
  const sources = [];
  if (keys.finnhub) sources.push(["Finnhub", () => fetchFinnhubCandles(symbol, keys.finnhub)]);
  if (keys.twelve) sources.push(["Twelve Data", () => fetchTwelveDataCandles(symbol, keys.twelve)]);
  sources.push(["Yahoo Finance", () => fetchYahooCandles(symbol)]);
  const said = [];
  for (const [name, get] of sources) {
    try {
      return { candles: await get(), fetchedAt: Date.now(), source: name };
    } catch (err) {
      said.push(`${name}: ${err.message}`);
    }
  }
  throw new Error(said.join("; "));
}

const keysOf = (device) => ({ finnhub: device.apiKey, twelve: device.twelveKey });

/* Fills state.series for the portfolio. Fresh symbols (under 24 hours old) are left alone, so this is free to
   call often; `force` refetches everything. A failed fetch keeps the older good history. Tickers are fetched one
   after the other, because the free Twelve Data plan allows only 8 calls a minute. */
async function fetchSeries(app, force) {
  const state = app.state;
  if (!state.portfolio.length || state.device.loading) return;
  state.device.loading = true;
  const now = Date.now();
  let fetched = 0, failed = 0;
  try {
    for (const { symbol } of [...state.portfolio]) {
      const cached = state.series[symbol];
      if (!force && isFresh(cached, now)) continue;
      try {
        state.series[symbol] = await loadSeries(symbol, keysOf(state.device));
        logSignals(state, symbol);
        fetched++;
      } catch (err) {
        console.error(`All sources failed for ${symbol}:`, err);
        if (!isValidSeries(cached)) state.series[symbol] = { error: true, fetchedAt: now };   // keep a stale good history
        failed++;
      }
    }
  } finally {
    state.device.loading = false;
  }
  if (force) {
    if (failed && !fetched) app.toast(noSourceHint(state.device, "Failed to fetch history."), { tone: "danger" });
    else if (failed) app.toast(`Updated ${fetched}, failed ${failed}`);
    else app.toast("History refreshed");
  }
}

/* The message for a failed fetch: without a Twelve Data key the likely cause is that a browser cannot reach Yahoo. */
const noSourceHint = (device, lead) => (device.twelveKey || device.apiKey ? `${lead} Check the symbol and the API keys in Settings.` : `${lead} Add a free Twelve Data API key in Settings (twelvedata.com).`);

/* Saves text as a file: a normal download in a browser, the native "save file" dialog inside Crate.
   Returns "hub" or "download". */
function saveTextFile(name, mime, text) {
  if (Clementine.hub.has("saveFile")) {
    Clementine.hub.call("saveFile", name, mime, Clementine.base64.encode(text));
    return "hub";
  }
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.style.display = "none";
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);              // some WebViews read the blob lazily
  return "download";
}

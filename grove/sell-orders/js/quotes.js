/* Quotes: getting prices from the network (Finnhub, then Yahoo Finance) and saving a file. These are the parts of
   the app that touch the outside world, so they are kept apart from the pure helpers. */

async function fetchFromFinnhub(symbol, apiKey) {
  if (!apiKey) throw new Error("Finnhub API key not configured");
  const q = encodeURIComponent(symbol), t = encodeURIComponent(apiKey);
  const [quoteRes, metricRes] = await Promise.all([
    fetch(`https://finnhub.io/api/v1/quote?symbol=${q}&token=${t}`),
    fetch(`https://finnhub.io/api/v1/stock/metric?symbol=${q}&metric=all&token=${t}`)
  ]);
  if (!quoteRes.ok) throw new Error(`Finnhub quote HTTP ${quoteRes.status}`);
  const quote = await quoteRes.json();
  if (!quote || typeof quote.c !== "number" || quote.c <= 0) throw new Error(`No valid Finnhub quote for ${symbol}`);
  let low52 = null, high52 = null;
  if (metricRes.ok) {
    const m = await metricRes.json();
    low52 = m?.metric?.["52WeekLow"] ?? null;
    high52 = m?.metric?.["52WeekHigh"] ?? null;
  }
  return {
    currentPrice: quote.c,
    dp: typeof quote.dp === "number" ? quote.dp : 0,
    low52: typeof low52 === "number" ? low52 : null,
    high52: typeof high52 === "number" ? high52 : null,
    timestamp: Date.now()
  };
}

async function fetchFromYahoo(symbol) {
  const yahooUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1y&interval=1d`;
  const res = await fetch(`https://api.allorigins.win/get?url=${encodeURIComponent(yahooUrl)}`);
  if (!res.ok) throw new Error(`Proxy HTTP ${res.status}`);
  const wrapper = await res.json();
  const result = JSON.parse(wrapper.contents)?.chart?.result?.[0];
  if (!result || !result.meta) throw new Error(`Invalid Yahoo chart payload for ${symbol}`);

  const meta = result.meta, series = result.indicators?.quote?.[0] || {};
  const nums = (a) => (a || []).filter((v) => typeof v === "number");
  const closes = nums(series.close), highs = nums(series.high), lows = nums(series.low);
  const currentPrice = typeof meta.regularMarketPrice === "number" ? meta.regularMarketPrice : closes[closes.length - 1];
  if (typeof currentPrice !== "number" || currentPrice <= 0) throw new Error(`Missing price in Yahoo chart for ${symbol}`);

  let dp = 0;
  if (typeof meta.previousClose === "number" && meta.previousClose > 0) {
    dp = ((currentPrice - meta.previousClose) / meta.previousClose) * 100;
  } else if (closes.length >= 2) {
    const last = closes[closes.length - 1], prev = closes[closes.length - 2];
    const ref = Math.abs(currentPrice - last) < 0.0001 ? prev : last;
    if (ref > 0) dp = ((currentPrice - ref) / ref) * 100;
  }
  return {
    currentPrice,
    dp,
    high52: typeof meta.fiftyTwoWeekHigh === "number" ? meta.fiftyTwoWeekHigh : (highs.length ? Math.max(...highs) : null),
    low52: typeof meta.fiftyTwoWeekLow === "number" ? meta.fiftyTwoWeekLow : (lows.length ? Math.min(...lows) : null),
    timestamp: Date.now()
  };
}

/* Fills state.quotes. Stale or failed symbols are refetched; `force` refetches everything. */
async function fetchQuotes(app, force) {
  const state = app.state;
  if (!state.orders.length || state.device.loading) return;
  state.device.loading = true;
  const now = Date.now();
  let fetched = 0, failed = 0;
  try {
    await Promise.allSettled([...new Set(state.orders.map((o) => o.symbol))].map(async (symbol) => {
      const cached = state.quotes[symbol];
      const fresh = isValidQuote(cached) && now - cached.timestamp < CACHE_TTL_MS;
      if (!force && fresh) return;
      try {
        state.quotes[symbol] = await fetchFromFinnhub(symbol, state.device.apiKey);
        fetched++;
      } catch (finnhubErr) {
        console.warn(`Finnhub failed for ${symbol} (${finnhubErr.message}), trying Yahoo fallback...`);
        try {
          state.quotes[symbol] = await fetchFromYahoo(symbol);
          fetched++;
        } catch (yahooErr) {
          console.error(`All quote sources failed for ${symbol}:`, yahooErr);
          if (!isValidQuote(cached)) state.quotes[symbol] = { error: true, timestamp: now };   // keep a stale good quote
          failed++;
        }
      }
    }));
  } finally {
    state.device.loading = false;
  }
  if (force) {
    if (failed && !fetched) app.toast("Failed to fetch quotes. Check symbol or API key.", { tone: "danger" });
    else if (failed) app.toast(`Updated ${fetched}, failed ${failed}`);
    else app.toast("Quotes refreshed");
  }
}

function saveJson(name, text) {
  if (Clementine.hub.has("saveFile")) {
    Clementine.hub.call("saveFile", name, "application/json", Clementine.base64.encode(text));
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.style.display = "none";
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

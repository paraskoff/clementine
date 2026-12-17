/* Signals: turning indicators into events worth a look, each one explained in plain words. Pure functions.
   SIGNAL_INFO is the catalogue: for every kind, a title, its direction (bull, bear), its usual severity (3 = most
   important) and four plain-language fields:
     about   what the signal is, in general
     meaning why it matters
     action  how it is usually read (a way to think about it, never advice)
     caveat  when it misleads
   detectSignals then adds the instance: what happened this time, with the real numbers, the date and the values. */

/* How long a signal stays in the lists, in trading sessions after it fired. Slow, big signals (a golden cross, a new
   52-week high) stay relevant for weeks; fast, small ones (a MACD turn, a price crossing the 20-day average) go stale in days.
   A signal you have not looked at yet stays up to UNSEEN_WINDOW sessions, so a week away hides nothing. */
const WINDOW_BY_SEVERITY = { 3: 10, 2: 5, 1: 3 };
const UNSEEN_WINDOW = 20;
const MIN_BARS = { sma200: 200, high52: 120 };

const SIGNAL_INFO = {
  golden_cross: {
    title: "Golden cross", direction: "bull", severity: 3,
    about: "The 50-day average price rises above the 200-day average price.",
    meaning: "Recent prices have climbed faster than the long-term trend. It is the classic sign that a lasting uptrend may be starting.",
    action: "Often watched as a buy-side signal. Many people wait for the price to stay above the 50-day line and for volume to confirm.",
    caveat: "Both averages look back months, so the move is usually well under way when it fires. In a sideways market the lines cross back and forth (whipsaws)."
  },
  death_cross: {
    title: "Death cross", direction: "bear", severity: 3,
    about: "The 50-day average price falls below the 200-day average price.",
    meaning: "Recent prices have sunk under the long-term trend. It is the classic sign that a lasting downtrend may be starting.",
    action: "Often watched as a warning to protect gains or review a position. Check whether the price is also under both averages.",
    caveat: "It lags: much of the fall has already happened, and prices sometimes recover soon after. It is less reliable in sideways markets."
  },
  high_52w: {
    title: "52-week high", direction: "bull", severity: 3,
    about: "The price closed above its highest close of the past year.",
    meaning: "Nobody who bought in the last year is underwater, so there is little selling pressure from people waiting to break even. Strong stocks tend to keep making highs.",
    action: "Often read as a breakout: momentum traders look for it, especially on heavy volume. A stop loss just under the old high limits the risk.",
    caveat: "Breakouts can fail and fall straight back (a false breakout). A stock far above its averages can also be stretched and due for a rest."
  },
  low_52w: {
    title: "52-week low", direction: "bear", severity: 3,
    about: "The price closed below its lowest close of the past year.",
    meaning: "Everyone who bought in the last year is at a loss, which can bring more selling. It means the trend is firmly down.",
    action: "Often read as a breakdown and a reason to check why the stock is falling. Bargain hunters wait for the fall to stop before stepping in.",
    caveat: "Cheap can get cheaper. Equally, sharp lows sometimes mark the bottom when the bad news is already priced in."
  },
  macd_bull: {
    title: "MACD turns up", direction: "bull", severity: 1,
    about: "The MACD line (12-day average minus 26-day average) crosses above its 9-day signal line.",
    meaning: "Short-term momentum has turned positive: the price is rising faster than its recent trend.",
    action: "Read as early momentum. It counts for more (high importance) when the price is also above its 50-day average, which means it agrees with the trend.",
    caveat: "MACD crosses often. Against the main trend, or in a sideways market, many of them are false alarms."
  },
  macd_bear: {
    title: "MACD turns down", direction: "bear", severity: 1,
    about: "The MACD line (12-day average minus 26-day average) crosses below its 9-day signal line.",
    meaning: "Short-term momentum has turned negative: the price is rising more slowly, or falling faster, than its recent trend.",
    action: "Read as fading momentum. It counts for more (high importance) when the price is also below its 50-day average.",
    caveat: "MACD crosses often. During a strong uptrend, a dip like this is often just a pause."
  },
  rsi_oversold_exit: {
    title: "RSI leaves oversold", direction: "bull", severity: 2,
    about: "The RSI (a 0 to 100 gauge of recent gains against recent losses) climbs back above 30.",
    meaning: "The stock had been sold hard, below 30 is called oversold, and the selling is now easing. A bounce may be starting.",
    action: "Often watched as a possible low. Many people wait for this move back above 30 instead of buying while the price is still falling.",
    caveat: "In a real downtrend the RSI can stay low for weeks and the bounce can be short. It says nothing about why the stock fell."
  },
  rsi_overbought_exit: {
    title: "RSI leaves overbought", direction: "bear", severity: 2,
    about: "The RSI (a 0 to 100 gauge of recent gains against recent losses) falls back below 70.",
    meaning: "The stock had risen fast, above 70 is called overbought, and the buying is now cooling. A pullback may be starting.",
    action: "Often watched as a hint to take some profit or tighten a stop loss. It is a reason to be careful, not necessarily to sell.",
    caveat: "Strong stocks can stay overbought for a long time and keep rising. Treat it as a warning, not a verdict."
  },
  sma50_up: {
    title: "Price above 50-day average", direction: "bull", severity: 2,
    about: "The price closes above its 50-day average after being below it.",
    meaning: "The medium-term trend (about 10 weeks) has turned from down to up.",
    action: "Often used as a simple trend filter: above the line is the healthy side. A close back under it is a common exit point.",
    caveat: "Prices dip across the line and back all the time. One close is weak evidence; look for it to hold for a few days."
  },
  sma50_down: {
    title: "Price below 50-day average", direction: "bear", severity: 2,
    about: "The price closes below its 50-day average after being above it.",
    meaning: "The medium-term trend (about 10 weeks) has turned from up to down.",
    action: "Often used as a simple trend filter and a common exit point for trend followers. Check how far below it the price closes.",
    caveat: "In an uptrend the 50-day line is often where the price bounces. One close below is weak evidence."
  },
  sma200_up: {
    title: "Price above 200-day average", direction: "bull", severity: 2,
    about: "The price closes above its 200-day average after being below it.",
    meaning: "The long-term trend (about 10 months) is turning up. Many funds treat this line as the border between a bull and a bear market for a stock.",
    action: "Often read as a sign that long-term sentiment is improving. It matters most when the 200-day line itself stops falling.",
    caveat: "The line moves slowly. A price that hovers around it will cross it many times without meaning much."
  },
  sma200_down: {
    title: "Price below 200-day average", direction: "bear", severity: 2,
    about: "The price closes below its 200-day average after being above it.",
    meaning: "The long-term trend (about 10 months) is turning down. Many funds treat this line as the border between a bull and a bear market for a stock.",
    action: "Often read as a warning that the long-term picture has weakened. Long-term holders usually look at the reasons, not only the chart.",
    caveat: "Long uptrends often test this line and bounce. A price that hovers around it will cross it many times."
  },
  sma20_up: {
    title: "Price above 20-day average", direction: "bull", severity: 1,
    about: "The price closes above its 20-day average after being below it.",
    meaning: "Short-term (about 4 weeks) momentum has turned up.",
    action: "A light, early hint. It matters more if the longer averages (50 and 200 days) already point up.",
    caveat: "Very noisy: this fires often and many of the moves are over within days."
  },
  sma20_down: {
    title: "Price below 20-day average", direction: "bear", severity: 1,
    about: "The price closes below its 20-day average after being above it.",
    meaning: "Short-term (about 4 weeks) momentum has turned down.",
    action: "A light, early hint. It matters more if the longer averages (50 and 200 days) already point down.",
    caveat: "Very noisy: this fires often and many of the moves are over within days."
  },
  bb_break_up: {
    title: "Above upper Bollinger band", direction: "bull", severity: 2,
    about: "The price closes above the upper Bollinger band (the 20-day average plus 2 standard deviations).",
    meaning: "The price is unusually high compared with its recent range. Only about 2 closes in 100 land this far out in a calm market, so it is either a strong breakout or an overreaction.",
    action: "In a rising trend with heavy volume it shows strength. After a long rise it can mean the move is stretched and a pullback to the average is likely.",
    caveat: "The band alone does not say which of the two it is. Check the trend, the volume and the RSI."
  },
  bb_break_down: {
    title: "Below lower Bollinger band", direction: "bear", severity: 2,
    about: "The price closes below the lower Bollinger band (the 20-day average minus 2 standard deviations).",
    meaning: "The price is unusually low compared with its recent range. It is either a strong breakdown or an overreaction.",
    action: "In a falling trend with heavy volume it shows weakness. After a long fall it can mean the selling is stretched and a bounce is likely.",
    caveat: "The band alone does not say which of the two it is. Check the trend, the volume and the RSI."
  },
  volume_surge_up: {
    title: "Volume surge on a rise", direction: "bull", severity: 2,
    about: "The price rises 3% or more on at least twice its usual volume.",
    meaning: "Many more people than usual are buying. Big moves on big volume are more likely to last than big moves on thin volume.",
    action: "Often a sign that investors with deep pockets are interested, or that news has arrived. Look up why before acting.",
    caveat: "Volume spikes also come from index changes, options expiry or one-off news that fades quickly."
  },
  volume_surge_down: {
    title: "Volume surge on a fall", direction: "bear", severity: 2,
    about: "The price falls 3% or more on at least twice its usual volume.",
    meaning: "Many more people than usual are selling. Big falls on big volume are more likely to continue than big falls on thin volume.",
    action: "Often a sign that investors are leaving, or that bad news has arrived. Look up why before acting.",
    caveat: "Panic days can mark short-term lows, and volume spikes also come from index changes and options expiry."
  }
};

const KIND_ORDER = Object.keys(SIGNAL_INFO);

/* All the indicators the detectors and the chart use, computed once per series. */
function analyze(candles) {
  const c = candles.c;
  return { c, h: candles.h, v: candles.v, t: candles.t, s20: sma(c, 20), s50: sma(c, 50), s200: sma(c, 200), rsi: rsi(c, 14), macd: macd(c), bb: bollinger(c, 20, 2) };
}

/* Every detector looks at bar i (against the bar before it) and returns { kind, what, severity? } or null. */
const DETECTORS = [
  (a, i) => {                                                     // golden and death cross
    const x = crossing(a.s50, a.s200, i);
    if (!x) return null;
    return { kind: x > 0 ? "golden_cross" : "death_cross", what: `The 50-day average (${money(a.s50[i])}) crossed ${x > 0 ? "above" : "below"} the 200-day average (${money(a.s200[i])}).` };
  },
  (a, i) => {                                                     // 52-week breakout
    if (i < MIN_BARS.high52) return null;
    const from = Math.max(0, i - 252);
    const prior = a.c.slice(from, i);
    const hi = Math.max(...prior), lo = Math.min(...prior), vr = volumeRatio(a.v, i);
    const vol = vr && vr >= 1.5 ? ` Volume was ${vr.toFixed(1)}× the usual, which backs the move.` : "";
    if (a.c[i] > hi) return { kind: "high_52w", what: `Closed at ${money(a.c[i])}, above the previous 52-week high of ${money(hi)}.${vol}` };
    if (a.c[i] < lo) return { kind: "low_52w", what: `Closed at ${money(a.c[i])}, below the previous 52-week low of ${money(lo)}.${vol}` };
    return null;
  },
  (a, i) => {                                                     // MACD cross; more important when it agrees with the trend
    const x = crossing(a.macd.line, a.macd.signal, i);
    if (!x || a.s50[i] == null) return null;
    const agrees = x > 0 ? a.c[i] > a.s50[i] : a.c[i] < a.s50[i];
    return {
      kind: x > 0 ? "macd_bull" : "macd_bear", severity: agrees ? 3 : 1,
      what: `The MACD line crossed ${x > 0 ? "above" : "below"} its signal line, with the price ${agrees ? "" : "not "}${x > 0 ? "above" : "below"} its 50-day average (${money(a.s50[i])}) so it ${agrees ? "agrees" : "does not agree"} with the trend.`
    };
  },
  (a, i) => {                                                     // RSI leaves an extreme
    const r = a.rsi;
    if (i < 1 || r[i] == null || r[i - 1] == null) return null;
    if (r[i - 1] < 30 && r[i] >= 30) return { kind: "rsi_oversold_exit", what: `The RSI rose from ${r[i - 1].toFixed(0)} to ${r[i].toFixed(0)}, back above 30.` };
    if (r[i - 1] > 70 && r[i] <= 70) return { kind: "rsi_overbought_exit", what: `The RSI fell from ${r[i - 1].toFixed(0)} to ${r[i].toFixed(0)}, back below 70.` };
    return null;
  },
  ...[["sma200", 2], ["sma50", 2], ["sma20", 1]].map(([key]) => (a, i) => {      // price crosses a moving average
    const days = key.slice(3), x = crossing(a.c, a[`s${days}`], i);
    if (!x) return null;
    return { kind: `${key}_${x > 0 ? "up" : "down"}`, what: `Closed at ${money(a.c[i])}, ${x > 0 ? "above" : "below"} the ${days}-day average (${money(a[`s${days}`][i])}).` };
  }),
  (a, i) => {                                                     // Bollinger band breakout
    if (a.bb.upper[i] == null || i < 1) return null;
    if (a.c[i] > a.bb.upper[i] && a.c[i - 1] <= a.bb.upper[i - 1]) return { kind: "bb_break_up", what: `Closed at ${money(a.c[i])}, above the upper band (${money(a.bb.upper[i])}).` };
    if (a.c[i] < a.bb.lower[i] && a.c[i - 1] >= a.bb.lower[i - 1]) return { kind: "bb_break_down", what: `Closed at ${money(a.c[i])}, below the lower band (${money(a.bb.lower[i])}).` };
    return null;
  },
  (a, i) => {                                                     // volume surge with a big move
    const vr = volumeRatio(a.v, i);
    if (i < 1 || vr == null || vr < 2) return null;
    const move = ((a.c[i] - a.c[i - 1]) / a.c[i - 1]) * 100;
    if (Math.abs(move) < 3) return null;
    return { kind: move > 0 ? "volume_surge_up" : "volume_surge_down", what: `The price moved ${pct(move)} on ${vr.toFixed(1)}× the usual volume.` };
  }
];

/* The signals of a series that are still news: the newest of each kind within the last RECENT_BARS sessions.
   Each is { id, kind, direction, severity, date, title, what, about, meaning, action, caveat }. Most important first. */
function detectSignals(candles) {
  if (!candles || !candles.c || candles.c.length < MIN_CANDLES) return [];
  const a = analyze(candles), n = a.c.length, found = new Map();
  for (let i = n - 1; i >= Math.max(1, n - 1 - UNSEEN_WINDOW); i--) {
    for (const detect of DETECTORS) {
      const hit = detect(a, i);
      if (!hit || found.has(hit.kind)) continue;
      const info = SIGNAL_INFO[hit.kind], date = isoDate(a.t[i]);
      found.set(hit.kind, {
        id: `${hit.kind}@${date}`, kind: hit.kind, direction: info.direction, severity: hit.severity || info.severity,
        date, index: i, age: n - 1 - i, title: info.title, what: hit.what, about: info.about, meaning: info.meaning, action: info.action, caveat: info.caveat
      });
    }
  }
  return rankSignals([...found.values()]);
}

/* Orders for a list of signals. Dates are ISO strings, so comparing them as text compares them as dates. Age is counted in
   sessions of each ticker's own history, so it cannot order signals of different tickers: the date does. */
const newerFirst = (x, y) => (x.date === y.date ? 0 : x.date < y.date ? 1 : -1);
const bySymbol = (x, y) => String(x.symbol || "").localeCompare(String(y.symbol || ""));
const byKind = (x, y) => KIND_ORDER.indexOf(x.kind) - KIND_ORDER.indexOf(y.kind);

/* Most important first: higher severity, then the newer date, then ticker, then the catalogue order. */
const rankSignals = (list) => [...list].sort((x, y) => y.severity - x.severity || newerFirst(x, y) || bySymbol(x, y) || byKind(x, y));

/* Newest on top: the newer date, then more important, then ticker, then the catalogue order. */
const sortNewest = (list) => [...list].sort((x, y) => newerFirst(x, y) || y.severity - x.severity || bySymbol(x, y) || byKind(x, y));

/* The feed in the order you picked: "importance" (the default) or "newest". */
const sortFeed = (list, mode) => (mode === "newest" ? sortNewest(list) : rankSignals(list));

/* The overall lean of a list of signals: bull signals add their severity, bear signals subtract it. */
function summarize(signals) {
  const score = signals.reduce((s, x) => s + (x.direction === "bull" ? x.severity : -x.severity), 0);
  if (score >= 2) return { bias: "bull", label: "Bullish", score };
  if (score <= -2) return { bias: "bear", label: "Bearish", score };
  return { bias: "neutral", label: signals.length ? "Mixed" : "Quiet", score };
}

/* "today" (the last session of the history), "1 session ago", "5 sessions ago". */
const ageLabel = (age) => (age <= 0 ? "latest session" : age === 1 ? "1 session ago" : `${age} sessions ago`);

/* Is this signal still worth listing? Within its window, or not seen yet and within UNSEEN_WINDOW.
   `seenIds` is the list of signal ids you have already looked at for this ticker. */
const isActive = (sig, seenIds) => sig.age <= WINDOW_BY_SEVERITY[sig.severity] || (!(seenIds || []).includes(sig.id) && sig.age <= UNSEEN_WINDOW);
const activeSignals = (list, seenIds) => list.filter((s) => isActive(s, seenIds));

/* Signals of the whole portfolio that are still worth listing, flat and ranked, each with its symbol.
   `seen` is { SYMBOL: [ids] }: a signal not in it is new. */
function portfolioFeed(portfolio, series, seen) {
  const feed = [];
  for (const o of portfolio) {
    const s = series[o.symbol];
    if (!isValidSeries(s)) continue;
    const ids = (seen && seen[o.symbol]) || [];
    for (const sig of activeSignals(detectSignals(s.candles), ids)) feed.push({ ...sig, symbol: o.symbol, stockId: o.id, isNew: !ids.includes(sig.id) });
  }
  return rankSignals(feed);
}

/* Narrow a feed: "all", "bull" or "bear". Anything else (such as a filter saved by an older version) means all. */
const filterFeed = (feed, filter) => feed.filter((s) => filter === "bull" || filter === "bear" ? s.direction === filter : true);

/* The stock picker above the feed only shows with FEED_STOCK_MIN tickers or more: with fewer there is nothing to pick.
   The stock you picked counts only while the picker is there and the ticker is still in the portfolio. */
const FEED_STOCK_MIN = 4;
const activeStock = (device, portfolio) => (portfolio.length >= FEED_STOCK_MIN && portfolio.some((o) => o.symbol === device.feedStock) ? device.feedStock : "");

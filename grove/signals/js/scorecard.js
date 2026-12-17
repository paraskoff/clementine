/* Scorecard: what the price actually did after each signal fired, measured on the history saved on the device.
   It answers "should I care about this signal on MY stocks?" with evidence, and it is honest about small samples:
   the numbers shown always come with how many cases they rest on. Pure functions; no network, no notebook.

   A score is { kinds: { kind: { n, wins, pending, rets } } }
     n        past cases with an outcome (the price HORIZON sessions later is known)
     wins     of those, the price moved the way the signal pointed (higher after a bullish one, lower after a bearish one)
     pending  cases too recent to have an outcome yet
     rets     the price change in percent after HORIZON sessions, one per case (for the median) */

const SCORE_HORIZON = 10;
const SCORE_FEW = 5;                                              // under this many cases, say so
const SCORE_KEEP = 40;                                            // per kind and ticker, the newest cases kept when saving

const median = (list) => {
  if (!list.length) return null;
  const s = [...list].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/* The score of one series: every signal in its saved history, with the price HORIZON sessions after it. */
function scoreHistory(candles, opts) {
  const hist = scanHistory(candles, opts), c = candles && candles.c ? candles.c : [], last = c.length - 1, kinds = {};
  for (const h of hist) {
    const k = kinds[h.kind] || (kinds[h.kind] = { n: 0, wins: 0, pending: 0, rets: [] });
    const j = h.index + SCORE_HORIZON;
    if (j > last) { k.pending++; continue; }
    const ret = ((c[j] - c[h.index]) / c[h.index]) * 100;
    k.n++;
    if (h.direction === "bull" ? ret > 0 : ret < 0) k.wins++;
    k.rets.push(Math.round(ret * 100) / 100);
  }
  return { kinds };
}

/* Several scores added up (one per ticker) into one. Missing or empty ones are skipped. */
function mergeScores(list) {
  const kinds = {};
  for (const s of list) {
    if (!s || !s.kinds) continue;
    for (const kind of Object.keys(s.kinds)) {
      const from = s.kinds[kind], to = kinds[kind] || (kinds[kind] = { n: 0, wins: 0, pending: 0, rets: [] });
      to.n += from.n; to.wins += from.wins; to.pending += from.pending || 0; to.rets.push(...from.rets);
    }
  }
  return { kinds };
}

/* The part of a score worth saving with the log (so it survives the saved history being cleared): newest cases only. */
const trimScore = (score) => {
  const kinds = {};
  for (const kind of Object.keys(score.kinds)) {
    const k = score.kinds[kind];
    kinds[kind] = { n: k.n, wins: k.wins, pending: k.pending, rets: k.rets.slice(-SCORE_KEEP) };
  }
  return { kinds };
};

/* The score of the whole portfolio: live from each ticker's saved history, or, where that history is gone, the copy saved
   with the log (`saved` is { SYMBOL: { asOf, kinds } }). */
function portfolioScore(portfolio, series, saved, opts) {
  return mergeScores(portfolio.map((o) => {
    const s = series[o.symbol];
    return isValidSeries(s) ? scoreHistory(s.candles, opts) : saved && saved[o.symbol];
  }));
}

/* One line in plain words. `entry` is a { n, wins, pending, rets } from a score; `direction` is the signal's. */
function scoreText(entry, direction, scope) {
  const way = direction === "bull" ? "higher" : "lower";
  if (!entry || !entry.n) return `${scope}: no past cases with an outcome yet${entry && entry.pending ? ` (${entry.pending} too recent to judge)` : ""}.`;
  const med = median(entry.rets), medText = `${med >= 0 ? "+" : ""}${med.toFixed(1)}%`;
  const few = entry.n < SCORE_FEW ? " Only a few cases, so do not read much into it." : "";
  return `${scope}: ${entry.n} past case${entry.n === 1 ? "" : "s"}. The price was ${way} ${SCORE_HORIZON} sessions later ${entry.wins} of ${entry.n} times (${Math.round((entry.wins / entry.n) * 100)}%), median move ${medText}.${few}`;
}

/* The short version for a card: "Your stocks: 8 of 12 higher after 10 sessions". Empty when there is nothing to say. */
function scoreBrief(entry, direction) {
  if (!entry || !entry.n) return "";
  return `Your stocks: ${entry.wins} of ${entry.n} ${direction === "bull" ? "higher" : "lower"} after ${SCORE_HORIZON} sessions${entry.n < SCORE_FEW ? " (few cases)" : ""}`;
}

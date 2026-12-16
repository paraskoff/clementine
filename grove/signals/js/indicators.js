/* Indicators: the maths of technical analysis. Every function takes arrays of numbers and returns an array of the
   same length, with null where there is not enough history yet. Pure: no notebook, no screen, no network. */

/* Simple moving average: the mean of the last n values. */
function sma(values, n) {
  const out = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= n) sum -= values[i - n];
    if (i >= n - 1) out[i] = sum / n;
  }
  return out;
}

/* Exponential moving average: like the SMA but recent values weigh more. Starts from the SMA of the first n values.
   Leading nulls in the input are skipped (so the signal line of the MACD can be built on the MACD line). */
function ema(values, n) {
  const out = new Array(values.length).fill(null);
  const first = values.findIndex((v) => v != null);
  if (first < 0 || values.length - first < n) return out;
  const k = 2 / (n + 1);
  let prev = 0;
  for (let i = first; i < first + n; i++) prev += values[i];
  prev /= n;
  out[first + n - 1] = prev;
  for (let i = first + n; i < values.length; i++) { prev = values[i] * k + prev * (1 - k); out[i] = prev; }
  return out;
}

/* Relative Strength Index (Wilder, 14 by default): 0..100, how strong the recent gains are against the recent losses. */
function rsi(values, n = 14) {
  const out = new Array(values.length).fill(null);
  if (values.length <= n) return out;
  let gain = 0, loss = 0;
  for (let i = 1; i <= n; i++) { const d = values[i] - values[i - 1]; if (d > 0) gain += d; else loss -= d; }
  gain /= n; loss /= n;
  const at = () => (loss === 0 ? (gain === 0 ? 50 : 100) : 100 - 100 / (1 + gain / loss));
  out[n] = at();
  for (let i = n + 1; i < values.length; i++) {
    const d = values[i] - values[i - 1];
    gain = (gain * (n - 1) + (d > 0 ? d : 0)) / n;
    loss = (loss * (n - 1) + (d < 0 ? -d : 0)) / n;
    out[i] = at();
  }
  return out;
}

/* MACD: the 12-day EMA minus the 26-day EMA (line), its 9-day EMA (signal) and the gap between them (hist). */
function macd(values, fast = 12, slow = 26, sig = 9) {
  const f = ema(values, fast), s = ema(values, slow);
  const line = values.map((_, i) => (f[i] != null && s[i] != null ? f[i] - s[i] : null));
  const signal = ema(line, sig);
  const hist = line.map((v, i) => (v != null && signal[i] != null ? v - signal[i] : null));
  return { line, signal, hist };
}

/* Bollinger bands: the 20-day average with a band 2 standard deviations above and below. */
function bollinger(values, n = 20, k = 2) {
  const mid = sma(values, n);
  const upper = new Array(values.length).fill(null), lower = new Array(values.length).fill(null);
  for (let i = n - 1; i < values.length; i++) {
    let s = 0;
    for (let j = i - n + 1; j <= i; j++) s += (values[j] - mid[i]) ** 2;
    const sd = Math.sqrt(s / n);
    upper[i] = mid[i] + k * sd;
    lower[i] = mid[i] - k * sd;
  }
  return { mid, upper, lower };
}

/* Today's volume against the average of the n days before it (1 = normal, 2 = twice the usual). null when unknown. */
function volumeRatio(volumes, i, n = 20) {
  if (i < n) return null;
  let s = 0;
  for (let j = i - n; j < i; j++) s += volumes[j];
  return s > 0 ? volumes[i] / (s / n) : null;
}

/* Did series a cross above (+1) or below (-1) series b between bar i-1 and bar i? 0 when it did not. */
function crossing(a, b, i) {
  if (i < 1 || a[i] == null || b[i] == null || a[i - 1] == null || b[i - 1] == null) return 0;
  if (a[i - 1] <= b[i - 1] && a[i] > b[i]) return 1;
  if (a[i - 1] >= b[i - 1] && a[i] < b[i]) return -1;
  return 0;
}

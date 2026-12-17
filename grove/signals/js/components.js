/* Components: (data, html) => html`...`. They only look. They never write to the notebook:
   a tap goes to an action, named in data-action. */

const IMPORTANCE = { 3: "High", 2: "Medium", 1: "Low" };

/* A bull / bear arrow with its words for screen readers and the tooltip. */
const dirArrow = (dir, label, html) =>
  html`<span class="trend is-${dir}" role="img" aria-label="${label}" title="${label}">${svg(dir, "trend-icon")}</span>`;

const dirWord = (dir) => (dir === "bull" ? "Bullish" : dir === "bear" ? "Bearish" : "Neutral");

/* A small label for one signal: arrow and title, coloured by direction. */
const signalChip = (sig, html) => html`<span class="sig-chip is-${sig.direction}" title="${IMPORTANCE[sig.severity]} importance">${svg(sig.direction, "trend-icon")}${sig.title}</span>`;

/* The views, like BioMarkers: a tab strip with an underline, then the actions of the view you are in.
   Signals is the first view and the default; Portfolio is where you add and remove tickers. */
const toolbarBar = (tab, counts, selectedCount, loading, html) => html`<div class="sig-toolbar">
  <div class="sig-nav" role="tablist" aria-label="Views">
    <button type="button" class="sig-tab ${tab === "signals" ? "is-active" : ""}" data-action="ui.tab" data-tab="signals" role="tab" aria-selected="${String(tab === "signals")}" aria-label="Signals (${counts.signals})">${svg("pulse", "sig-icon")}<span>Signals</span><span class="sig-count">${counts.signals}</span></button>
    <button type="button" class="sig-tab ${tab === "portfolio" ? "is-active" : ""}" data-action="ui.tab" data-tab="portfolio" role="tab" aria-selected="${String(tab === "portfolio")}" aria-label="Portfolio (${counts.portfolio})">${svg("briefcase", "sig-icon")}<span>Portfolio</span><span class="sig-count">${counts.portfolio}</span></button>
  </div>
  <div class="cl-row" role="toolbar" aria-label="${tab === "signals" ? "Signal" : "Portfolio"} actions">
    ${tab === "signals" ? html`
      <button type="button" class="cl-btn cl-btn-icon toolbar-btn" data-action="signals.refresh" aria-label="Refresh history" title="Refresh (bypass 24h cache)"
        ${loading ? "disabled" : ""} aria-busy="${String(loading)}">${svg("refresh", "sig-icon")}</button>
      <button type="button" class="cl-btn cl-btn-icon toolbar-btn" data-action="log.open" aria-label="Signal log" title="Signal log and export">${svg("log", "sig-icon")}</button>
      <button type="button" class="cl-btn cl-btn-icon toolbar-btn" data-action="guide.open" aria-label="Signal guide" title="What do the signals mean?">${svg("help", "sig-icon")}</button>`
    : html`
      <button type="button" class="cl-btn cl-btn-primary toolbar-btn sig-add" data-action="stock.new" aria-label="Add ticker" title="Add ticker">${svg("plus", "sig-icon")}<span>Add ticker</span></button>
      <button type="button" class="cl-btn cl-btn-icon toolbar-btn" data-action="signals.refresh" aria-label="Refresh history" title="Refresh (bypass 24h cache)"
        ${loading ? "disabled" : ""} aria-busy="${String(loading)}">${svg("refresh", "sig-icon")}</button>
      <span class="stop-spacer"></span>
      <button type="button" class="cl-btn cl-btn-danger cl-btn-icon toolbar-btn" data-action="stocks.delete" data-confirm="Remove ${selectedCount} selected ticker${selectedCount === 1 ? "" : "s"}?" data-danger
        aria-label="Remove selected" title="Remove selected" ${selectedCount ? "" : "disabled"}>${svg("trash", "sig-icon")}</button>`}
  </div>
</div>`;

const FEED_SORTS = [["importance", "Importance"], ["newest", "Newest"]];
const FEED_FILTERS = [["all", "All"], ["bull", "Bullish"], ["bear", "Bearish"]];
const EMPTY_FEED = { all: "No important signals right now. Everything is quiet.", bull: "No bullish signals right now.", bear: "No bearish signals right now." };

/* Signals: every signal that is still active across the whole portfolio, most important first, narrowed by the chips. Tap one for its explanation.
   `feed` is the whole list (portfolioFeed); the filter only changes what is drawn. */
function feedView(feed, view, hasStocks, loading, html) {
  if (!hasStocks) return html`<div class="cl-card cl-empty">Your portfolio is empty. Add tickers in the Portfolio view to see their signals.
    <div class="cl-mt"><button type="button" class="cl-btn cl-btn-primary" data-action="ui.tab" data-tab="portfolio">Go to Portfolio</button></div></div>`;
  const symbols = view.symbols || [], stock = view.stock || "";
  const scoped = stock ? feed.filter((s) => s.symbol === stock) : feed;                  // the picked stock only; chips count within it
  const filter = FEED_FILTERS.some(([key]) => key === view.filter) ? view.filter : "all", sort = view.sort === "newest" ? "newest" : "importance";
  const shown = sortFeed(filterFeed(scoped, filter), sort);
  const head = html`${symbols.length >= FEED_STOCK_MIN ? html`<div class="stockbar"><label for="feed-stock" class="cl-muted">Stock</label>
    <select id="feed-stock" data-action="feed.stock">
      <option value="" ${stock ? "" : "selected"}>All stocks (${feed.length})</option>
      ${symbols.map((sym) => html`<option value="${sym}" ${sym === stock ? "selected" : ""}>${sym} (${feed.filter((s) => s.symbol === sym).length})</option>`)}
    </select></div>` : ""}
  <div class="chips" role="group" aria-label="Filter signals">${FEED_FILTERS.map(([key, label]) => {
    const count = filterFeed(scoped, key).length;
    return html`<button type="button" class="chip" data-action="feed.filter" data-filter="${key}" aria-pressed="${String(key === filter)}">${label}<span class="chip-n">${count}</span></button>`;
  })}</div>
  <div class="sortbar" role="group" aria-label="Sort signals"><span class="cl-muted">Sort by</span>${FEED_SORTS.map(([key, label]) =>
    html`<button type="button" class="chip chip-sm" data-action="feed.sort" data-sort="${key}" aria-pressed="${String(key === sort)}">${label}</button>`)}</div>`;
  if (!shown.length) return html`${head}<div class="cl-card cl-empty">${loading ? "Loading history…" : EMPTY_FEED[filter] + (stock ? ` (${stock})` : "")}</div>`;
  return html`${head}<ul class="feed">${shown.map((s) => html`<li class="feed-card side-${s.direction} ${s.isNew ? "is-new" : "is-reviewed"}">
    <button type="button" class="feed-item" data-action="stock.detail" data-id="${s.stockId}" data-sig="${s.id}" aria-label="${s.symbol}: ${s.title}. Tap to see what it means">
      <span class="feed-top">
        <span class="feed-name">${dirArrow(s.direction, dirWord(s.direction), html)}<strong>${s.symbol}</strong><span class="feed-sig">${s.title}</span>${statusPill(!s.isNew, html)}</span>
        ${importancePill(s.severity, html)}
      </span>
      ${whatLines(s.what, html)}
      <span class="feed-more">What does it mean? ›</span>
    </button>
    <div class="feed-foot"><span class="feed-when">${ageLabel(s.age)} · ${s.date}</span></div></li>`)}</ul>
  <p class="cl-muted feed-note">NEW means you have not seen it yet; a green Seen tick appears once you have opened its explanation. Big signals stay about 2 weeks, medium ones a week and small ones 3 days; one you have not seen stays up to 4 weeks.</p>`;
}

/* The status of a signal, in the same spot on every card: NEW until you open its explanation, then a green Seen tick. */
const statusPill = (seen, html) => seen
  ? html`<span class="seen-pill" title="You have seen this signal">${svg("checked", "rev-icon")}Seen</span>`
  : html`<span class="new-pill" title="Not seen yet. Open its explanation to mark it as seen.">NEW</span>`;

/* "High" / "Medium" / "Low" as a labelled pill, so importance reads at a glance. */
const importancePill = (severity, html) => html`<span class="imp imp-${severity}" title="${IMPORTANCE[severity]} importance">${IMPORTANCE[severity]}</span>`;

/* What happened, one sentence to a line, never cut short. */
const whatLines = (what, html) => html`<span class="what">${what.split(/\.\s+(?=[A-Z])/).map((part) => html`<span class="what-line">${part.endsWith(".") ? part : part + "."}</span>`)}</span>`;

/* One table row. `series` is undefined while loading, { error: true } when it failed. */
function stockRow(stock, series, signals, isSelected, loading, html) {
  let priceCell = html`<span class="cl-muted">${loading ? "Loading…" : "—"}</span>`, signalCell = html`<span class="cl-muted">—</span>`;
  if (series && series.error) {
    priceCell = html`<span class="is-bear">Fetch error</span>`;
    signalCell = html`<span class="cl-muted">N/A</span>`;
  } else if (isValidSeries(series)) {
    const m = lastMove(series.candles), up = m.dp >= 0.05, down = m.dp <= -0.05;
    const bias = summarize(signals);
    priceCell = html`<div class="price-top"><span>${money(m.price)}</span>
      <span class="${up ? "is-bull" : down ? "is-bear" : "cl-muted"}">${pct(m.dp)}</span></div>`;
    signalCell = signals.length
      ? html`<div class="sig-cell"><span class="bias is-${bias.bias}">${bias.label}</span>${signalChip(signals[0], html)}${signals.length > 1 ? html`<small class="cl-muted">+${signals.length - 1} more</small>` : ""}</div>`
      : html`<span class="cl-muted">No signals</span>`;
  }
  return html`<tr>
    <td class="chk"><label><input type="checkbox" data-action="stock.select" data-id="${stock.id}" aria-label="Select ${stock.symbol}" ${isSelected ? "checked" : ""}></label></td>
    <td><button type="button" class="ticker-link" data-action="stock.detail" data-id="${stock.id}" aria-label="Details for ${stock.symbol}">${stock.symbol}</button></td>
    <td>${priceCell}</td>
    <td>${signalCell}</td>
  </tr>`;
}

const emptyPortfolio = (html) => html`<div class="cl-empty">Your portfolio is empty. Tap <strong>Add ticker</strong> above to add one.</div>`;

const stocksTable = (rows, selected, loading, html) => {
  const allOn = rows.every((r) => selected.has(r.stock.id));
  return html`<div class="cl-row cl-between orders-head"><h2 class="cl-section-title">Portfolio</h2><small class="cl-muted">Most important first · 24h cache</small></div>
  <div class="cl-card orders-wrap"><table class="orders-table">
    <thead><tr>
      <th class="chk"><label><input type="checkbox" data-action="stock.selectAll" aria-label="Select all" ${allOn ? "checked" : ""}></label></th>
      <th>Ticker</th><th>Price</th><th>Signals</th>
    </tr></thead>
    <tbody>${rows.map((r) => stockRow(r.stock, r.series, r.signals, selected.has(r.stock.id), loading, html))}</tbody>
  </table></div>`;
};

/* Portfolio rows, the ones with the most important signals first, then by symbol. */
function portfolioRows(portfolio, series, seen) {
  const rows = portfolio.map((stock) => {
    const s = series[stock.symbol];
    return { stock, series: s, signals: isValidSeries(s) ? activeSignals(detectSignals(s.candles), seen && seen[stock.symbol]) : [] };
  });
  const top = (r) => (r.signals.length ? r.signals[0].severity * 100 + r.signals.length : 0);
  return rows.sort((a, b) => top(b) - top(a) || a.stock.symbol.localeCompare(b.stock.symbol));
}

/* The price chart: the last ~150 closes, the 50- and 200-day averages, and a dot on the bar of each signal. */
function chartSvg(candles, signals, html) {
  const a = analyze(candles), n = a.c.length, from = Math.max(0, n - 150), len = n - from;
  const lines = { price: a.c, s50: a.s50, s200: a.s200 };
  const vals = [];
  for (const k of Object.keys(lines)) for (let i = from; i < n; i++) if (lines[k][i] != null) vals.push(lines[k][i]);
  const lo = Math.min(...vals), hi = Math.max(...vals), pad = (hi - lo) * 0.08 || 1;
  const x = (i) => (((i - from) / Math.max(1, len - 1)) * 340 + 10).toFixed(1);
  const y = (v) => (150 - ((v - (lo - pad)) / (hi - lo + 2 * pad)) * 130).toFixed(1);
  const path = (arr) => { const pts = []; for (let i = from; i < n; i++) if (arr[i] != null) pts.push(`${x(i)},${y(arr[i])}`); return pts.join(" "); };
  const dots = signals.filter((s) => s.index >= from).map((s) =>
    html`<circle cx="${x(s.index)}" cy="${y(a.c[s.index])}" r="5" class="dot-${s.direction}"><title>${s.title}, ${s.date}</title></circle>`);
  return html`<svg viewBox="0 0 360 160" class="ladder" role="img" aria-label="Price chart of the last ${len} sessions with the 50-day and 200-day averages">
    <text x="10" y="14" font-size="10" fill="var(--text-2)">${money(hi)}</text>
    <text x="10" y="156" font-size="10" fill="var(--text-2)">${money(lo)}</text>
    <polyline points="${path(a.s200)}" fill="none" stroke="var(--danger)" stroke-width="1.4" stroke-dasharray="4 3"/>
    <polyline points="${path(a.s50)}" fill="none" stroke="var(--warn)" stroke-width="1.4"/>
    <polyline points="${path(a.c)}" fill="none" stroke="var(--primary)" stroke-width="2"/>
    ${dots}
  </svg>
  <div class="zone-key"><span><b class="key-line key-price"></b> Price</span><span><b class="key-line key-50"></b> 50-day</span><span><b class="key-line key-200"></b> 200-day</span></div>`;
}

const statPill = (label, value, sub, cls, html) => html`<div class="stat-pill"><small>${label}</small><strong class="${cls}">${value}</strong><small>${sub || " "}</small></div>`;

/* One signal in the popup: title, what happened, a review button, and the four plain-language answers when it is open. */
function signalCard(sig, symbol, open, reviewed, html) {
  return html`<li class="sig-card side-${sig.direction} ${reviewed ? "is-reviewed" : "is-new"}">
    <button type="button" class="feed-item" data-action="signal.toggle" data-sig="${sig.id}" aria-expanded="${String(open)}">
      <span class="feed-top">
        <span class="feed-name">${dirArrow(sig.direction, dirWord(sig.direction), html)}<strong>${sig.title}</strong>${statusPill(reviewed, html)}</span>
        ${importancePill(sig.severity, html)}
      </span>
      ${whatLines(sig.what, html)}
      <span class="feed-more">${open ? "Hide explanation ‹" : "What does it mean? ›"}</span>
    </button>
    <div class="feed-foot">
      <span class="feed-when">${ageLabel(sig.age)} · ${sig.date}${sig.age > WINDOW_BY_SEVERITY[sig.severity] ? html` <span class="older-pill">Older</span>` : ""}</span>
    </div>
    ${open ? signalExplainer(sig, html) : ""}
  </li>`;
}

const signalExplainer = (info, html) => html`<dl class="explain">
  <dt>What is it?</dt><dd>${info.about}</dd>
  <dt>Why does it matter?</dt><dd>${info.meaning}</dd>
  <dt>How is it read?</dt><dd>${info.action}</dd>
  <dt>When can it mislead?</dt><dd>${info.caveat}</dd>
</dl>`;

/* The popup for one ticker. */
function stockDetail(stock, series, openSig, seenIds, html) {
  if (!stock) return "";
  if (!isValidSeries(series)) return html`<p class="cl-muted">${series && series.error ? "History could not be loaded. Refresh to try again." : "Loading history…"}</p>`;
  const c = series.candles, a = analyze(c), n = c.c.length, m = lastMove(c), signals = detectSignals(c);
  const bias = summarize(signals.filter((s) => s.age <= WINDOW_BY_SEVERITY[s.severity]));   // older ones are listed but no longer count
  const r =a.rsi[n - 1];
  const yearHi = Math.max(...c.c.slice(-252)), yearLo = Math.min(...c.c.slice(-252));
  const rsiCls = r >= 70 ? "is-bear" : r <= 30 ? "is-bull" : "";
  const rsiNote = r >= 70 ? "Overbought" : r <= 30 ? "Oversold" : "Neutral";
  const trend = a.s200[n - 1] != null ? (m.price > a.s200[n - 1] ? "Above 200-day" : "Below 200-day") : "Not enough history";
  return html`<div class="price-top detail-price"><strong>${money(m.price)}</strong>
    <span class="${m.dp >= 0 ? "is-bull" : "is-bear"}">${pct(m.dp)}</span>
    <span class="bias is-${bias.bias}">${bias.label}</span></div>
  <small class="cl-muted">Closing prices up to ${isoDate(m.date)} from ${series.source}, saved for 24 hours.</small>
  ${chartSvg(c, signals, html)}
  <div class="stat-row">
    ${statPill("RSI (14)", r == null ? "—" : r.toFixed(0), rsiNote, rsiCls, html)}
    ${statPill("Long trend", a.s200[n - 1] == null ? "—" : money(a.s200[n - 1]), trend, a.s200[n - 1] == null ? "" : (m.price > a.s200[n - 1] ? "is-bull" : "is-bear"), html)}
    ${statPill("Year range", `${money(yearLo)}`, `to ${money(yearHi)}`, "", html)}
  </div>
  <h3 class="cl-section-title sig-head">Signals</h3>
  ${signals.some((s) => !(seenIds || []).includes(s.id)) ? html`<p class="cl-muted sig-hint">A signal counts as seen once you open its explanation.</p>` : ""}
  ${signals.length
    ? html`<ul class="sig-list">${signals.map((s) => signalCard(s, stock.symbol, s.id === openSig, (seenIds || []).includes(s.id), html))}</ul>`
    : html`<p class="cl-muted">No signal fired in the last ${UNSEEN_WINDOW} sessions. The app watches for crossovers of the moving averages, MACD turns, RSI extremes, 52-week breakouts, Bollinger band breaks and volume surges. Tap the <strong>?</strong> button to learn what each one means.</p>`}
  <p class="cl-muted disclaimer">Signals describe what the chart did. They do not predict what comes next and are not financial advice.</p>`;
}

/* The guide: every signal the app knows, whether or not it has fired. Tap one to read its explanation. */
function guideView(openKind, html) {
  const group = (dir, title) => html`<h3 class="cl-section-title sig-head">${title}</h3>
    <ul class="sig-list">${KIND_ORDER.filter((k) => SIGNAL_INFO[k].direction === dir).map((k) => {
      const open = k === openKind, info = SIGNAL_INFO[k];
      return html`<li class="sig-card side-${dir}">
        <button type="button" class="sig-toggle" data-action="guide.toggle" data-kind="${k}" aria-expanded="${String(open)}">
          ${dirArrow(dir, dirWord(dir), html)}
          <span class="feed-text"><span class="feed-title"><strong>${info.title}</strong></span>
            <small class="cl-muted">${info.about}</small></span>
          <span class="sig-help">${open ? "Hide" : "More"}</span>
        </button>
        ${open ? signalExplainer(info, html) : ""}</li>`;
    })}</ul>`;
  return html`<p class="cl-muted">Signals are events on the price chart that traders watch. Tap one to see what it means. Importance (High, Medium, Low) is how much weight the app gives it. None of them is a promise.</p>
    ${group("bull", "Bullish: the chart is turning up")}${group("bear", "Bearish: the chart is turning down")}`;
}

const LOG_SHOWN = 100;
const EVENT_LABEL = { new: "New signal", expired: "Expired", bias: "Lean changed" };

/* The signal log: a stock picker, the export buttons and the latest entries, newest first. The file has all of them. */
function logView(entries, symbol, portfolio, html) {
  const counts = {};
  for (const e of entries) counts[e.symbol] = (counts[e.symbol] || 0) + 1;
  const symbols = [...new Set([...portfolio.map((o) => o.symbol), ...Object.keys(counts)])].sort();
  const rows = logFor(entries, symbol), shown = rows.slice(0, LOG_SHOWN);
  return html`<div class="cl-field">
      <label for="log-scope">Stock</label>
      <select id="log-scope" data-action="log.scope">
        <option value="" ${symbol ? "" : "selected"}>All stocks (${entries.length})</option>
        ${symbols.map((s) => html`<option value="${s}" ${s === symbol ? "selected" : ""}>${s} (${counts[s] || 0})</option>`)}
      </select>
    </div>
    <div class="cl-row log-actions">
      <button type="button" class="cl-btn cl-btn-primary" data-action="log.export" data-format="csv" ${rows.length ? "" : "disabled"}>${svg("download", "sig-icon")} Export CSV</button>
      <button type="button" class="cl-btn" data-action="log.export" data-format="json" ${rows.length ? "" : "disabled"}>${svg("download", "sig-icon")} Export JSON</button>
      <button type="button" class="cl-btn cl-btn-danger cl-btn-ghost" data-action="log.clear" data-danger ${rows.length ? "" : "disabled"}
        data-confirm="${symbol ? `Clear the log of ${symbol}?` : "Clear the whole log?"}">Clear</button>
    </div>
    ${rows.length ? html`<p class="cl-muted log-note">Times are UTC. ${rows.length > LOG_SHOWN ? `Showing the latest ${LOG_SHOWN} of ${rows.length}; the export has all of them.` : `${rows.length} entr${rows.length === 1 ? "y" : "ies"}; the export has all of them.`}</p>
      <ul class="log-list">${shown.map((e) => html`<li class="log-item side-${e.direction || "neutral"}">
        <div class="log-top"><span class="log-when">${e.loggedAt.slice(0, 16).replace("T", " ")}</span><strong>${e.symbol}</strong><span class="log-event ev-${e.event}">${EVENT_LABEL[e.event] || e.event}</span></div>
        <div class="log-title">${e.event === "bias" ? `${e.biasFrom} → ${e.biasTo}` : e.title}${e.severity ? html` <span class="imp imp-${e.severity}">${IMPORTANCE[e.severity]}</span>` : ""}</div>
        <small class="cl-muted">${e.detail}${e.initial ? " (already active when the stock was added)" : ""} · price ${money(e.price)}</small>
      </li>`)}</ul>`
    : html`<div class="cl-empty">The log is empty. Every time a signal appears or expires for a stock, it is recorded here when its history refreshes.</div>`}`;
}

function keySettings(device, html) {
  return html`<form class="cl-stack" data-action="keys.save" novalidate>
    <div class="cl-field">
      <label for="twelve-key">Twelve Data API key (recommended)</label>
      <input id="twelve-key" name="twelvekey" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Twelve Data API key" value="${device.twelveKey || ""}">
      <div class="cl-field-hint">Free at twelvedata.com (800 calls a day, a ticker costs one call a day). Browsers cannot read Yahoo Finance directly, so this is what loads the prices.</div>
    </div>
    <div class="cl-field">
      <label for="finnhub-key">Finnhub API key (optional)</label>
      <input id="finnhub-key" name="apikey" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Finnhub API key" value="${device.apiKey || ""}">
      <div class="cl-field-hint">Price history is a paid Finnhub feature; a free key is skipped automatically.</div>
    </div>
    <p class="cl-muted">Keys stay on this device. They are never synced or backed up. Leave a field empty to remove its key.</p>
    <div class="cl-row"><button type="submit" class="cl-btn cl-btn-primary">Save</button></div>
  </form>`;
}

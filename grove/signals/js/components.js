/* Components: (data, html) => html`...`. They only look. They never write to the notebook:
   a tap goes to an action, named in data-action. */

const IMPORTANCE = { 3: "High", 2: "Medium", 1: "Low" };

/* A bull / bear arrow with its words for screen readers and the tooltip. */
const dirArrow = (dir, label, html) =>
  html`<span class="trend is-${dir}" role="img" aria-label="${label}" title="${label}">${svg(dir, "trend-icon")}</span>`;

const dirWord = (dir) => (dir === "bull" ? "Bullish" : dir === "bear" ? "Bearish" : "Neutral");

/* A small label for one signal: arrow and title, coloured by direction. */
const signalChip = (sig, html) => html`<span class="sig-chip is-${sig.direction}" title="${IMPORTANCE[sig.severity]} importance">${svg(sig.direction, "trend-icon")}${sig.title}</span>`;

/* The sections, in a tab strip at the top (like BioMarkers): Signals first and the default, then Portfolio, Log and Learn.
   A strip and not a bottom bar, so it looks right on a phone and on a laptop alike. On a phone each tab is an icon over its
   label; on a wide screen the icon sits beside it. */
const NAV_TABS = [["signals", "Signals", "pulse"], ["portfolio", "Portfolio", "briefcase"], ["log", "Log", "log"], ["learn", "Learn", "book"]];
const navBar = (tab, counts, html) => html`<nav class="sig-nav" role="tablist" aria-label="Sections">${NAV_TABS.map(([key, label, icon]) => html`<button type="button" class="sig-tab ${tab === key ? "is-active" : ""}" data-action="ui.tab" data-tab="${key}" role="tab" aria-selected="${String(tab === key)}" aria-label="${label}${counts[key] != null ? ` (${counts[key]})` : ""}">
    ${svg(icon, "sig-icon")}<span class="sig-tab-label">${label}</span>${counts[key] != null ? html`<span class="sig-count">${counts[key]}</span>` : ""}</button>`)}</nav>`;

/* "today 14:05" or "3 Jan" for the newest history on the screen. */
const updatedText = (ms) => {
  const d = new Date(ms), now = new Date(), same = d.toDateString() === now.toDateString();
  return same ? `today ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}` : d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
};
const FEED_SORTS = [["importance", "Importance"], ["newest", "Newest"]];
const FEED_FILTERS = [["all", "All"], ["bull", "Bullish"], ["bear", "Bearish"], ["conf", "Confluence"]];
const EMPTY_FEED = { all: "No important signals right now. Everything is quiet.", bull: "No bullish signals right now.", bear: "No bearish signals right now.", conf: "No confluence right now: no stock has several signals pointing the same way." };

/* The status of a signal, in the same spot on every card: NEW until you open its explanation, then a green Seen tick. */
const statusPill = (seen, html) => seen
  ? html`<span class="seen-pill" title="You have seen this signal">${svg("checked", "rev-icon")}Seen</span>`
  : html`<span class="new-pill" title="Not seen yet. Open its explanation to mark it as seen.">NEW</span>`;

/* "High" / "Medium" / "Low" as a labelled pill, so importance reads at a glance. */
const importancePill = (severity, html) => html`<span class="imp imp-${severity}" title="${IMPORTANCE[severity]} importance">${IMPORTANCE[severity]}</span>`;

/* What happened, one sentence to a line, never cut short. */
const whatLines = (what, html) => html`<span class="what">${what.split(/\.\s+(?=[A-Z])/).map((part) => html`<span class="what-line">${part.endsWith(".") ? part : part + "."}</span>`)}</span>`;

/* Confluence: several signals of one stock pointing the same way within a few sessions. */
const confluenceBadge = (s, html) => html`<span class="conf-badge side-${s.direction}" title="${s.confluence.count} ${dirWord(s.direction).toLowerCase()} signals on ${s.symbol} within ${CONFLUENCE_SPAN} sessions of each other">${svg("layers", "rev-icon")}Confluence ×${s.confluence.count}</span>`;

/* Digest mode: the Low signals of one stock fold into a single row when there are two or more of them. */
function digestFeed(list) {
  const lows = {};
  for (const s of list) if (s.severity === 1) (lows[s.symbol] || (lows[s.symbol] = [])).push(s);
  const done = new Set(), out = [];
  for (const s of list) {
    if (s.severity !== 1 || lows[s.symbol].length < 2) { out.push(s); continue; }
    if (done.has(s.symbol)) continue;
    done.add(s.symbol);
    out.push({ digest: true, symbol: s.symbol, stockId: s.stockId, signals: lows[s.symbol] });
  }
  return out;
}

/* The colour of one cell of the 10-session strip (see the Portfolio rows): the stock's lean on that day. */
const heatClass = (score) => (score >= 4 ? "heat-b2" : score >= 2 ? "heat-b1" : score <= -4 ? "heat-r2" : score <= -2 ? "heat-r1" : "heat-0");

/* The Signals page: a status line, the chips, the Stock and Sort pickers, then every signal that is still active across the portfolio.
   `feed` is the whole list (portfolioFeed); the filter only changes what is drawn. view: { filter, sort, stock, symbols, digest, scoreAll, updated }. */
function feedView(feed, view, hasStocks, loading, html) {
  if (!hasStocks) return html`<div class="cl-card cl-empty">Your portfolio is empty. Add tickers in the Portfolio view to see their signals.
    <div class="cl-mt"><button type="button" class="cl-btn cl-btn-primary" data-action="ui.tab" data-tab="portfolio">Go to Portfolio</button></div></div>`;
  const symbols = view.symbols || [], stock = view.stock || "", scoreAll = view.scoreAll || { kinds: {} };
  const scoped = stock ? feed.filter((s) => s.symbol === stock) : feed;                  // the picked stock only; chips count within it
  const filter = FEED_FILTERS.some(([key]) => key === view.filter) ? view.filter : "all", sort = view.sort === "newest" ? "newest" : "importance";
  const sorted = sortFeed(filterFeed(scoped, filter), sort), shown = view.digest ? digestFeed(sorted) : sorted;
  const showStock = symbols.length >= FEED_STOCK_MIN;
  const head = html`<div class="sig-status"><span><strong>${feed.length}</strong> active signal${feed.length === 1 ? "" : "s"}${view.updated ? html` · updated ${updatedText(view.updated)}` : ""}</span>
      <button type="button" class="cl-btn cl-btn-sm" data-action="signals.refresh" title="Refresh (bypass 24h cache)" ${loading ? "disabled" : ""} aria-busy="${String(loading)}">${svg("refresh", "rev-icon")} Refresh</button></div>
  <div class="chips" role="group" aria-label="Filter signals">${FEED_FILTERS.map(([key, label]) => {
    const count = filterFeed(scoped, key).length;
    if (key === "conf" && !count && filter !== "conf") return "";                        // only offered while there is some confluence
    if (key === "conf") return html`<button type="button" class="chip chip-conf" data-action="feed.filter" data-filter="conf" aria-pressed="${String(key === filter)}" aria-label="${label} (${count})" title="${label}: several signals one way">${svg("layers", "rev-icon")}<span class="chip-long">${label}</span><span class="chip-n">${count}</span></button>`;
    return html`<button type="button" class="chip" data-action="feed.filter" data-filter="${key}" aria-pressed="${String(key === filter)}">${label}<span class="chip-n">${count}</span></button>`;
  })}</div>
  <div class="pickers ${showStock ? "" : "is-one"}">
    ${showStock ? html`<label>Stock<select id="feed-stock" data-action="feed.stock">
      <option value="" ${stock ? "" : "selected"}>All stocks (${feed.length})</option>
      ${symbols.map((sym) => html`<option value="${sym}" ${sym === stock ? "selected" : ""}>${sym} (${feed.filter((s) => s.symbol === sym).length})</option>`)}
    </select></label>` : ""}
    <label>Sort<select id="feed-sort" data-action="feed.sort">${FEED_SORTS.map(([key, label]) => html`<option value="${key}" ${key === sort ? "selected" : ""}>${label}</option>`)}</select></label>
  </div>`;
  if (!shown.length) return html`${head}<div class="cl-card cl-empty">${loading ? "Loading history…" : EMPTY_FEED[filter] + (stock ? ` (${stock})` : "")}</div>`;
  return html`${head}<ul class="feed">${shown.map((s) => s.digest ? digestRow(s, html) : html`<li class="feed-card side-${s.direction} ${s.isNew ? "is-new" : "is-reviewed"}">
    <button type="button" class="feed-item" data-action="stock.detail" data-id="${s.stockId}" data-sig="${s.id}" aria-label="${s.symbol}: ${s.title}. Tap to see what it means">
      <span class="feed-top">
        <span class="feed-name">${dirArrow(s.direction, dirWord(s.direction), html)}<strong>${s.symbol}</strong>${statusPill(!s.isNew, html)}</span>
        ${importancePill(s.severity, html)}
      </span>
      <span class="feed-sigrow"><span class="feed-sig">${s.title}</span>${s.confluence ? confluenceBadge(s, html) : ""}</span>
      ${whatLines(s.what, html)}
      <span class="feed-meta"><span class="feed-when">${ageLabel(s.age)} · ${s.date}</span><span class="feed-more">What does it mean? ›</span></span>
    </button>
    ${scoreBrief(scoreAll.kinds[s.kind], s.direction) ? html`<div class="feed-foot"><span class="track">${scoreBrief(scoreAll.kinds[s.kind], s.direction)}</span></div>` : ""}</li>`)}</ul>
  <p class="cl-muted feed-note">NEW means you have not seen it yet; a green Seen tick appears once you have opened its explanation. Big signals stay about 2 weeks, medium ones a week and small ones 3 days; one you have not seen stays up to 4 weeks.</p>`;
}

/* A folded row: the Low signals of one stock. Tap it for that stock's popup (where each one is explained). */
const digestRow = (g, html) => html`<li class="feed-card digest side-neutral ${g.signals.some((s) => s.isNew) ? "is-new" : "is-reviewed"}">
  <button type="button" class="feed-item" data-action="stock.detail" data-id="${g.stockId}" aria-label="${g.symbol}: ${g.signals.length} low-importance signals">
    <span class="feed-top">
      <span class="feed-name"><strong>${g.symbol}</strong>${statusPill(!g.signals.some((s) => s.isNew), html)}</span>
      ${importancePill(1, html)}
    </span>
    <span class="feed-sig">${g.signals.length} low-importance signals</span>
    <span class="what"><span class="what-line">${g.signals.map((s) => s.title).join(", ")}.</span></span>
    <span class="feed-meta"><span class="feed-when"></span><span class="feed-more">See them ›</span></span>
  </button></li>`;

/* One stock row. `series` is undefined while loading, { error: true } when it failed. The strip is the stock's lean on each of its
   last 10 sessions (oldest left, newest right): one glance answers "what changed while I was away?". */
function stockRow(row, isSelected, loading, now, html) {
  const { stock, series, signals, cells } = row;
  let money_ = html`<span class="cl-muted">${loading ? "Loading…" : "—"}</span>`, lean = "", strip = "", top = html`<span class="cl-muted">—</span>`;
  if (series && series.error) {
    money_ = html`<span class="is-bear">Fetch error</span>`;
    top = html`<span class="cl-muted">No history. Check the symbol and the API keys.</span>`;
  } else if (isValidSeries(series)) {
    const m = lastMove(series.candles), up = m.dp >= 0.05, down = m.dp <= -0.05, bias = summarize(signals);
    money_ = html`<span class="pf-px">${money(m.price)}</span><span class="${up ? "is-bull" : down ? "is-bear" : "cl-muted"}">${pct(m.dp)}</span>`;
    lean = html`<span class="bias is-${bias.bias}">${bias.label}</span>`;
    strip = html`<span class="pf-strip" role="img" aria-label="Lean over the last ${cells.length} sessions">${cells.map((c) => html`<span class="heat-cell ${heatClass(c.score)}" title="${c.date}: ${c.score >= 0 ? "+" : ""}${c.score}">${c.score ? (c.score > 0 ? "+" : "") + c.score : ""}</span>`)}</span>`;
    top = signals.length
      ? html`${signalChip(signals[0], html)}${signals.length > 1 ? html` <small class="cl-muted">+${signals.length - 1} more</small>` : ""}`
      : html`<span class="cl-muted">No signals</span>`;
    if (isStale(series, now) && !loading) top = html`${top} <small class="stale-tag" title="Could not refresh. History saved ${isoDate(series.fetchedAt / 1000)}.">stale · ${isoDate(series.fetchedAt / 1000)}</small>`;
  }
  return html`<li class="pf-row">
    <label class="pf-check"><input type="checkbox" data-action="stock.select" data-id="${stock.id}" aria-label="Select ${stock.symbol}" ${isSelected ? "checked" : ""}></label>
    <div class="pf-body">
      <div class="pf-top"><button type="button" class="ticker-link" data-action="stock.detail" data-id="${stock.id}" aria-label="Details for ${stock.symbol}">${stock.symbol}</button>${money_}${lean}</div>
      ${strip}
      <div class="pf-sig">${top}</div>
    </div></li>`;
}

const emptyPortfolio = (html) => html`<div class="cl-empty">Your portfolio is empty. Tap <strong>Add ticker</strong> above to add one.</div>`;

/* The Portfolio page: add, refresh, remove, and one row per stock, the ones with the most important signals first. */
function portfolioPage(rows, selected, loading, now, html) {
  const n = rows.filter((r) => selected.has(r.stock.id)).length, allOn = rows.length && rows.every((r) => selected.has(r.stock.id));
  return html`<div class="pf-actions">
      <button type="button" class="cl-btn cl-btn-primary sig-add" data-action="stock.new" aria-label="Add ticker" title="Add ticker">${svg("plus", "sig-icon")}<span>Add ticker</span></button>
      <button type="button" class="cl-btn cl-btn-icon toolbar-btn" data-action="signals.refresh" aria-label="Refresh history" title="Refresh (bypass 24h cache)" ${loading ? "disabled" : ""} aria-busy="${String(loading)}">${svg("refresh", "sig-icon")}</button>
      <span class="stop-spacer"></span>
      <button type="button" class="cl-btn cl-btn-danger cl-btn-icon toolbar-btn" data-action="stocks.delete" data-confirm="Remove ${n} selected ticker${n === 1 ? "" : "s"}?" data-danger aria-label="Remove selected" title="Remove selected" ${n ? "" : "disabled"}>${svg("trash", "sig-icon")}</button>
    </div>
    ${rows.length ? html`<div class="pf-head"><label class="pf-check"><input type="checkbox" data-action="stock.selectAll" aria-label="Select all" ${allOn ? "checked" : ""}></label>
        <span class="cl-muted">${rows.length} stock${rows.length === 1 ? "" : "s"} · most important first · strip: last 10 sessions</span></div>
      <ul class="pf-list">${rows.map((r) => stockRow(r, selected.has(r.stock.id), loading, now, html))}</ul>` : emptyPortfolio(html)}`;
}

/* Portfolio rows, the ones with the most important signals first, then by symbol. Each carries its 10-session strip. */
function portfolioRows(portfolio, series, seen, opts) {
  const rows = portfolio.map((stock) => {
    const s = series[stock.symbol], ok = isValidSeries(s);
    return { stock, series: s, signals: ok ? activeSignals(detectSignals(s.candles, opts), seen && seen[stock.symbol]) : [], cells: ok ? recentScores(s.candles, opts, 10) : [] };
  });
  const top = (r) => (r.signals.length ? r.signals[0].severity * 100 + r.signals.length : 0);
  return rows.sort((a, b) => top(b) - top(a) || a.stock.symbol.localeCompare(b.stock.symbol));
}

/* The price chart: closes, the 50- and 200-day averages, a dot on the bar of each Medium or High signal in the whole saved
   history (a fainter one when it is old news), and on request Bollinger bands, volume and the RSI underneath.
   `view`: { range (sessions), vol, rsi, bands }. */
function chartSvg(candles, hits, view, html) {
  const a = analyze(candles), n = a.c.length, len = Math.min(n, view.range || 150), from = n - len;
  const X0 = 10, X1 = 350, step = (X1 - X0) / Math.max(1, len - 1), x = (i) => (X0 + (i - from) * step).toFixed(1);
  const volH = view.vol ? 40 : 0, rsiH = view.rsi ? 62 : 0, H = 160 + volH + rsiH;

  const lines = [a.c, a.s50, a.s200];
  if (view.bands) lines.push(a.bb.upper, a.bb.lower);
  const vals = [];
  for (const arr of lines) for (let i = from; i < n; i++) if (arr[i] != null) vals.push(arr[i]);
  const lo = Math.min(...vals), hi = Math.max(...vals), pad = (hi - lo) * 0.08 || 1;
  const y = (v) => (150 - ((v - (lo - pad)) / (hi - lo + 2 * pad)) * 130).toFixed(1);
  const path = (arr) => { const pts = []; for (let i = from; i < n; i++) if (arr[i] != null) pts.push(`${x(i)},${y(arr[i])}`); return pts.join(" "); };

  let band = "";
  if (view.bands) {
    const up = [], down = [];
    for (let i = from; i < n; i++) if (a.bb.upper[i] != null) { up.push(`${x(i)},${y(a.bb.upper[i])}`); down.unshift(`${x(i)},${y(a.bb.lower[i])}`); }
    band = up.length ? up.concat(down).join(" ") : "";
  }

  let vol = "";
  if (view.vol) {
    let maxV = 0;
    for (let i = from; i < n; i++) maxV = Math.max(maxV, a.v[i]);
    const base = 160 + volH - 4, w = Math.max(1, step * 0.7);
    vol = html`<line x1="${X0}" y1="${base}" x2="${X1}" y2="${base}" stroke="var(--border-strong)" stroke-width="0.6"/>
      ${maxV > 0 ? a.v.slice(from).map((v, k) => { const i = from + k, h = (v / maxV) * (volH - 12); return html`<rect x="${(X0 + k * step - w / 2).toFixed(1)}" y="${(base - h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" class="${i > 0 && a.c[i] >= a.c[i - 1] ? "vol-up" : "vol-down"}"/>`; }) : ""}
      <text x="10" y="${160 + 9}" font-size="9" fill="var(--text-2)">Volume</text>`;
  }

  let rsiPane = "";
  if (view.rsi) {
    const top = 160 + volH + 8, h = rsiH - 16, ry = (v) => (top + ((100 - v) / 100) * h).toFixed(1);
    const pts = [];
    for (let i = from; i < n; i++) if (a.rsi[i] != null) pts.push(`${x(i)},${ry(a.rsi[i])}`);
    rsiPane = html`<text x="10" y="${top - 1}" font-size="9" fill="var(--text-2)">RSI 14</text>
      <line x1="${X0}" y1="${ry(70)}" x2="${X1}" y2="${ry(70)}" stroke="var(--danger)" stroke-width="0.8" stroke-dasharray="3 3"/>
      <line x1="${X0}" y1="${ry(30)}" x2="${X1}" y2="${ry(30)}" stroke="var(--ok)" stroke-width="0.8" stroke-dasharray="3 3"/>
      <text x="${X1}" y="${Number(ry(70)) - 2}" font-size="8.5" fill="var(--text-2)" text-anchor="end">70</text>
      <text x="${X1}" y="${Number(ry(30)) + 9}" font-size="8.5" fill="var(--text-2)" text-anchor="end">30</text>
      <polyline points="${pts.join(" ")}" fill="none" stroke="var(--primary)" stroke-width="1.6"/>`;
  }

  const dots = hits.filter((s) => s.index >= from && s.severity >= 2).map((s) => {
    const current = s.age <= WINDOW_BY_SEVERITY[s.severity];
    return html`<circle cx="${x(s.index)}" cy="${y(a.c[s.index])}" r="${current ? 5 : 3.8}" class="dot-${s.direction} ${current ? "" : "dot-old"}"><title>${s.title}, ${s.date}</title></circle>`;
  });
  return html`<svg viewBox="0 0 360 ${H}" class="ladder" role="img" aria-label="Price chart of the last ${len} sessions with the 50-day and 200-day averages${view.bands ? ", Bollinger bands" : ""}${view.vol ? ", volume" : ""}${view.rsi ? " and the RSI" : ""}">
    <text x="10" y="14" font-size="10" fill="var(--text-2)">${money(hi)}</text>
    <text x="10" y="156" font-size="10" fill="var(--text-2)">${money(lo)}</text>
    ${band ? html`<polygon points="${band}" class="band"/>` : ""}
    <polyline points="${path(a.s200)}" fill="none" stroke="var(--danger)" stroke-width="1.4" stroke-dasharray="4 3"/>
    <polyline points="${path(a.s50)}" fill="none" stroke="var(--warn)" stroke-width="1.4"/>
    <polyline points="${path(a.c)}" fill="none" stroke="var(--primary)" stroke-width="2"/>
    ${dots}${vol}${rsiPane}
  </svg>
  <div class="zone-key"><span><b class="key-line key-price"></b> Price</span><span><b class="key-line key-50"></b> 50-day</span><span><b class="key-line key-200"></b> 200-day</span>${view.bands ? html`<span><b class="key-band"></b> Bands</span>` : ""}</div>
  <div class="zone-key dot-key"><span><b class="dot-bull-key"></b> bullish</span><span><b class="dot-bear-key"></b> bearish</span><span class="cl-muted">Medium and High signals; faint = past its window</span></div>`;
}

/* The chart's own buttons: how many sessions, and what to add under the price. */
const chartControls = (view, n, html) => html`<div class="chart-controls">
  <span class="chips-inline" role="group" aria-label="Range">${CHART_RANGES.map((r) => html`<button type="button" class="chip chip-sm" data-action="chart.range" data-range="${r}" aria-pressed="${String(r === (view.range || 150))}" ${n < r ? "title=\"More than the saved history\"" : ""}>${r}</button>`)}<span class="cl-muted">sessions</span></span>
  <span class="chips-inline" role="group" aria-label="Show">${[["volume", "Volume", view.vol], ["rsi", "RSI", view.rsi], ["bands", "Bands", view.bands]].map(([key, label, on]) =>
    html`<button type="button" class="chip chip-sm" data-action="chart.toggle" data-key="${key}" aria-pressed="${String(!!on)}">${label}</button>`)}</span>
</div>`;

const statPill = (label, value, sub, cls, html) => html`<div class="stat-pill"><small>${label}</small><strong class="${cls}">${value}</strong><small>${sub || " "}</small></div>`;

/* The track record of a signal kind (js/scorecard.js), for the explanation: on this stock and on all of yours. */
const trackRecord = (kind, direction, symbol, scoreStock, scoreAll, html) => html`<dt>Track record</dt>
  <dd>${scoreText(scoreStock.kinds[kind], direction, symbol)}<br>${scoreText(scoreAll.kinds[kind], direction, "All your stocks")}
    <small class="cl-muted track-note">Measured on the history saved on this device. Past results do not promise future ones.</small></dd>`;

/* One signal in the popup: arrow, status and importance, then its name, what happened and one meta row;
   the plain-language answers, the track record and a link to the full guide when it is open. */
function signalCard(sig, symbol, open, reviewed, scores, html) {
  return html`<li class="sig-card side-${sig.direction} ${reviewed ? "is-reviewed" : "is-new"}">
    <button type="button" class="feed-item" data-action="signal.toggle" data-sig="${sig.id}" aria-expanded="${String(open)}">
      <span class="feed-top">
        <span class="feed-name">${dirArrow(sig.direction, dirWord(sig.direction), html)}<strong>${dirWord(sig.direction)}</strong>${statusPill(reviewed, html)}</span>
        ${importancePill(sig.severity, html)}
      </span>
      <span class="feed-sigrow"><span class="feed-sig">${sig.title}</span>${sig.confluence ? confluenceBadge({ ...sig, symbol }, html) : ""}</span>
      ${whatLines(sig.what, html)}
      <span class="feed-meta"><span class="feed-when">${ageLabel(sig.age)} · ${sig.date}${sig.age > WINDOW_BY_SEVERITY[sig.severity] ? html` <span class="older-pill">Older</span>` : ""}</span><span class="feed-more">${open ? "Hide explanation ‹" : "What does it mean? ›"}</span></span>
    </button>
    ${open ? signalExplainer(sig, html, trackRecord(sig.kind, sig.direction, symbol, scores.stock, scores.all, html), sig.kind) : ""}
  </li>`;
}

/* A text with the words that have a dictionary card turned into links (the first time each appears in this block).
   `seen` is the Set of cards already linked in the block. */
const termText = (text, html, seen) => splitTerms(String(text), seen).map((p) => typeof p === "string" ? p
  : html`<button type="button" class="term-link" data-action="term.open" data-term="${p.id}">${p.text}</button>`);

/* The four answers, and, when given, the track record after them and a link to the full guide for that signal (`kind`). */
function signalExplainer(info, html, track, kind) {
  const seen = new Set(), t = (text) => termText(text, html, seen);
  return html`<dl class="explain">
  <dt>What is it?</dt><dd>${t(info.about)}</dd>
  <dt>Why does it matter?</dt><dd>${t(info.meaning)}</dd>
  <dt>How is it read?</dt><dd>${t(info.action)}</dd>
  <dt>When can it mislead?</dt><dd>${t(info.caveat)}</dd>
  ${track || ""}
  ${kind ? html`<dd class="guide-link"><button type="button" class="cl-btn cl-btn-sm" data-action="guide.show" data-kind="${kind}">${svg("help", "rev-icon")} Read the full guide to "${info.title}" ›</button></dd>` : ""}
</dl>`;
}

/* The History tab: every signal the saved year of prices fired for this stock, newest first. It is rebuilt from the prices each
   time. The Log is the other record: what the app noticed each time the history refreshed (signals appearing and expiring, lean
   changes), kept and exportable. */
function historyPanel(hits, sessions, symbol, html) {
  const bull = hits.filter((h) => h.direction === "bull").length, list = [...hits].reverse(), shown = list.slice(0, HISTORY_SHOWN);
  return html`<p class="cl-muted sig-hint">${hits.length ? `${hits.length} signal${hits.length === 1 ? "" : "s"} in the ${sessions} saved sessions: ${bull} bullish, ${hits.length - bull} bearish.` : `No signal in the ${sessions} saved sessions.`}</p>
    ${hits.length ? html`<ul class="hist-list">${shown.map((h) => html`<li class="hist-row side-${h.direction}">
        <span class="hist-date">${h.date}</span>
        <span class="hist-title">${dirArrow(h.direction, dirWord(h.direction), html)}${h.title}</span>${importancePill(h.severity, html)}
      </li>`)}</ul>
      ${list.length > shown.length ? html`<p class="cl-muted sig-hint">Showing the latest ${shown.length} of ${list.length}.</p>` : ""}` : ""}
    <p class="cl-muted sig-hint">The Log records what changed each time ${symbol}'s history refreshed, and can be exported.</p>
    <button type="button" class="cl-btn log-link" data-action="log.openForStock">${svg("log", "sig-icon")} Open the log of ${symbol} ›</button>`;
}
const HISTORY_SHOWN = 60;

/* The popup for one ticker: a fixed header (price, lean, and a warning if the history is stale), three tabs, and the tab you are on.
   view: { popupTab, openSig, seenIds, opts, now, range, vol, rsi, bands, scoreAll }. */
function stockDetail(stock, series, view, html) {
  if (!stock) return "";
  if (!isValidSeries(series)) return html`<p class="cl-muted">${series && series.error ? "History could not be loaded. Refresh to try again." : "Loading history…"}</p>`;
  const seenIds = view.seenIds || [], opts = view.opts, tab = ["signals", "chart", "history"].includes(view.popupTab) ? view.popupTab : "signals";
  const c = series.candles, a = analyze(c), n = c.c.length, m = lastMove(c), signals = detectSignals(c, opts), hits = scanHistory(c, opts);
  const clusters = confluenceClusters(signals.filter((s) => s.age <= WINDOW_BY_SEVERITY[s.severity]));
  const shownSignals = sortNewest(signals).map((s) => { const cl = clusters.find((x) => x.ids.includes(s.id)); return cl ? { ...s, confluence: { count: cl.count, score: cl.score } } : s; });
  const bias = summarize(signals.filter((s) => s.age <= WINDOW_BY_SEVERITY[s.severity]));   // older ones are listed but no longer count
  const scores = { stock: scoreHistory(c, opts), all: view.scoreAll || { kinds: {} } };
  const r = a.rsi[n - 1];
  const yearHi = Math.max(...c.c.slice(-252)), yearLo = Math.min(...c.c.slice(-252));
  const rsiCls = r >= 70 ? "is-bear" : r <= 30 ? "is-bull" : "";
  const rsiNote = r >= 70 ? "Overbought" : r <= 30 ? "Oversold" : "Neutral";
  const trend = a.s200[n - 1] != null ? (m.price > a.s200[n - 1] ? "Above 200-day" : "Below 200-day") : "Not enough history";
  const stale = isStale(series, view.now || Date.now());
  const tabButton = (key, label, count) => html`<button type="button" class="pop-tab ${tab === key ? "is-active" : ""}" data-action="popup.tab" data-tab="${key}" role="tab" aria-selected="${String(tab === key)}">${label}${count != null ? html`<span class="sig-count">${count}</span>` : ""}</button>`;
  const panel = tab === "chart"
    ? html`${stale
        ? html`<small class="stale-note">Could not refresh. Showing history saved on ${isoDate(series.fetchedAt / 1000)} (stale), with closing prices up to ${isoDate(m.date)}.</small>`
        : html`<small class="cl-muted">Closing prices up to ${isoDate(m.date)} from ${series.source}, saved for 24 hours.</small>`}
      ${chartSvg(c, hits, view, html)}
      ${chartControls(view, n, html)}
      <div class="stat-row">
        ${statPill("RSI (14)", r == null ? "—" : r.toFixed(0), rsiNote, rsiCls, html)}
        ${statPill("Long trend", a.s200[n - 1] == null ? "—" : money(a.s200[n - 1]), trend, a.s200[n - 1] == null ? "" : (m.price > a.s200[n - 1] ? "is-bull" : "is-bear"), html)}
        ${statPill("Year range", `${money(yearLo)}`, `to ${money(yearHi)}`, "", html)}
      </div>`
    : tab === "history" ? historyPanel(hits, n, stock.symbol, html)
    : html`${stale ? html`<small class="stale-note">Could not refresh. Showing history saved on ${isoDate(series.fetchedAt / 1000)} (stale).</small>` : ""}
      ${signals.some((s) => !seenIds.includes(s.id)) ? html`<p class="cl-muted sig-hint">A signal counts as seen once you open its explanation.</p>` : ""}
      ${signals.length
        ? html`<ul class="sig-list">${shownSignals.map((s) => signalCard(s, stock.symbol, s.id === view.openSig, seenIds.includes(s.id), scores, html))}</ul>`
        : html`<p class="cl-muted">No signal fired in the last ${UNSEEN_WINDOW} sessions. The app watches for crossovers of the moving averages, MACD turns, RSI extremes, 52-week breakouts, Bollinger band breaks and volume surges. Tap the <strong>History</strong> tab for older ones, or open the guide to learn what each means.</p>`}`;
  return html`<div class="pop-head">
      <div class="price-top detail-price"><strong>${money(m.price)}</strong><span class="${m.dp >= 0 ? "is-bull" : "is-bear"}">${pct(m.dp)}</span><span class="bias is-${bias.bias}">${bias.label}</span></div>
      <div class="pop-tabs" role="tablist" aria-label="${stock.symbol}">${tabButton("signals", "Signals", signals.length)}${tabButton("chart", "Chart")}${tabButton("history", "History", hits.length)}</div>
    </div>
    ${panel}
    <p class="cl-muted disclaimer">Signals describe what the chart did. They do not predict what comes next and are not financial advice.</p>`;
}

/* The extra reading for one signal in the guide: the indicator in plain words, a worked example, how people use it,
   what to check first, and the usual mistakes (js/guide.js). */
function guideDetail(kind, html) {
  const g = GUIDE[kind], ind = g && INDICATORS[g.indicator];
  if (!g || !ind) return "";
  const seen = new Set(), t = (text) => termText(text, html, seen);
  const list = (items) => html`<ul class="guide-list">${items.map((x) => html`<li>${t(x)}</li>`)}</ul>`;
  return html`<div class="guide-more">
    <h4>${ind.name}, in plain words</h4>
    ${ind.plain.map((x) => html`<p>${t(x)}</p>`)}
    <h4>An example</h4><p>${t(g.example)}</p>
    <h4>How people use it</h4>${list(g.use)}
    <h4>Check before you act</h4>${list(g.check)}
    <h4>Common mistakes</h4>${list(g.mistakes)}
  </div>`;
}

/* The guide: every signal the app knows, whether or not it has fired. Tap one to read it, with its track record on
   your stocks (js/scorecard.js) and the long version. The words it uses link to the dictionary. */
function guideView(openKind, scoreAll, html) {
  const group = (dir, title) => html`<h3 class="cl-section-title sig-head">${title}</h3>
    <ul class="sig-list">${KIND_ORDER.filter((k) => SIGNAL_INFO[k].direction === dir).map((k) => {
      const open = k === openKind, info = SIGNAL_INFO[k];
      return html`<li class="sig-card side-${dir}" data-guide="${k}">
        <button type="button" class="sig-toggle" data-action="guide.toggle" data-kind="${k}" aria-expanded="${String(open)}">
          ${dirArrow(dir, dirWord(dir), html)}
          <span class="feed-text"><span class="feed-title"><strong>${info.title}</strong></span>
            <small class="cl-muted">${info.about}</small></span>
          <span class="sig-help">${open ? "Hide" : "More"}</span>
        </button>
        ${open ? html`${signalExplainer(info, html, html`<dt>Track record</dt><dd>${scoreText(scoreAll.kinds[k], dir, "Your stocks")}</dd>`)}${guideDetail(k, html)}` : ""}</li>`;
    })}</ul>`;
  return html`<p class="cl-muted">Signals are events on the price chart that traders watch. Tap one to read what it means, with an example and how people use it. Importance (High, Medium, Low) is how much weight the app gives it. None of them is a promise.</p>
    <button type="button" class="cl-btn guide-dict-link" data-action="dict.open">${svg("book", "sig-icon")} New to charts? Open the dictionary ›</button>
    ${group("bull", "Bullish: the chart is turning up")}${group("bear", "Bearish: the chart is turning down")}
    <h3 class="cl-section-title sig-head">Confluence</h3>
    <p class="cl-muted">When one stock fires two or more signals in the same direction within ${CONFLUENCE_SPAN} sessions, and their importance adds up to ${CONFLUENCE_MIN_SCORE} or more (for example High plus Low, or two Mediums), the cards carry a <strong>Confluence</strong> badge. One signal is easy to dismiss as noise; several pointing the same way is the confirmation traders look for. It also adds a point to the stock's lean.</p>
    <p class="cl-muted disclaimer">The guide describes how traders read these signals. It is not financial advice, and no signal predicts the future.</p>`;
}

/* The dictionary of chart words (js/dictionary.js): a search box, filters, and one card per term. Saved terms are kept on the device. */
const DICT_ALPHAS = ["ALL", "A-E", "F-M", "N-Z"];
const dictName = (e) => e.term.replace(/^[^A-Za-z]+/, "");                       // "50-day average" is filed under D
function dictionaryView(d, html) {
  const q = (d.dictQuery || "").trim(), alpha = DICT_ALPHAS.includes(d.dictAlpha) ? d.dictAlpha : "ALL", saved = d.dictSaved || [];
  const cat = d.dictCat === "SAVED" || DICT_CATEGORIES.includes(d.dictCat) ? d.dictCat : "ALL";
  const items = [...DICTIONARY].sort((a, b) => dictName(a).localeCompare(dictName(b))).filter((e) => {
    if (cat === "SAVED" ? !saved.includes(e.id) : cat !== "ALL" && e.cat !== cat) return false;
    const first = dictName(e).charAt(0).toUpperCase();
    if (alpha === "A-E" && (first < "A" || first > "E")) return false;
    if (alpha === "F-M" && (first < "F" || first > "M")) return false;
    if (alpha === "N-Z" && first < "N") return false;
    return !q || dictMatches(e, q);
  });
  const seg = (action, key, options, current) => html`<div class="chips-inline" role="group">${options.map(([val, label]) =>
    html`<button type="button" class="chip chip-sm" data-action="${action}" data-val="${val}" aria-pressed="${String(val === current)}">${label}</button>`)}</div>`;
  return html`<input type="search" class="search-input" aria-label="Search the dictionary" placeholder="Search RSI, volume, breakout…" value="${d.dictQuery || ""}" data-action="dict.search" data-on="input" autocomplete="off">
    <div class="dict-filters">
      ${seg("dict.alpha", "alpha", DICT_ALPHAS.map((a) => [a, a === "ALL" ? "A–Z" : a.replace("-", "–")]), alpha)}
      ${seg("dict.cat", "cat", [["ALL", "All"], ...DICT_CATEGORIES.map((x) => [x, x]), ["SAVED", `★ Saved (${saved.length})`]], cat)}
    </div>
    <p class="cl-muted dict-count">${items.length} of ${DICTIONARY.length} terms</p>
    ${items.length ? html`<ul class="dict-list">${items.map((e) => html`<li class="dict-card">
        <div class="dict-head"><div><strong class="dict-term">${e.term}</strong>
          <div class="dict-badges"><span class="badge">${e.cat}</span><span class="badge badge-role">${e.role}</span></div></div>
          ${saveButton(e.id, saved.includes(e.id), html)}</div>
        <p class="dict-summary">${e.summary}</p>
        <button type="button" class="cl-btn cl-btn-sm" data-action="term.open" data-term="${e.id}">Open the card ›</button>
      </li>`)}</ul>`
      : html`<div class="cl-empty">${cat === "SAVED" ? "No saved terms yet. Tap ☆ on a term to keep it here." : "No term matches. Try another word or clear the filters."}</div>`}`;
}

const saveButton = (id, isSaved, html) => html`<button type="button" class="cl-btn cl-btn-sm dict-save ${isSaved ? "is-saved" : ""}" data-action="term.save" data-term="${id}" aria-pressed="${String(isSaved)}" title="${isSaved ? "Saved. Tap to remove" : "Save this term"}">${isSaved ? "★ Saved" : "☆ Save"}</button>`;

/* One term as a card: picture, meaning, everyday analogy, the beginner's trap, and where the app uses it. */
function termView(id, d, html) {
  const e = DICTIONARY.find((x) => x.id === id);
  if (!e) return "";
  const seen = new Set([e.id]), t = (text) => termText(text, html, seen);
  return html`<div class="dict-badges"><span class="badge">${e.cat}</span><span class="badge badge-role">${e.role}</span></div>
    ${e.diagram ? html`<div class="term-diagram">${Clementine.html.raw(e.diagram)}</div>` : ""}
    <p class="term-meaning"><strong>In plain English:</strong> ${t(e.summary)}</p>
    <div class="callout"><div class="callout-title">Everyday analogy</div><p>${e.analogy}</p></div>
    <div class="callout is-warn"><div class="callout-title">Common beginner trap</div><p>${t(e.trap)}</p></div>
    ${(e.signals || []).length ? html`<h4 class="term-sub">Where the app uses it</h4>
      <div class="term-signals">${e.signals.filter((k) => SIGNAL_INFO[k]).map((k) => html`<button type="button" class="cl-btn cl-btn-sm" data-action="guide.show" data-kind="${k}">${SIGNAL_INFO[k].title} ›</button>`)}</div>` : ""}
    <div class="term-actions">${saveButton(e.id, (d.dictSaved || []).includes(e.id), html)}</div>`;
}

/* The Learn page: the Signal guide and the Dictionary as two sub-tabs. */
function learnView(d, scoreAll, html) {
  const tab = d.learnTab === "dictionary" ? "dictionary" : "guide";
  return html`<div class="seg" role="tablist" aria-label="Learn">
      <button type="button" class="seg-btn ${tab === "guide" ? "is-active" : ""}" data-action="learn.tab" data-tab="guide" role="tab" aria-selected="${String(tab === "guide")}">${svg("help", "sig-icon")} Signal guide</button>
      <button type="button" class="seg-btn ${tab === "dictionary" ? "is-active" : ""}" data-action="learn.tab" data-tab="dictionary" role="tab" aria-selected="${String(tab === "dictionary")}">${svg("book", "sig-icon")} Dictionary</button>
    </div>
    ${tab === "guide" ? guideView(d.guideKind, scoreAll, html) : dictionaryView(d, html)}`;
}

const EVENT_LABEL = { new: "New signal", expired: "Expired", bias: "Lean changed" };
const LOG_EVENT_OPTIONS = [["", "All events"], ["new", "New signals"], ["expired", "Expired"], ["bias", "Lean changes"]];
const LOG_IMPORTANCE_OPTIONS = [["", "Any importance"], ["3", "High"], ["2", "Medium"], ["1", "Low"]];

/* The signal log: a stock picker, filters, the export and import buttons and the entries (newest first, or oldest first).
   The export has everything that matches the stock and the filters, however many rows are drawn here. */
function logView(entries, d, portfolio, html) {
  const f = logFilterOf(d), symbol = f.symbol, newestFirst = d.logSort !== "oldest";
  const counts = {}, kinds = new Set();
  for (const e of entries) { counts[e.symbol] = (counts[e.symbol] || 0) + 1; if (e.kind) kinds.add(e.kind); }
  const symbols = [...new Set([...portfolio.map((o) => o.symbol), ...Object.keys(counts)])].sort();
  const rows = sortLog(filterLog(entries, f), newestFirst), shown = rows.slice(0, d.logShown || 100);
  const active = [f.event, f.severity, f.kind, f.from, f.to].filter(Boolean).length;
  const opt = (value, label, current) => html`<option value="${value}" ${String(value) === String(current) ? "selected" : ""}>${label}</option>`;
  return html`<div class="cl-field">
      <label for="log-scope">Stock</label>
      <select id="log-scope" data-action="log.scope">
        <option value="" ${symbol ? "" : "selected"}>All stocks (${entries.length})</option>
        ${symbols.map((s) => html`<option value="${s}" ${s === symbol ? "selected" : ""}>${s} (${counts[s] || 0})</option>`)}
      </select>
    </div>
    <button type="button" class="cl-btn log-filter-toggle" data-action="log.filters" aria-expanded="${String(!!d.logFiltersOpen)}">Filters${active ? ` (${active})` : ""} ${d.logFiltersOpen ? "‹" : "›"}</button>
    ${d.logFiltersOpen ? html`<div class="log-filters">
      <label>Event<select data-action="log.set" data-key="event">${LOG_EVENT_OPTIONS.map(([v, l]) => opt(v, l, f.event))}</select></label>
      <label>Importance<select data-action="log.set" data-key="importance">${LOG_IMPORTANCE_OPTIONS.map(([v, l]) => opt(v, l, f.severity || ""))}</select></label>
      <label>Signal<select data-action="log.set" data-key="kind">${opt("", "Any signal", f.kind)}${[...kinds].filter((k) => SIGNAL_INFO[k]).sort().map((k) => opt(k, SIGNAL_INFO[k].title, f.kind))}</select></label>
      <label>Order<select data-action="log.set" data-key="sort">${opt("newest", "Newest first", newestFirst ? "newest" : "oldest")}${opt("oldest", "Oldest first", newestFirst ? "newest" : "oldest")}</select></label>
      <label>From<input type="date" data-action="log.set" data-key="from" value="${f.from}"></label>
      <label>To<input type="date" data-action="log.set" data-key="to" value="${f.to}"></label>
      <button type="button" class="cl-btn cl-btn-sm" data-action="log.reset" ${active || d.logSort === "oldest" ? "" : "disabled"}>Reset filters</button>
    </div>` : ""}
    <div class="cl-row log-actions">
      <button type="button" class="cl-btn cl-btn-primary" data-action="log.export" data-format="csv" ${rows.length ? "" : "disabled"}>${svg("download", "sig-icon")} Export CSV</button>
      <button type="button" class="cl-btn" data-action="log.export" data-format="json" ${rows.length ? "" : "disabled"}>${svg("download", "sig-icon")} Export JSON</button>
      <label class="cl-btn log-import" title="Add the entries (and tickers) of a JSON file exported from this app">${svg("upload", "sig-icon")} Import<input type="file" accept=".json,application/json" data-action="log.import" class="cl-sr-only"></label>
      <button type="button" class="cl-btn cl-btn-danger cl-btn-ghost" data-action="log.clear" data-danger ${rows.length ? "" : "disabled"}
        data-confirm="${logIsFiltered(f) ? `Clear the ${rows.length} entries that match the filters?` : symbol ? `Clear the log of ${symbol}?` : "Clear the whole log?"}">Clear</button>
    </div>
    ${rows.length ? html`<p class="log-summary">${logSummary(rows)}</p>
      <p class="cl-muted log-note">Dates are trading days; times are UTC. ${rows.length > shown.length ? `Showing ${shown.length} of ${rows.length}; the export has all of them.` : `${rows.length} entr${rows.length === 1 ? "y" : "ies"}; the export has all of them.`}${entries.length >= LOG_LIMIT ? ` The log is full (${LOG_LIMIT}): the oldest entries are dropped as new ones arrive, so export it now and then.` : ""}</p>
      <ul class="log-list">${shown.map((e) => html`<li class="log-item side-${e.direction || "neutral"}">
        <div class="log-top"><span class="log-when">${e.sessionDate || e.loggedAt.slice(0, 16).replace("T", " ")}</span><strong>${e.symbol}</strong><span class="log-event ev-${e.event}">${EVENT_LABEL[e.event] || e.event}</span></div>
        <div class="log-title">${e.event === "bias" ? `${e.biasFrom} → ${e.biasTo}` : e.title}${e.severity ? html` <span class="imp imp-${e.severity}">${IMPORTANCE[e.severity]}</span>` : ""}</div>
        <small class="cl-muted">${e.detail}${e.initial ? " (already active when the stock was added)" : ""} · price ${money(e.price)}</small>
      </li>`)}</ul>
      ${rows.length > shown.length ? html`<button type="button" class="cl-btn log-more" data-action="log.more">Show ${Math.min(100, rows.length - shown.length)} more</button>` : ""}`
    : html`<div class="cl-empty">${entries.length ? "No log entries match the filters." : "The log is empty. Every time a signal appears or expires for a stock, it is recorded here when its history refreshes."}</div>`}`;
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

/* The rules: how strict the signals are, and how the feed is drawn. */
function ruleSettings(state, html) {
  const confirm = !!(state.prefs && state.prefs.confirmSma), digest = !!state.device.digest;
  return html`<h3 class="cl-section-title sig-head">Signal rules</h3>
    <div class="cl-stack">
      <label class="cl-check"><input type="checkbox" data-action="rules.toggle" data-key="confirmSma" ${confirm ? "checked" : ""}><span>Confirm 20- and 50-day average crosses with a second close</span></label>
      <div class="cl-field-hint">A price that pokes through a moving average and falls back is a false alarm. With this on, the signal waits for a second close across the line: fewer, better signals, one session later. Saved and synced with your data; it applies from the next refresh.</div>
      <label class="cl-check"><input type="checkbox" data-action="rules.toggle" data-key="digest" ${digest ? "checked" : ""}><span>Fold low-importance signals into one row per stock</span></label>
      <div class="cl-field-hint">Keeps the feed short: a stock with two or more Low signals shows one row, which opens the stock's popup. Only changes how this device draws the feed.</div>
    </div>`;
}

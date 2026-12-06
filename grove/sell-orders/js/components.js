/* Components: (data, html) => html`...`. They only look. They never write to the notebook:
   a tap goes to an action, named in data-action. */

/* A trend arrow with its words for screen readers and the tooltip. `trend` comes from targetTrend or dailyTrend. */
const trendArrow = (trend, html) =>
  html`<span class="trend ${trend.cls}" role="img" aria-label="${trend.label}" title="${trend.label}">${svg(trend.icon, "trend-icon")}</span>`;

/* The 52-week meter under the price. Draws nothing when the range is missing or not made of numbers. */
function rangeMeter(price, low52, high52, html) {
  if (!(typeof low52 === "number" && typeof high52 === "number" && high52 > low52)) return "";
  const pct = Math.max(0, Math.min(100, ((price - low52) / (high52 - low52)) * 100));
  const tip = `52W range: $${low52.toFixed(2)} – $${high52.toFixed(2)} (${Math.round(pct)}%)`;
  return html`<div class="range-row" role="img" aria-label="${tip}" title="${tip}">
    <span>${compactPrice(low52)}</span>
    <div class="range-track"><div class="range-marker" style="left: ${pct.toFixed(1)}%"></div></div>
    <span>${compactPrice(high52)}</span></div>`;
}

/* The price and its daily arrow, with the meter under them. */
const priceBox = (quote, html) => html`<div class="price-cell">
  <div class="price-top"><span>$${quote.currentPrice.toFixed(2)}</span>
    ${trendArrow(dailyTrend(quote.dp), html)}</div>
  ${rangeMeter(quote.currentPrice, quote.low52, quote.high52, html)}</div>`;

const toolbarBar = (selectedCount, loading, html) => html`<div class="cl-row" role="toolbar" aria-label="Order actions">
  <button type="button" class="cl-btn cl-btn-icon toolbar-btn" data-action="orders.refresh" aria-label="Refresh quotes" title="Refresh (bypass 24h cache)"
    ${loading ? "disabled" : ""} aria-busy="${String(loading)}">${svg("refresh", "orders-icon")}</button>
  <button type="button" class="cl-btn cl-btn-primary cl-btn-icon toolbar-btn" data-action="order.new" aria-label="Add ticker" title="Add ticker">${svg("plus", "orders-icon")}</button>
  <button type="button" class="cl-btn cl-btn-icon toolbar-btn" data-action="order.buys" aria-label="Show buys of the selected ticker" title="Buys of the selected ticker (select one)"
    ${selectedCount === 1 ? "" : "disabled"}>${svg("list", "orders-icon")}</button>
  <button type="button" class="cl-btn cl-btn-danger cl-btn-icon toolbar-btn" data-action="orders.delete" data-confirm="Delete ${selectedCount} selected order${selectedCount === 1 ? "" : "s"}?" data-danger
    aria-label="Delete selected" title="Delete selected" ${selectedCount ? "" : "disabled"}>${svg("trash", "orders-icon")}</button>
</div>`;

/* The Progress cell: a bar from the stop loss (or entry) to the take profit with the price on it, and one number. */
function progressCell(order, quote, html) {
  const p = progressToTarget(quote.currentPrice, order);
  const toSl = p.side === "sl";
  const dist = toSl ? p.toSl : p.toTp;
  const far = (d) => d >= 100 ? `${(1 + d / 100).toFixed(1)}×` : `${d.toFixed(1)}%`;   // 725% is easier to read as 8.3×
  const word = toSl ? (dist <= 0 ? "Stop hit" : `${far(dist)} to SL`) : (dist <= 0 ? "Target hit" : `${far(dist)} to TP`);
  const cls = toSl ? "is-down" : (dist <= 0 ? "is-up" : "");
  const tip = `Take profit $${order.sellPrice.toFixed(2)}${order.stopPrice ? `, stop loss $${order.stopPrice.toFixed(2)}` : ""}`;
  return html`<div class="prog-cell" title="${tip}">
    <span class="${cls}">${word}</span>
    ${p.pos == null ? "" : html`<div class="prog-track" role="img" aria-label="${tip}"><div class="prog-marker" style="left: ${p.pos.toFixed(1)}%"></div></div>`}
  </div>`;
}

/* The risk-to-reward ratio under the ticker, coloured like the popup's verdict. Nothing without a stop loss. */
function rrChip(order, html) {
  const rr = riskReward(order.entryPrice, order.stopPrice, order.sellPrice);
  if (!rr || rr.ratio == null) return "";
  const tip = `Risk $${rr.risk.toFixed(2)}, reward $${rr.reward.toFixed(2)} per share`;
  return html`<div class="rr-chip ${rrVerdict(rr.ratio).cls}" title="${tip}">R:R 1:${rr.ratio.toFixed(1)}</div>`;
}

/* "×3" next to the ticker when the position was built from several buys. Tap it to see them. */
function buysPill(order, html) {
  const n = lotsOf(order).length;
  if (n < 2) return "";
  return html`<button type="button" class="buys-pill" data-action="order.buys" data-id="${order.id}" aria-label="${n} buys of ${order.symbol}, show them" title="${n} buys">×${n}</button>`;
}

/* One table row. `quote` is undefined while loading, { error: true } when it failed. */
function orderRow(order, quote, isSelected, loading, html) {
  let badge = "", priceCell = html`<span class="cl-muted">${loading ? "Loading…" : "—"}</span>`;
  let progress = html`<span class="cl-muted">—</span>`;

  if (quote && quote.error) {
    priceCell = html`<span class="is-down">Fetch error</span>`;
    progress = html`<span class="cl-muted">N/A</span>`;
  } else if (isValidQuote(quote)) {
    badge = trendArrow(targetTrend(quote.currentPrice, order.sellPrice, quote.dp), html);
    priceCell = priceBox(quote, html);
    progress = progressCell(order, quote, html);
  }

  return html`<tr>
    <td class="chk"><label><input type="checkbox" data-action="order.select" data-id="${order.id}" aria-label="Select ${order.symbol}" ${isSelected ? "checked" : ""}></label></td>
    <td><span class="ticker"><button type="button" class="ticker-link" data-action="order.detail" data-id="${order.id}" aria-label="Details for ${order.symbol}">${order.symbol}</button>${badge}${buysPill(order, html)}</span>${rrChip(order, html)}</td>
    <td>${priceCell}</td>
    <td>${progress}</td>
  </tr>`;
}

const emptyOrders = (html) => html`<div class="cl-empty">No active sell orders. Tap <strong>+</strong> above to add one.</div>`;

const ordersTable = (rows, quotes, selected, loading, html) => {
  const allOn = rows.every((o) => selected.has(o.id));
  return html`<div class="cl-card orders-wrap"><table class="orders-table">
    <thead><tr>
      <th class="chk"><label><input type="checkbox" data-action="order.selectAll" aria-label="Select all" ${allOn ? "checked" : ""}></label></th>
      <th>Ticker</th><th>Price</th><th>Progress</th>
    </tr></thead>
    <tbody>${rows.map((o) => orderRow(o, quotes[o.symbol], selected.has(o.id), loading, html))}</tbody>
  </table></div>`;
};

/* The ladder from the herbarium's Stop Loss & Take Profit lab: take profit on top, entry, stop loss below,
   green and red zones between them, and a marker for the price now. `entry` is the order's own, or the price now. */
function ladderSvg(order, entry, price, html) {
  const tp = order.sellPrice, sl = order.stopPrice || null;
  const lo = Math.min(sl || entry, price), hi = Math.max(tp, price), pad = (hi - lo) * 0.08 || 1;
  const y = (v) => 160 - ((v - (lo - pad)) / (hi - lo + 2 * pad)) * 140;
  const yTp = y(tp), yEn = y(entry), yPx = y(price), ySl = sl ? y(sl) : null;
  const f = (v) => `$${v.toFixed(2)}`;
  return html`<svg viewBox="0 0 360 180" class="ladder" role="img" aria-label="Take profit ${f(tp)}, entry ${f(entry)}${sl ? `, stop loss ${f(sl)}` : ""}, price now ${f(price)}">
    <rect x="0" y="${yTp}" width="360" height="${Math.max(2, yEn - yTp)}" fill="var(--ok-soft)"/>
    ${sl ? html`<rect x="0" y="${yEn}" width="360" height="${Math.max(2, ySl - yEn)}" fill="var(--danger-soft)"/>` : ""}
    <line x1="0" y1="${yTp}" x2="360" y2="${yTp}" stroke="var(--ok)" stroke-width="2" stroke-dasharray="5 3"/>
    <text x="8" y="${yTp - 5}" font-size="11" font-weight="800" fill="var(--ok)">TP ${f(tp)}</text>
    <line x1="0" y1="${yEn}" x2="360" y2="${yEn}" stroke="var(--primary)" stroke-width="2.2"/>
    <text x="8" y="${yEn - 5}" font-size="11" font-weight="800" fill="var(--primary)">Entry ${f(entry)}</text>
    ${sl ? html`<line x1="0" y1="${ySl}" x2="360" y2="${ySl}" stroke="var(--danger)" stroke-width="2" stroke-dasharray="5 3"/>
      <text x="8" y="${ySl + 14}" font-size="11" font-weight="800" fill="var(--danger)">SL ${f(sl)}</text>` : ""}
    <line x1="190" y1="${yPx}" x2="360" y2="${yPx}" stroke="var(--text)" stroke-width="1.5"/>
    <circle cx="190" cy="${yPx}" r="5" fill="var(--text)"/>
    <text x="352" y="${yPx - 6}" font-size="11" font-weight="800" fill="var(--text)" text-anchor="end">Now ${f(price)}</text>
  </svg>`;
}

const statPill = (label, value, sub, cls, html) => html`<div class="stat-pill"><small>${label}</small><strong class="${cls}">${value}</strong><small>${sub || " "}</small></div>`;

/* The popup for one order: risk, reward and ratio per share. Without a saved entry price it measures from the price now. */
/* The stop loss slider: the allowed range, the picked value and, once it differs from the saved stop, Apply. */
function stopAdjuster(order, entry, price, quote, draft, html) {
  const saved = order.stopPrice;
  const r = stopRange(entry, quote && quote.low52, saved);
  const value = draft ?? saved ?? Math.round(entry * 0.95 * 100) / 100;      // picked or typed: may lie outside the slider
  const knob = Math.min(r.max, Math.max(r.min, value));
  const changed = value !== (saved || null);
  const m = (v) => `$${v.toFixed(2)}`;
  const at = (v) => Math.max(0, Math.min(100, ((v - r.min) / (r.max - r.min)) * 100));
  const z = stopZones(entry, order.sellPrice);
  const a = at(z.tight), b = at(z.healthy);
  const bar = `linear-gradient(90deg, var(--danger) 0 ${a}%, var(--warn) ${a}% ${b}%, var(--ok) ${b}% 100%)`;
  const tick = (v, label) => v > r.min && v < r.max ? html`<span class="zone-tick" style="left: ${at(v).toFixed(1)}%">${m(v)}<small>${label}</small></span>` : "";
  const here = price && price >= r.min && price <= r.max ? html`<span class="zone-now" style="left: ${at(price).toFixed(1)}%" title="Price now ${m(price)}"></span>` : "";
  const note = !price ? "" : price < r.min ? `The price now (${m(price)}) is below this whole range, so any stop here would trigger straight away.`
    : value >= price ? `A stop at or above the price now (${m(price)}) would trigger straight away.` : "";
  return html`<div class="stop-adjust">
    <div class="stop-label"><label for="stop-input">Adjust stop loss ($)</label>
      <input id="stop-input" type="number" inputmode="decimal" min="0.01" max="${r.max}" step="0.01" value="${value.toFixed(2)}" data-action="order.draftStop" data-on="change"></div>
    <div class="zone-bar" style="background: ${bar}" aria-hidden="true">${here}</div>
    <input id="stop-slider" type="range" min="${r.min}" max="${r.max}" step="${r.step}" value="${knob}" aria-label="Stop loss slider" data-action="order.draftStop">
    <div class="zone-ticks" aria-hidden="true">${tick(z.tight, "1 : 1")}${tick(z.healthy, "1 : 2")}</div>
    <div class="range-row"><span>${m(r.min)}${r.usesLow52 ? " (52W low)" : ""}</span><span class="stop-spacer"></span><span>${m(r.max)} (entry)</span></div>
    <div class="zone-key"><span class="is-down">Poor, under 1 : 1</span><span class="is-warn">Tight</span><span class="is-up">Healthy, 1 : 2+</span></div>
    ${note ? html`<p class="is-warn verdict">${note}</p>` : ""}
    ${changed ? html`<div class="cl-row cl-mt">
      <button type="button" class="cl-btn cl-btn-primary" data-action="order.applyStop">Apply ${m(value)}</button>
      <button type="button" class="cl-btn cl-btn-ghost" data-action="order.resetStop">Reset</button></div>` : ""}
  </div>`;
}

function orderDetail(order, quote, draft, html) {
  if (!order) return "";
  const price = isValidQuote(quote) ? quote.currentPrice : null;
  const entry = order.entryPrice || price;
  if (!entry) return html`<p class="cl-muted">Waiting for a price to measure from. Edit the order to add an entry price.</p>`;
  if (!(order.sellPrice > entry)) return html`<p class="cl-muted">The take profit is not above the entry. Edit the order to fix it.</p>`;
  const adjuster = stopAdjuster(order, entry, price, quote, draft, html);
  const picked = draft ?? order.stopPrice;                    // what the numbers show: the slider, else the saved stop
  const shown = picked ? { ...order, stopPrice: picked } : order;
  const rr = riskReward(entry, shown.stopPrice, order.sellPrice);
  const verdict = rrVerdict(rr.ratio), m = (v) => `$${v.toFixed(2)}`, pct = (v) => `${v.toFixed(1)}%`;
  const lots = lotsOf(order), cost = averageCost(lots);
  const many = lots.length > 1, from = many ? "your average cost" : "your entry";
  const money = (v) => `$${Math.round(v).toLocaleString("en-US")}`;
  const position = cost && cost.hasShares ? html`<p class="position">${rr.risk == null ? "" : html`At your stop you would lose <strong class="is-down">${money(rr.risk * cost.shares)}</strong>; at`}${rr.risk == null ? " At" : ""} your take profit you would gain <strong class="is-up">${money(rr.reward * cost.shares)}</strong>.</p>` : "";
  return html`${order.entryPrice ? "" : html`<p class="cl-muted">No entry price saved, so this is measured from the price now.</p>`}
    ${price && order.entryPrice ? html`<p class="${price >= entry ? "is-up" : "is-down"} verdict">Now ${m(price)}, ${price >= entry ? "+" : ""}${(((price - entry) / entry) * 100).toFixed(1)}% from ${from}${many ? ` ${m(entry)}` : ""}</p>` : ""}
    ${price ? ladderSvg(shown, entry, price, html) : ""}
    <div class="stat-row">
      ${statPill("Risk", rr.risk == null ? "—" : m(rr.risk), rr.risk == null ? "" : `${pct(rr.riskPct)} / share`, "is-down", html)}
      ${statPill("Reward", m(rr.reward), `${pct(rr.rewardPct)} / share`, "is-up", html)}
      ${statPill("Risk : Reward", rr.ratio == null ? "—" : `1 : ${rr.ratio.toFixed(2)}`, "", "", html)}
    </div>
    <p class="${verdict.cls} verdict">${verdict.label}</p>
    ${position}
    ${adjuster}`;
}

/* The buys popup: every buy of one ticker with its profit or loss at the price now, and the position they add up to.
   Remove is offered when there are several. */
function buysView(order, quote, html) {
  if (!order) return "";
  const price = isValidQuote(quote) ? quote.currentPrice : null;
  const lots = lotsOf(order), cost = averageCost(lots), many = lots.length > 1;
  if (!lots.length) return html`<p class="cl-muted">No buys saved yet. Add the first one.</p>`;
  const money = (v) => `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const summary = cost.hasShares
    ? html`<p class="position">${Number(cost.shares.toFixed(4))} shares, ${money(cost.invested)} invested${price ? html`, worth <strong>${money(price * cost.shares)}</strong> now (<span class="${price >= cost.avg ? "is-up" : "is-down"}">${price >= cost.avg ? "+" : "−"}${money(Math.abs(price - cost.avg) * cost.shares)}</span>)` : ""}.</p>`
    : "";
  return html`<p class="position"><strong>Average cost $${cost.avg.toFixed(2)}</strong>${cost.hasShares ? ", weighted by shares" : many ? ". Give every buy its shares for a weighted average and dollar totals" : ""}.</p>
    ${summary}
    <ul class="lots-list">${lots.map((l, i) => {
      const pl = price ? ((price - l.price) / l.price) * 100 : null;
      return html`<li><span>$${l.price.toFixed(2)}${l.shares ? ` × ${Number(l.shares.toFixed(4))}` : ""}</span>
        ${pl == null ? "" : html`<span class="${pl >= 0 ? "is-up" : "is-down"}">${pl >= 0 ? "+" : ""}${pl.toFixed(1)}%</span>`}
        ${many ? html`<button type="button" class="cl-btn cl-btn-ghost cl-btn-icon lot-remove" data-action="order.removeLot" data-index="${i}" aria-label="Remove the buy at $${l.price.toFixed(2)}">×</button>` : ""}</li>`;
    })}</ul>`;
}

/* The Settings page: the saved key, or the form that takes one. */
function keySettings(device, html) {
  if (device.apiKey && !device.keyEditing) {
    return html`<p class="cl-muted">A Finnhub API key is saved on this device (it is never synced or backed up).</p>
      <div class="cl-row cl-mt">
        <button type="button" class="cl-btn" data-action="key.change">Change API key</button>
        <button type="button" class="cl-btn cl-btn-danger" data-action="key.remove" data-confirm="Remove the saved API key?" data-danger>Remove</button>
      </div>`;
  }
  return html`<form class="cl-stack" data-action="key.save" novalidate>
    <div class="cl-field">
      <label for="finnhub-key">Finnhub API key</label>
      <input id="finnhub-key" name="apikey" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Finnhub API key" value="${device.keyEditing ? device.apiKey : ""}">
      <div class="cl-field-hint">Free at finnhub.io. Without a key, quotes fall back to Yahoo Finance.</div>
    </div>
    <div class="cl-row">
      <button type="submit" class="cl-btn cl-btn-primary">Save</button>
      ${device.apiKey ? html`<button type="button" class="cl-btn cl-btn-ghost" data-action="key.cancel">Cancel</button>` : ""}
    </div>
  </form>`;
}

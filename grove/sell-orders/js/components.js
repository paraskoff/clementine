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

const toolbarButton = (action, label, icon, html, extra = "") =>
  html`<button type="button" class="cl-btn cl-btn-icon toolbar-btn ${extra}" data-action="${action}" aria-label="${label}" title="${label}">${svg(icon, "orders-icon")}</button>`;

const toolbarBar = (selectedCount, loading, html) => html`<div class="cl-row" role="toolbar" aria-label="Order actions">
  <button type="button" class="cl-btn cl-btn-icon toolbar-btn" data-action="orders.refresh" aria-label="Refresh quotes" title="Refresh (bypass 24h cache)"
    ${loading ? "disabled" : ""} aria-busy="${String(loading)}">${svg("refresh", "orders-icon")}</button>
  <button type="button" class="cl-btn cl-btn-primary cl-btn-icon toolbar-btn" data-action="order.new" aria-label="Add ticker" title="Add ticker">${svg("plus", "orders-icon")}</button>
  ${toolbarButton("orders.export", "Export JSON", "export", html)}
  ${toolbarButton("orders.pick", "Import JSON", "import", html)}
  <button type="button" class="cl-btn cl-btn-danger cl-btn-icon toolbar-btn" data-action="orders.delete" data-confirm="Delete ${selectedCount} selected order${selectedCount === 1 ? "" : "s"}?" data-danger
    aria-label="Delete selected" title="Delete selected" ${selectedCount ? "" : "disabled"}>${svg("trash", "orders-icon")}</button>
</div>`;

/* One table row. `quote` is undefined while loading, { error: true } when it failed. */
function orderRow(order, quote, isSelected, loading, html) {
  let badge = "", priceCell = html`<span class="cl-muted">${loading ? "Loading…" : "—"}</span>`;
  let dev = html`<span class="cl-muted">—</span>`, devCls = "";

  if (quote && quote.error) {
    priceCell = html`<span class="is-down">Fetch error</span>`;
    dev = html`<span class="cl-muted">N/A</span>`;
  } else if (isValidQuote(quote)) {
    badge = trendArrow(targetTrend(quote.currentPrice, order.sellPrice, quote.dp), html);
    priceCell = priceBox(quote, html);
    const d = deviationPct(quote.currentPrice, order.sellPrice);
    devCls = d >= -0.05 ? "is-up" : "is-down";
    dev = `${d > 0 ? "+" : ""}${d.toFixed(2)}%`;
  }

  return html`<tr>
    <td class="chk"><label><input type="checkbox" data-action="order.select" data-id="${order.id}" aria-label="Select ${order.symbol}" ${isSelected ? "checked" : ""}></label></td>
    <td><span class="ticker"><button type="button" class="ticker-link" data-action="order.edit" data-id="${order.id}" aria-label="Edit ${order.symbol}">${order.symbol}</button>${badge}</span></td>
    <td>${priceCell}</td>
    <td class="r">$${order.sellPrice.toFixed(2)}</td>
    <td class="r ${devCls}">${dev}</td>
  </tr>`;
}

const emptyOrders = (html) => html`<div class="cl-empty">No active sell orders. Tap <strong>+</strong> above to add one.</div>`;

const ordersTable = (rows, quotes, selected, loading, html) => {
  const allOn = rows.every((o) => selected.has(o.id));
  return html`<div class="cl-card orders-wrap"><table class="orders-table">
    <thead><tr>
      <th class="chk"><label><input type="checkbox" data-action="order.selectAll" aria-label="Select all" ${allOn ? "checked" : ""}></label></th>
      <th>Ticker</th><th>Price</th><th class="r">Sell at</th><th class="r">Dev %</th>
    </tr></thead>
    <tbody>${rows.map((o) => orderRow(o, quotes[o.symbol], selected.has(o.id), loading, html))}</tbody>
  </table></div>`;
};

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

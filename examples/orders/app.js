/* Sell Orders: track how close each stock is to its "sell at" price.
   State:  orders (synced data), quotes + device (device-local: price cache, API key, selection).
   Quotes come from Finnhub (needs a free API key, set in Settings) with a Yahoo Finance fallback. */

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const SYMBOL_RE = /^[A-Z0-9.\-^=]{1,12}$/;

const ICONS = {
  refresh: "M23 4v6h-6M1 20v-6h6M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15",
  plus: "M12 5v14M5 12h14",
  export: "M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12",
  import: "M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4",
  trash: "M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16",
  reached: "M21 12a9 9 0 11-18 0 9 9 0 0118 0zM9 12l2 2 4-4",
  flat: "M5 12h14",
  up: "M12 19V5M5 12l7-7 7 7",
  fastUp: "M7 11l5-5 5 5M7 17l5-5 5 5",
  down: "M12 5v14M5 12l7 7 7-7",
  fastDown: "M7 13l5 5 5-5M7 7l5 5 5-5"
};
const svg = (name, cls) => Clementine.html.raw(`<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`);

/* ---------- pure helpers ---------- */

const isValidQuote = (q) => !!q && !q.error && typeof q.currentPrice === "number";
const deviationPct = (price, sell) => ((price - sell) / sell) * 100;

function normalizeOrders(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((o) => o && typeof o.symbol === "string" && o.symbol.trim() && (typeof o.sellPrice === "number" || typeof o.targetPrice === "number"))
    .map((o) => ({
      id: o.id || Clementine.uid("order"),
      symbol: o.symbol.toUpperCase().trim(),
      sellPrice: Number(o.sellPrice ?? o.targetPrice)
    }))
    .filter((o) => SYMBOL_RE.test(o.symbol) && o.sellPrice > 0);
}

/* Direction and pace of today's move relative to the sell-at target (shown next to the ticker). */
function targetTrend(price, sell, dp) {
  if (Math.abs(deviationPct(price, sell)) <= 0.05) return { label: "Target reached", cls: "is-up", icon: "reached" };
  const abs = Math.abs(dp || 0);
  if (abs < 0.2) return { label: "Flat", cls: "cl-muted", icon: "flat" };
  const toward = (sell > price && dp > 0) || (sell < price && dp < 0);
  const fast = abs >= 1.5;
  const label = `${toward ? "Toward" : "Away"} (${fast ? "fast" : "slow"})`;
  if (toward) return { label, cls: "is-up", icon: fast ? "fastUp" : "up" };
  return { label, cls: "is-down", icon: fast ? "fastDown" : "down" };
}

/* Raw daily change (shown next to the price). */
function dailyTrend(dp) {
  const v = Number(dp || 0), s = `${v >= 0 ? "+" : ""}${v.toFixed(2)}% today`;
  if (v >= 2) return { label: `Surge: ${s}`, cls: "is-up", icon: "fastUp" };
  if (v >= 0.2) return { label: `Uptrend: ${s}`, cls: "is-up", icon: "up" };
  if (v > -0.2) return { label: `Flat: ${s}`, cls: "cl-muted", icon: "flat" };
  if (v > -2) return { label: `Downtrend: ${s}`, cls: "is-down", icon: "down" };
  return { label: `Sharp drop: ${s}`, cls: "is-down", icon: "fastDown" };
}

function compactPrice(v) {
  if (v >= 1000) return `${(v / 1000).toFixed(1)}k`;
  if (v >= 100) return String(Math.round(v));
  return v.toFixed(1);
}

/* Closest to target first; loading and failed quotes last. */
function sortedOrders(state) {
  const dev = (o) => {
    const q = state.quotes[o.symbol];
    return isValidQuote(q) ? Math.abs((q.currentPrice - o.sellPrice) / o.sellPrice) : Infinity;
  };
  return [...state.orders].sort((a, b) => {
    const da = dev(a), db = dev(b);
    return da !== db ? da - db : a.symbol.localeCompare(b.symbol);
  });
}

/* ---------- quote fetching ---------- */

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

/* ---------- file export ---------- */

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

/* ---------- app ---------- */

Clementine.createApp({
  id: "orders",
  name: "Sell Orders",
  shell: { version: "v1.2.0", logo: "S" },

  state: {
    orders: [],                                                  // [{ id, symbol, sellPrice }]
    quotes: {},                                                  // symbol -> quote (device-local cache)
    device: { apiKey: "", keyEditing: false, selected: [], loading: false }
  },

  // "quotes" and "device" stay on this device: never synced, never in backups (the API key is a secret).
  persist: {
    key: "tickers",                                              // the key the original single-file page used
    version: 1,
    ephemeral: ["quotes", "device"],
    // Adopt data saved by the original page: a raw array under "tickers", plus "apiCache" and "finnhubKey".
    migrate(old) {
      const read = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
      const orders = normalizeOrders(Array.isArray(old) ? old : old && old.orders);
      if (!Array.isArray(old)) return { ...old, orders };
      let quotes = {};
      try { quotes = JSON.parse(read("apiCache") || "{}") || {}; } catch (e) { /* ignore */ }
      return { orders, quotes, device: { apiKey: read("finnhubKey") || "", keyEditing: false, selected: [], loading: false } };
    }
  },

  onStart(app) {
    app.state.device.loading = false;                            // a fetch cannot survive a reload
    if (app.state.orders.length) fetchQuotes(app, false);
  },

  render: {
    toolbar({ state, html }) {
      const n = state.device.selected.filter((id) => state.orders.some((o) => o.id === id)).length;
      const btn = (action, label, icon, extra = "") =>
        html`<button type="button" class="cl-btn cl-btn-icon toolbar-btn ${extra}" data-action="${action}" aria-label="${label}" title="${label}">${svg(icon, "orders-icon")}</button>`;
      return html`<div class="cl-row" role="toolbar" aria-label="Order actions">
        <button type="button" class="cl-btn cl-btn-icon toolbar-btn" data-action="orders.refresh" aria-label="Refresh quotes" title="Refresh (bypass 24h cache)"
          ${state.device.loading ? "disabled" : ""} aria-busy="${String(state.device.loading)}">${svg("refresh", "orders-icon")}</button>
        <button type="button" class="cl-btn cl-btn-primary cl-btn-icon toolbar-btn" data-action="order.new" aria-label="Add ticker" title="Add ticker">${svg("plus", "orders-icon")}</button>
        ${btn("orders.export", "Export JSON", "export")}
        ${btn("orders.pick", "Import JSON", "import")}
        <button type="button" class="cl-btn cl-btn-danger cl-btn-icon toolbar-btn" data-action="orders.delete" data-confirm="Delete ${n} selected order${n === 1 ? "" : "s"}?" data-danger
          aria-label="Delete selected" title="Delete selected" ${n ? "" : "disabled"}>${svg("trash", "orders-icon")}</button>
      </div>`;
    },

    list({ state, html }) {
      const rows = sortedOrders(state);
      if (!rows.length) return html`<div class="cl-empty">No active sell orders. Tap <strong>+</strong> above to add one.</div>`;
      const selected = new Set(state.device.selected);
      const allOn = rows.every((o) => selected.has(o.id));

      const rowHtml = (o) => {
        const q = state.quotes[o.symbol];
        let badge = "", priceCell = html`<span class="cl-muted">${state.device.loading ? "Loading…" : "—"}</span>`;
        let dev = html`<span class="cl-muted">—</span>`, devCls = "";

        if (q && q.error) {
          priceCell = html`<span class="is-down">Fetch error</span>`;
          dev = html`<span class="cl-muted">N/A</span>`;
        } else if (isValidQuote(q)) {
          const { currentPrice: price, dp, low52, high52 } = q;
          const tt = targetTrend(price, o.sellPrice, dp);
          badge = html`<span class="trend ${tt.cls}" role="img" aria-label="${tt.label}" title="${tt.label}">${svg(tt.icon, "trend-icon")}</span>`;
          const dt = dailyTrend(dp);
          let range = "";
          if (typeof low52 === "number" && typeof high52 === "number" && high52 > low52) {
            const pct = Math.max(0, Math.min(100, ((price - low52) / (high52 - low52)) * 100));
            const tip = `52W range: $${low52.toFixed(2)} – $${high52.toFixed(2)} (${Math.round(pct)}%)`;
            range = html`<div class="range-row" role="img" aria-label="${tip}" title="${tip}">
              <span>${compactPrice(low52)}</span>
              <div class="range-track"><div class="range-marker" style="left: ${pct.toFixed(1)}%"></div></div>
              <span>${compactPrice(high52)}</span></div>`;
          }
          priceCell = html`<div class="price-cell">
            <div class="price-top"><span>$${price.toFixed(2)}</span>
              <span class="trend ${dt.cls}" role="img" aria-label="${dt.label}" title="${dt.label}">${svg(dt.icon, "trend-icon")}</span></div>
            ${range}</div>`;
          const d = deviationPct(price, o.sellPrice);
          devCls = d >= -0.05 ? "is-up" : "is-down";
          dev = `${d > 0 ? "+" : ""}${d.toFixed(2)}%`;
        }

        return html`<tr>
          <td class="chk"><label><input type="checkbox" data-action="order.select" data-id="${o.id}" aria-label="Select ${o.symbol}" ${selected.has(o.id) ? "checked" : ""}></label></td>
          <td><span class="ticker"><button type="button" class="ticker-link" data-action="order.edit" data-id="${o.id}" aria-label="Edit ${o.symbol}">${o.symbol}</button>${badge}</span></td>
          <td>${priceCell}</td>
          <td class="r">$${o.sellPrice.toFixed(2)}</td>
          <td class="r ${devCls}">${dev}</td>
        </tr>`;
      };

      return html`<div class="cl-card orders-wrap"><table class="orders-table">
        <thead><tr>
          <th class="chk"><label><input type="checkbox" data-action="order.selectAll" aria-label="Select all" ${allOn ? "checked" : ""}></label></th>
          <th>Ticker</th><th>Price</th><th class="r">Sell at</th><th class="r">Dev %</th>
        </tr></thead>
        <tbody>${rows.map(rowHtml)}</tbody>
      </table></div>`;
    }
  },

  actions: {
    "orders.refresh": ({ app }) => fetchQuotes(app, true),

    /* add / edit */
    "order.new": ({ app }) => {
      Clementine.forms.fill(app.$("#order-form"), { id: "", symbol: "", sellPrice: "" });
      app.$("#order-symbol").readOnly = false;
      app.$("#order-modal-title").textContent = "Add Sell Order";
      app.modal.open("order-modal");
    },
    "order.edit": ({ app, state, id }) => {
      const o = state.orders.find((x) => x.id === id);
      if (!o) return;
      Clementine.forms.fill(app.$("#order-form"), { id: o.id, symbol: o.symbol, sellPrice: o.sellPrice });
      app.$("#order-symbol").readOnly = true;                    // the price is what you edit
      app.$("#order-modal-title").textContent = `Edit ${o.symbol}`;
      app.modal.open("order-modal");
    },
    "order.save": ({ app, state, form, formEl, toast }) => {
      const symbol = form.symbol.trim().toUpperCase(), sellPrice = parseFloat(form.sellPrice);
      if (!symbol || !SYMBOL_RE.test(symbol)) return toast("Enter a valid ticker symbol", { tone: "danger" });
      if (!(sellPrice > 0)) return toast("Enter a valid sell-at price above 0", { tone: "danger" });

      const existing = form.id ? state.orders.find((o) => o.id === form.id) : state.orders.find((o) => o.symbol === symbol);
      if (existing) {
        existing.sellPrice = sellPrice;
        toast(form.id ? `Updated ${symbol} to $${sellPrice.toFixed(2)}` : `Updated ${symbol} target to $${sellPrice.toFixed(2)}`);
      } else {
        state.orders.push({ id: Clementine.uid("order"), symbol, sellPrice });
        toast(`Added ${symbol}`);
      }
      app.modal.close("order-modal");
      fetchQuotes(app, false);
    },

    /* selection and delete */
    "order.select": ({ state, id, value }) => {
      const sel = state.device.selected.filter((x) => x !== id);
      if (value) sel.push(id);
      state.device.selected = sel;
    },
    "order.selectAll": ({ state, value }) => { state.device.selected = value ? state.orders.map((o) => o.id) : []; },
    "orders.delete": ({ state, toast }) => {                     // data-confirm already asked
      const ids = new Set(state.device.selected);
      const count = state.orders.filter((o) => ids.has(o.id)).length;
      if (!count) return;
      state.orders = state.orders.filter((o) => !ids.has(o.id));
      state.device.selected = [];
      toast(`Deleted ${count} order${count > 1 ? "s" : ""}`);
    },

    /* export / import */
    "orders.export": ({ state, toast }) => {
      if (!state.orders.length) return toast("No sell orders to export", { tone: "danger" });
      const payload = state.orders.map(({ symbol, sellPrice }) => ({ symbol, sellPrice }));
      saveJson(`sell-orders-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(payload, null, 2));
      toast("Exported sell orders JSON");
    },
    "orders.pick": ({ app }) => app.$("#import-file").click(),
    "orders.import": async ({ app, state, el, toast }) => {
      const file = el.files && el.files[0];
      if (!file) return;
      let items;
      try { items = normalizeOrders(JSON.parse(await file.text())); }
      catch (e) { el.value = ""; return toast("Invalid JSON file", { tone: "danger" }); }
      el.value = "";
      if (!items.length) return toast("No valid entries found in JSON", { tone: "danger" });
      items.forEach((imp) => {
        const existing = state.orders.find((o) => o.symbol === imp.symbol);
        if (existing) existing.sellPrice = imp.sellPrice;
        else state.orders.push(imp);
      });
      toast(`Imported ${items.length} order${items.length > 1 ? "s" : ""}`);
      fetchQuotes(app, false);
    },

    /* Finnhub API key (shown in Settings) */
    "key.save": ({ app, state, form, toast }) => {
      const key = (form.apikey || "").trim();
      if (!key) return toast("Enter a Finnhub API key", { tone: "danger" });
      state.device.apiKey = key;
      state.device.keyEditing = false;
      toast("Finnhub API key saved");
      fetchQuotes(app, true);
    },
    "key.change": ({ state }) => { state.device.keyEditing = true; },
    "key.cancel": ({ state }) => { state.device.keyEditing = false; },
    "key.remove": ({ state, toast }) => { state.device.apiKey = ""; state.device.keyEditing = false; toast("API key removed"); }
  },

  settings: ({ state, html }) => {
    const d = state.device;
    if (d.apiKey && !d.keyEditing) {
      return html`<p class="cl-muted">A Finnhub API key is saved on this device (it is never synced or backed up).</p>
        <div class="cl-row cl-mt">
          <button type="button" class="cl-btn" data-action="key.change">Change API key</button>
          <button type="button" class="cl-btn cl-btn-danger" data-action="key.remove" data-confirm="Remove the saved API key?" data-danger>Remove</button>
        </div>`;
    }
    return html`<form class="cl-stack" data-action="key.save" novalidate>
      <div class="cl-field">
        <label for="finnhub-key">Finnhub API key</label>
        <input id="finnhub-key" name="apikey" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Finnhub API key" value="${d.keyEditing ? d.apiKey : ""}">
        <div class="cl-field-hint">Free at finnhub.io. Without a key, quotes fall back to Yahoo Finance.</div>
      </div>
      <div class="cl-row">
        <button type="submit" class="cl-btn cl-btn-primary">Save</button>
        ${d.apiKey ? html`<button type="button" class="cl-btn cl-btn-ghost" data-action="key.cancel">Cancel</button>` : ""}
      </div>
    </form>`;
  }
});

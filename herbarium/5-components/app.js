/* Clementine Herbarium, guide 5: Components. Your own components: the range meter and the trend arrow and a star
   rating, plus the data-on section for sliders. It is itself a Clementine app; all its state is
   device-local ("ephemeral"). The theme bar, the guide strip and Previous/Next come from herbarium.js. */

const ICONS = {
  flat: "M5 12h14",
  up: "M12 19V5M5 12l7-7 7 7",
  fastUp: "M7 11l5-5 5 5M7 17l5-5 5 5",
  down: "M12 5v14M5 12l7 7 7-7",
  fastDown: "M7 13l5 5 5-5M7 7l5 5 5-5"
};
const svg = (name, cls) => Clementine.html.raw(`<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`);

function compactPrice(v) {
  if (v >= 1000) return `${(v / 1000).toFixed(1)}k`;
  if (v >= 100) return String(Math.round(v));
  return v.toFixed(1);
}

function rangeMeter({ price, low, high }) {
  const html = Clementine.html;
  if (!(high > low)) return html`<span class="cl-muted">No range to show</span>`;      // the guard
  const pct = Math.max(0, Math.min(100, ((price - low) / (high - low)) * 100));          // the maths + clamp
  const tip = `Range: $${low.toFixed(2)} – $${high.toFixed(2)} (${Math.round(pct)}%)`;
  return html`<div class="range-row" role="img" aria-label="${tip}" title="${tip}">
    <span>${compactPrice(low)}</span>
    <div class="range-track"><div class="range-marker" style="left: ${pct.toFixed(1)}%"></div></div>
    <span>${compactPrice(high)}</span>
  </div>`;
}

/* A SPROUT: a component built to travel. Props in, one plain string out, no Clementine and no html pen. It is
   shown in chapter 8 (printed with toString, so what you read is what runs). In Sprouts Nursery `escapeHTML` is
   given to it; here the guide supplies the same helper. */
function escapeHTML(value) {
  return String(value == null ? "" : value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function renderComponent(props) {
  var open = !props.collapsed;
  return `<section class="sprout-panel">
  <button type="button" class="cl-btn cl-btn-sm" data-action="panel.toggle" data-panel="${escapeHTML(props.name)}" aria-expanded="${open}">
    ${open ? "▾" : "▸"} ${escapeHTML(props.title)}
  </button>
  ${open ? `<p class="cl-muted">${escapeHTML(props.body)}</p>` : ""}
</section>`;
}

const SPROUT_PANELS = [
  { name: "vitals", title: "Vitals", body: "Pulse 62, temperature 36.6." },
  { name: "labs", title: "Labs", body: "Everything looks normal." }
];
// the app's job: turn its notebook into props
const sproutProps = (state) => SPROUT_PANELS.map((p) => Object.assign({}, p, { collapsed: !!state.sprout.collapsed[p.name] }));

function dailyTrend(dp) {
  const v = Number(dp || 0), s = `${v >= 0 ? "+" : ""}${v.toFixed(2)}% today`;
  if (v >= 2) return { label: `Surge: ${s}`, cls: "is-up", icon: "fastUp" };
  if (v >= 0.2) return { label: `Uptrend: ${s}`, cls: "is-up", icon: "up" };
  if (v > -0.2) return { label: `Flat: ${s}`, cls: "cl-muted", icon: "flat" };
  if (v > -2) return { label: `Downtrend: ${s}`, cls: "is-down", icon: "down" };
  return { label: `Sharp drop: ${s}`, cls: "is-down", icon: "fastDown" };
}

const STAR = "M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.9L12 17.8 5.8 21.1 7 14.2 2 9.3l6.9-1z";

const TREND_HELPER_CODE = [
  '// one line of path data per icon. "stroke: currentColor" lets it take the text colour',
  'const ICONS = {',
  '  up:   "M12 19V5M5 12l7-7 7 7",',
  '  down: "M12 5v14M5 12l7 7 7-7",',
  '  ...',
  '};',
  'const svg = (name, cls) => Clementine.html.raw(',
  '  `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`);',
  '',
  '// using it, inside render:',
  'const t = dailyTrend(dp);',
  'html`<span class="trend ${t.cls}" role="img" aria-label="${t.label}" title="${t.label}">${svg(t.icon, "trend-icon")}</span>`'
].join("\n");

const RATING_CODE = [
  '// state:    { rating: 3 }',
  '',
  '// render:',
  'html`<div class="stars" role="group" aria-label="Rating">',
  '  ${[1, 2, 3, 4, 5].map((n) => html`',
  '    <button type="button" class="star" data-action="rate" data-n="${n}"',
  '            aria-pressed="${String(n <= state.rating)}" aria-label="${n} star${n > 1 ? "s" : ""}">',
  '      ${starIcon}',
  '    </button>`)}',
  '</div>`',
  '',
  '// actions:',
  '"rate": ({ state, data }) => { state.rating = Number(data.n); }',
  '',
  '/* CSS: the look follows aria-pressed, and the button is a finger-sized 44px */',
  '.star { width: var(--tap); height: var(--tap); color: var(--border-strong); }',
  '.star[aria-pressed="true"] { color: var(--warn); }'
].join("\n");

const fmtDp = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}`;

herbariumApp({
  guide: 5,

  state: {
    meter: { low: 80, high: 160, price: 120 },
    dp: 0.8,
    rating: 3,
    sprout: { collapsed: { vitals: false, labs: true } }
  },
  persist: { ephemeral: ["meter", "dp", "rating", "sprout"] },

  render: {
    "meter-peek"({ html }) {
      return html`<div class="cl-row" style="gap:14px"><b>Today</b>${rangeMeter({ price: 392, low: 310, high: 480 })}</div>`;
    },

    "sprout-code"({ html }) {
      return html`<pre class="kid-code">${renderComponent.toString()}</pre>`;
    },

    "sprout-lab"({ state, html }) {
      return html`<div class="kid-demo"><div class="cl-stack">${sproutProps(state).map((props) => html.raw(renderComponent(props)))}</div></div>`;
    },

    "sprout-props"({ state, html }) {
      return html`<pre class="kid-code">${sproutProps(state).map((p) => "props: " + JSON.stringify(p)).join("\n")}</pre>`;
    },

    "meter-code"({ html }) {
      return html`<pre class="kid-code">${compactPrice.toString()}

${rangeMeter.toString()}</pre>`;
    },

    meter({ state, html }) {
      const { low, high, price } = state.meter, ok = high > low;
      const raw = ok ? ((price - low) / (high - low)) * 100 : 0, pct = Math.max(0, Math.min(100, raw));
      return html`<div class="cl-stack">
        <div class="kid-demo"><div class="cl-row" style="gap:12px"><span class="cl-muted">Real size:</span><div style="width:190px">${rangeMeter({ price, low, high })}</div></div></div>
        <div class="kid-demo kid-zoom"><div class="cl-muted" style="margin-bottom:8px">Zoomed:</div>${rangeMeter({ price, low, high })}</div>
        <pre class="kid-code">${ok
          ? `percent = (${price} - ${low}) / (${high} - ${low}) * 100 = ${raw.toFixed(1)}%` + (raw !== pct ? `\n          clamped to ${pct}%  (the record was broken, the dot stays on the end)` : "")
          : `high (${high}) is not bigger than low (${low}): the guard stops the maths and shows "No range to show" instead of a meter`}</pre>
      </div>`;
    },

    "trend-code"({ html }) {
      return html`<pre class="kid-code">${dailyTrend.toString()}

${TREND_HELPER_CODE}</pre>`;
    },

    trend({ state, html }) {
      const t = dailyTrend(state.dp);
      return html`<div class="kid-demo kid-zoom"><div class="cl-row" style="gap:14px">
        <span class="trend ${t.cls}" role="img" aria-label="${t.label}" title="${t.label}">${svg(t.icon, "trend-icon")}</span>
        <div><b class="${t.cls}">${t.label}</b><div class="cl-muted">icon: <code>${t.icon}</code> · class: <code>${t.cls}</code></div></div>
      </div></div>`;
    },

    rating({ state, html }) {
      const r = state.rating;
      return html`<div class="cl-stack">
        <div class="kid-demo">
          <div class="stars" role="group" aria-label="Rating">
            ${[1, 2, 3, 4, 5].map((n) => html`<button type="button" class="star" data-action="kid.rate" data-n="${n}" aria-pressed="${String(n <= r)}" aria-label="${n} star${n > 1 ? "s" : ""}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR}"/></svg></button>`)}
          </div>
          <div class="cl-muted">You gave ${r} out of 5. Try the Tab and Enter keys too!</div>
        </div>
        <pre class="kid-code">${RATING_CODE}</pre>
      </div>`;
    }
  },

  actions: {
    // the sliders live in body.html, outside every frame, so a redraw never interrupts a drag
    "kid.slide": ({ app, state, data, value }) => {
      const n = Number(value);
      if (data.key === "dp") { state.dp = n / 10; app.$("#o-dp").textContent = fmtDp(n / 10); return; }
      state.meter[data.key] = n;
      app.$("#o-" + data.key).textContent = String(n);
    },
    "kid.rate": ({ state, data }) => { state.rating = Number(data.n); },
    "panel.toggle": ({ state, data }) => { state.sprout.collapsed[data.panel] = !state.sprout.collapsed[data.panel]; }
  },

  onStart(app) {
    // show the sliders' starting numbers
    const m = app.state.meter;
    ["low", "high", "price"].forEach((k) => { const el = app.$("#o-" + k); if (el) el.textContent = String(m[k]); });
    const dp = app.$("#o-dp"); if (dp) dp.textContent = fmtDp(app.state.dp);
  }
});

/* Pure render functions: Monitor view (category-grouped cards + SVG trend charts),
   Reference Rules view, and All Measurements Log view. */

/* Marker shape per lab, so a lab change is visible even without reading the legend. */
const LAB_SHAPES = [["●", "circle"], ["■", "square"], ["▲", "triangle"], ["◆", "diamond"]];

function shapeSvg(kind, x, y, fill) {
  const st = `fill="${fill}" stroke="var(--surface)" stroke-width="1.5"`;
  const f = (n) => n.toFixed(1);
  if (kind === "square") return `<rect x="${f(x - 4.2)}" y="${f(y - 4.2)}" width="8.4" height="8.4" ${st} />`;
  if (kind === "triangle") return `<polygon points="${f(x)},${f(y - 5.6)} ${f(x + 5.2)},${f(y + 4)} ${f(x - 5.2)},${f(y + 4)}" ${st} />`;
  if (kind === "diamond") return `<polygon points="${f(x)},${f(y - 5.6)} ${f(x + 5.2)},${f(y)} ${f(x)},${f(y + 5.6)} ${f(x - 5.2)},${f(y)}" ${st} />`;
  return `<circle cx="${f(x)}" cy="${f(y)}" r="4.5" ${st} />`;
}

/* True when every convertible point has a two-sided optimal range, so "% of optimal range" is meaningful. */
function canShowPct(timeline) {
  const pts = (timeline || []).filter((t) => t.converted);
  return pts.length > 0 && pts.every((t) => t.pct_in_range !== null);
}

/* Trend chart. Points are in the marker's base unit; each lab period gets its own optimal band (that lab's
   rule, converted to the base unit) and each lab its own marker shape. mode "pct" plots the position inside
   the optimal range instead (0% = optimal low, 100% = optimal high). */
function renderSparklineSvg(timeline, html, mode) {
  const all = timeline || [];
  const pts = all.filter((t) => t.converted);
  if (all.length === 0) {
    return html`<div class="cl-muted" style="font-size:0.82rem;">No measurements logged yet.</div>`;
  }
  if (pts.length === 0) {
    return html`<div class="cl-muted" style="font-size:0.82rem;">No reading can be charted: add a reference rule with a conversion factor for ${all[0].unit || "this unit"}.</div>`;
  }

  const pct = mode === "pct" && canShowPct(all);
  const W = 480, H = 110, PAD_X = 28, PAD_Y = 16;
  const yVal = (t) => pct ? t.pct_in_range : t.value_base;

  const nums = pts.map(yVal);
  if (pct) nums.push(0, 100);
  else pts.forEach((t) => {
    const b = t.ref_base;
    if (b) [b.risk_low, b.optimal_low, b.optimal_high, b.risk_high].forEach((n) => { if (n !== null) nums.push(n); });
  });
  let minV = Math.min(...nums);
  let maxV = Math.max(...nums);
  if (minV === maxV) { minV -= 1; maxV += 1; }
  const padRange = (maxV - minV) * 0.14;
  minV -= padRange;
  maxV += padRange;

  const yOf = (v) => PAD_Y + ((maxV - v) / (maxV - minV)) * (H - PAD_Y * 2);
  const clampY = (y) => Math.max(PAD_Y, Math.min(H - PAD_Y, y));
  const xOf = (i) => pts.length === 1
    ? W / 2
    : PAD_X + (i / (pts.length - 1)) * (W - PAD_X * 2);

  const labs = [];
  pts.forEach((t) => { if (!labs.includes(t.lab)) labs.push(t.lab); });
  const shapeOf = (lab) => LAB_SHAPES[labs.indexOf(lab) % LAB_SHAPES.length];

  // Runs of consecutive points that share a rule -> one band each.
  const runs = [];
  pts.forEach((t, i) => {
    const key = t.ref ? t.ref.id : "none";
    const last = runs[runs.length - 1];
    if (last && last.key === key) last.end = i;
    else runs.push({ key, start: i, end: i, t });
  });

  let bandSvg = "";
  runs.forEach((run, ri) => {
    const x0 = ri === 0 ? PAD_X : (xOf(run.start - 1) + xOf(run.start)) / 2;
    const x1 = ri === runs.length - 1 ? W - PAD_X : (xOf(run.end) + xOf(run.end + 1)) / 2;
    const b = pct ? { optimal_low: 0, optimal_high: 100, risk_low: null, risk_high: null } : run.t.ref_base;
    if (!b) return;
    if (ri > 0) bandSvg += `<line x1="${x0.toFixed(1)}" y1="${PAD_Y - 4}" x2="${x0.toFixed(1)}" y2="${H - PAD_Y}" stroke="var(--border)" stroke-dasharray="2 3" />`;
    if (b.optimal_low !== null || b.optimal_high !== null) {
      const y1 = clampY(yOf(b.optimal_high !== null ? b.optimal_high : maxV));
      const y2 = clampY(yOf(b.optimal_low !== null ? b.optimal_low : minV));
      if (y2 > y1) bandSvg += `<rect x="${x0.toFixed(1)}" y="${y1.toFixed(1)}" width="${(x1 - x0).toFixed(1)}" height="${(y2 - y1).toFixed(1)}" fill="var(--ok-soft)" opacity="0.8" />`;
    }
    [b.risk_low, b.risk_high].forEach((r) => {
      if (r === null) return;
      const y = yOf(r);
      if (y < PAD_Y || y > H - PAD_Y) return;
      bandSvg += `<line x1="${x0.toFixed(1)}" y1="${y.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--danger)" stroke-opacity="0.55" stroke-dasharray="4 3" />`;
    });
    const [glyph] = shapeOf(run.t.lab);
    bandSvg += `<text x="${(x0 + 3).toFixed(1)}" y="10" font-size="8.5" fill="var(--text-2)">${Clementine.esc(glyph + " " + run.t.lab)}</text>`;
  });

  const points = pts.map((t, i) => ({ x: xOf(i), y: yOf(yVal(t)), zone: t.zone, date: t.date, val: yVal(t), lab: t.lab }));
  const polyPts = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const dotColor = (z) => z === "optimal" ? "var(--ok)" : z === "borderline" ? "var(--warn)" : (z === "low_risk" || z === "high_risk") ? "var(--danger)" : "var(--primary)";
  const skipped = all.length - pts.length;
  const caption = pct
    ? "Position in each lab's optimal range (0% = optimal low, 100% = optimal high)"
    : `Values in ${pts[0].unit_base || "native unit"}${labs.length > 1 ? " · bands are each lab's own range, converted" : ""}`;

  return html`<div class="bio-chart-wrap">
    <svg class="bio-chart-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Biomarker trend chart">
      ${html.raw(bandSvg)}
      ${points.length > 1 && html`<polyline fill="none" stroke="var(--primary)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" points="${polyPts}" />`}
      ${points.map((p) => html`
        <g>
          ${html.raw(shapeSvg(shapeOf(p.lab)[1], p.x, p.y, dotColor(p.zone)))}
          <text x="${p.x.toFixed(1)}" y="${Math.max(21, p.y - 8).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="600" fill="var(--text)">${pct ? fmtNum(p.val, 0) + "%" : fmtNum(p.val, 2)}</text>
          <text x="${p.x.toFixed(1)}" y="${H - 3}" text-anchor="middle" font-size="9" fill="var(--text-2)">${p.date.slice(2)}</text>
        </g>
      `)}
    </svg>
    <div class="cl-muted bio-chart-caption">${caption}</div>
    ${skipped > 0 && html`<div class="cl-notice is-warn bio-chart-caption">${skipped} reading${skipped > 1 ? "s" : ""} not charted: no conversion factor for ${[...new Set(all.filter((t) => !t.converted).map((t) => t.unit))].join(", ")}. Add a reference rule with a factor to ${all[0].unit_base || "the base unit"}.</div>`}
  </div>`;
}

/* Vertical zone strip for a set of thresholds (as in the reference rule form). Returns an SVG string.
   Zones are derived with evaluateZone, so the picture always matches how readings are classified. */
function zoneStripSvg(t, unit, opts) {
  const o = opts || {};
  const th = {
    risk_low: numOrNull(t && t.risk_low), optimal_low: numOrNull(t && t.optimal_low),
    optimal_high: numOrNull(t && t.optimal_high), risk_high: numOrNull(t && t.risk_high)
  };
  const names = [["risk_low", "risk low"], ["optimal_low", "optimal low"], ["optimal_high", "optimal high"], ["risk_high", "risk high"]];
  const present = names.filter(([k]) => th[k] !== null);
  const W = o.width || 320, H = o.height || 190;
  if (!present.length) {
    return `<svg class="bio-zone-svg" viewBox="0 0 ${W} 40" role="img" aria-label="Zone preview"><text x="${W / 2}" y="24" text-anchor="middle" font-size="12" fill="var(--text-2)">Enter at least one threshold to preview the zones</text></svg>`;
  }
  const vals = present.map(([k]) => th[k]);
  const lo = Math.min(...vals), hi = Math.max(...vals);
  const span = (hi - lo) || Math.abs(hi) || 1;
  const min = lo - span * 0.4, max = hi + span * 0.4;
  const PAD = 10, X0 = 150, BAR = 70;
  const yOf = (v) => PAD + ((max - v) / (max - min)) * (H - PAD * 2);
  const cuts = [...new Set(vals)].sort((a, b) => a - b);
  const edges = [min, ...cuts, max];
  const fills = { optimal: "var(--ok-soft)", borderline: "var(--warn-soft)", low_risk: "var(--danger-soft)", high_risk: "var(--danger-soft)", no_ref: "var(--surface-2)" };
  const zoneText = { optimal: "Optimal", borderline: "Borderline", low_risk: "Low risk", high_risk: "High risk" };
  const fmt = (n) => String(Math.round(n * 1000) / 1000);
  let svg = "";
  for (let i = 0; i < edges.length - 1; i++) {
    const a = edges[i], b = edges[i + 1];
    const zone = evaluateZone((a + b) / 2, th);
    const y1 = yOf(b), y2 = yOf(a);
    svg += `<rect x="${X0}" y="${y1.toFixed(1)}" width="${BAR}" height="${(y2 - y1).toFixed(1)}" fill="${fills[zone]}" />`;
    if (y2 - y1 >= 14) svg += `<text x="${X0 + BAR + 8}" y="${((y1 + y2) / 2 + 4).toFixed(1)}" font-size="11" fill="var(--text-2)">${zoneText[zone] || ""}</text>`;
  }
  svg += `<rect x="${X0}" y="${PAD}" width="${BAR}" height="${H - PAD * 2}" fill="none" stroke="var(--border)" />`;
  // Thresholds that share a value share a line and a label.
  cuts.forEach((c) => {
    const y = yOf(c);
    const label = present.filter(([k]) => th[k] === c).map(([, n]) => n).join(" = ");
    svg += `<line x1="${X0 - 6}" y1="${y.toFixed(1)}" x2="${X0 + BAR}" y2="${y.toFixed(1)}" stroke="var(--text-2)" stroke-dasharray="4 3" />`;
    svg += `<text x="${X0 - 9}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10.5" fill="var(--text)"><tspan fill="var(--text-2)">${Clementine.esc(label)} </tspan><tspan font-weight="700">${Clementine.esc(fmt(c))}</tspan></text>`;
  });
  return `<svg class="bio-zone-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Zone preview${unit ? " in " + Clementine.esc(unit) : ""}">${svg}</svg>`;
}

function renderToolbar(state, html) {
  const tab = state.ui.tab || "monitor";
  return html`<div class="bio-toolbar">
    <div class="bio-nav" role="tablist" aria-label="Views">
      <button type="button" class="bio-tab ${tab === "monitor" ? "is-active" : ""}" data-action="ui.tab" data-tab="monitor" role="tab" aria-selected="${tab === "monitor"}" ${lbl("Monitor (" + state.monitored.length + ")")}>${ic("monitor")}<span class="bio-label">Monitor</span><span class="bio-count">${state.monitored.length}</span></button>
      <button type="button" class="bio-tab ${tab === "refs" ? "is-active" : ""}" data-action="ui.tab" data-tab="refs" role="tab" aria-selected="${tab === "refs"}" ${lbl("References (" + state.refs.length + ")")}>${ic("refs")}<span class="bio-label">References</span><span class="bio-count">${state.refs.length}</span></button>
      <button type="button" class="bio-tab ${tab === "log" ? "is-active" : ""}" data-action="ui.tab" data-tab="log" role="tab" aria-selected="${tab === "log"}" ${lbl("Results (" + state.metrics.length + ")")}>${ic("log")}<span class="bio-label">Results</span><span class="bio-count">${state.metrics.length}</span></button>
    </div>
    <div class="bio-actions" aria-label="Actions">
      ${tab === "monitor" && html`
        <button type="button" class="cl-btn" data-action="monitor.openAdd" ${lbl("Track biomarker")}>${ic("drop")}<span class="bio-label">Track biomarker</span></button>
        <button type="button" class="cl-btn cl-btn-primary" data-action="metric.new" ${lbl("Log result")}>${ic("plus")}<span class="bio-label">Log result</span></button>
      `}
      ${tab === "refs" && html`
        <button type="button" class="cl-btn cl-btn-primary" data-action="ref.new" ${lbl("Add reference rule")}>${ic("plus")}<span class="bio-label">Add reference rule</span></button>
      `}
      ${tab === "log" && html`
        <button type="button" class="cl-btn" data-action="export.viewCsv" ${lbl("Export view as CSV")}>${ic("download")}<span class="bio-label">Export CSV</span></button>
        <button type="button" class="cl-btn cl-btn-primary" data-action="metric.new" ${lbl("Log result")}>${ic("plus")}<span class="bio-label">Log result</span></button>
      `}
    </div>
  </div>`;
}

function renderMarkerCard(card, expanded, html, mode) {
  const latest = card.latest;
  const zm = zoneMeta(card.zone);

  return html`<article class="bio-marker-card" data-marker="${card.marker}">
    <div class="bio-marker-top">
      <div>
        <div class="cl-row" style="gap:8px; flex-wrap:wrap;">
          <span class="bio-marker-name">${card.marker}</span>
          <span class="cl-badge ${zm.badge}">${zm.label}</span>
          ${latest && latest.refSource === "lab" && html`<span class="cl-badge">${latest.lab} rule</span>`}
        </div>
        <div class="cl-muted" style="font-size:0.8rem; margin-top:2px;">
          ${formatRangeSummary(card.activeRef)}
        </div>
      </div>
    </div>

    <div class="bio-marker-result">
      <div class="bio-marker-latest">
        ${latest ? html`
          <div>
            <div class="bio-latest-val">${fmtNum(latest.value)} <span class="bio-unit">${latest.unit}</span>${latest.converted && !sameUnit(latest.unit, latest.unit_base) && html`<span class="cl-muted bio-base-eq"> ≈ ${fmtNum(latest.value_base)} ${latest.unit_base}</span>`}${!latest.converted && html` <span class="cl-badge cl-badge-warn" title="No conversion factor to ${latest.unit_base}">unit?</span>`}</div>
            <div class="cl-muted" style="font-size:0.78rem;">${latest.date} · ${latest.lab}</div>
          </div>
        ` : html`<span class="cl-muted">No results</span>`}
      </div>
      <div class="bio-marker-actions">
        <button type="button" class="cl-btn cl-btn-sm bio-icon-only" data-action="metric.newFor" data-marker="${card.marker}" ${lbl("Log new measurement")}>${ic("plus")}<span class="bio-label">Log</span></button>
        <button type="button" class="cl-btn cl-btn-sm cl-btn-ghost bio-icon-only" data-action="monitor.toggleExpand" data-marker="${card.marker}" aria-expanded="${expanded}" ${lbl(expanded ? "Hide history" : `History (${card.timeline.length})`)}>
          ${ic(expanded ? "up" : "history")}<span class="bio-label">${expanded ? "Hide" : "History"}</span>${!expanded && html`<span class="bio-count">${card.timeline.length}</span>`}
        </button>
        <button type="button" class="cl-btn cl-btn-sm cl-btn-ghost bio-icon-only" data-action="monitor.remove" data-marker="${card.marker}" data-confirm="Remove ${card.marker} from monitor view? (Measurements are kept)" ${lbl("Remove from monitor")}>${ic("close")}<span class="bio-label">Remove</span></button>
      </div>
    </div>

    ${latest && latest.prev_date !== null && html`
      <div class="bio-delta-strip">
        <div>
          <span class="bio-stat-label">Previous (${latest.prev_date})</span>
          <span class="bio-stat-val">${fmtNum(latest.prev_value)} ${latest.unit_base}</span>
        </div>
        <div>
          <span class="bio-stat-label">Change (Δ)</span>
          <span class="bio-stat-val">${fmtSigned(latest.delta_abs)} ${latest.unit_base} (${fmtPct(latest.delta_pct)})</span>
        </div>
        <div>
          <span class="bio-stat-label">Interval</span>
          <span class="bio-stat-val">${latest.days_since_prev} days</span>
        </div>
        <div>
          <span class="bio-stat-label">Velocity / 30d</span>
          <span class="bio-stat-val">${fmtSigned(latest.velocity_per_30d, 3)} ${latest.unit_base}</span>
        </div>
      </div>
    `}

    ${canShowPct(card.timeline) && html`
      <div class="cl-row bio-mode-toggle" role="group" aria-label="Chart mode">
        <button type="button" class="cl-chip ${mode === "pct" ? "" : "is-active"}" data-action="ui.chartMode" data-mode="abs" aria-pressed="${mode !== "pct"}" ${lbl("Absolute")}>${ic("monitor")}<span class="bio-label">Absolute</span></button>
        <button type="button" class="cl-chip ${mode === "pct" ? "is-active" : ""}" data-action="ui.chartMode" data-mode="pct" aria-pressed="${mode === "pct"}" ${lbl("% of optimal range")}>${ic("refs")}<span class="bio-label">% of optimal range</span></button>
      </div>`}
    ${renderSparklineSvg(card.timeline, html, mode)}

    ${expanded && html`
      <div style="overflow-x:auto;">
        <table class="bio-history-table bio-stack-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Lab</th>
              <th class="bio-num">Value</th>
              <th>Zone</th>
              <th class="bio-num">Δ Abs</th>
              <th class="bio-num">Δ %</th>
              <th class="bio-num">Days</th>
              <th class="bio-num">Vel / 30d</th>
              <th>Notes</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${card.timeline.slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).map((row) => {
              const rzm = zoneMeta(row.zone);
              return html`<tr>
                <td data-label="Date">${row.date}</td>
                <td data-label="Lab">${row.lab}</td>
                <td class="bio-num" data-label="Value"><strong>${fmtNum(row.value)}</strong> ${row.unit}${row.converted && !sameUnit(row.unit, row.unit_base) && html` <span class="cl-muted">(≈ ${fmtNum(row.value_base)} ${row.unit_base})</span>`}</td>
                <td data-label="Zone"><span class="cl-badge ${rzm.badge}">${rzm.label}</span></td>
                <td class="bio-num" data-label="Δ Abs">${fmtSigned(row.delta_abs)}</td>
                <td class="bio-num" data-label="Δ %">${fmtPct(row.delta_pct)}</td>
                <td class="bio-num" data-label="Days">${row.days_since_prev ?? "—"}</td>
                <td class="bio-num" data-label="Vel / 30d">${fmtSigned(row.velocity_per_30d, 3)}</td>
                <td data-label="Notes">${row.notes || ""}</td>
                <td class="bio-num" style="white-space:nowrap;">
                  <button type="button" class="cl-btn cl-btn-sm cl-btn-ghost bio-icon-only" data-action="metric.edit" data-id="${row.id}" ${lbl("Edit measurement")}>${ic("edit")}<span class="bio-label">Edit</span></button>
                  <button type="button" class="cl-btn cl-btn-sm cl-btn-ghost bio-icon-only" data-action="metric.delete" data-id="${row.id}" data-confirm="Delete this measurement?" data-danger ${lbl("Delete measurement")}>${ic("trash")}<span class="bio-label">Delete</span></button>
                </td>
              </tr>`;
            })}
          </tbody>
        </table>
      </div>
    `}
  </article>`;
}

function renderMonitorView(state, html) {
  const groups = buildMonitoredGroups(state);
  const zoneFilter = state.ui.zoneFilter || "ALL";

  const q = String(state.ui.monitorSearch || "").trim().toLowerCase();
  const filteredGroups = groups.map((g) => ({
    panel: g.panel,
    items: g.items
      .filter((i) => zoneFilter === "ALL" || i.zone === zoneFilter)
      .filter((i) => !q || i.marker.toLowerCase().includes(q))
  })).filter((g) => g.items.length > 0);

  return html`<div class="cl-stack">
    <div class="cl-field">
      <input type="search" class="cl-input" placeholder="Filter biomarkers by name..." aria-label="Filter biomarkers by name" value="${state.ui.monitorSearch || ""}" data-action="ui.monitorSearch">
    </div>
    <div class="cl-row cl-wrap" style="gap:6px;">
      ${[
        ["ALL", "All zones", "all", ""],
        ["optimal", "Optimal", "dot", "bio-zone-ok"],
        ["borderline", "Borderline", "dot", "bio-zone-warn"],
        ["low_risk", "Low risk", "dot", "bio-zone-danger"],
        ["high_risk", "High risk", "dot", "bio-zone-danger bio-zone-high"]
      ].map(([val, label, icon, tone]) => html`
        <button type="button" class="cl-chip ${tone} ${zoneFilter === val ? "is-active" : ""}" data-action="ui.zoneFilter" data-zone="${val}" aria-pressed="${zoneFilter === val}" ${lbl(label)}>${ic(icon)}<span class="bio-label">${label}</span></button>
      `)}
    </div>

    ${filteredGroups.length === 0 ? html`
      <div class="cl-empty">
        <p>No monitored biomarkers match this view.</p>
        <button type="button" class="cl-btn cl-btn-primary" data-action="monitor.openAdd" ${lbl("Track biomarker")}>${ic("drop")}<span class="bio-label">Track biomarker</span></button>
      </div>
    ` : filteredGroups.map((g) => {
      const collapsed = Boolean(state.ui.collapsedPanels[g.panel]);
      return html`<section class="bio-panel-group">
        <header class="bio-panel-head">
          <h2 class="bio-panel-title">
            <span>${g.panel}</span>
            <span class="cl-badge">${g.items.length}</span>
          </h2>
          <button type="button" class="cl-btn cl-btn-sm cl-btn-ghost" data-action="ui.togglePanel" data-panel="${g.panel}" aria-expanded="${!collapsed}" ${lbl(collapsed ? "Expand " + g.panel : "Collapse " + g.panel)}>
            ${ic(collapsed ? "down" : "up")}<span class="bio-label">${collapsed ? "Expand" : "Collapse"}</span>
          </button>
        </header>
        ${!collapsed && html`
          <div>
            ${g.items.map((card) => renderMarkerCard(card, Boolean(state.ui.expanded[card.marker]), html, state.ui.chartMode))}
          </div>
        `}
      </section>`;
    })}
  </div>`;
}

function renderReferencesView(state, html) {
  const q = String(state.ui.refSearch || "").trim().toLowerCase();
  const refs = state.refs
    .filter((r) => !q || r.marker.toLowerCase().includes(q) || r.lab.toLowerCase().includes(q) || r.panel.toLowerCase().includes(q))
    .slice()
    .sort((a, b) => a.panel.localeCompare(b.panel) || a.marker.localeCompare(b.marker) || a.lab.localeCompare(b.lab) || b.valid_from.localeCompare(a.valid_from));

  return html`<div class="cl-stack">
    <div class="cl-field">
      <input type="search" class="cl-input" placeholder="Filter references by biomarker, lab, or category..." value="${state.ui.refSearch || ""}" data-action="ui.refSearch">
    </div>
    ${refs.length === 0 ? html`
      <div class="cl-empty"><p>No reference rules found.</p></div>
    ` : html`
      <div class="cl-list">
        ${refs.map((r) => {
          const isMonitored = state.monitored.includes(r.marker);
          return html`<div class="cl-item">
            <div class="cl-item-main">
              <div class="cl-item-title">
                <strong>${r.marker}</strong>
                <span class="cl-badge">${r.lab}</span>
                <span class="cl-badge">${r.panel}</span>
                <span class="cl-muted" style="font-size:0.8rem;">from ${r.valid_from}</span>
              </div>
              <div class="cl-item-meta">
                ${formatRangeSummary(r)} (${r.unit}) ${r.notes ? `— ${r.notes}` : ""}
              </div>
              ${!sameUnit(r.unit, refBaseUnit(r)) && html`<div class="cl-item-meta">1 ${r.unit} = ${fmtNum(refToBase(r), 4)} ${refBaseUnit(r)} (chart unit)</div>`}
              <details class="bio-zone-mini"><summary>Zones</summary>${html.raw(zoneStripSvg(r, r.unit, { width: 320, height: 150 }))}</details>
            </div>
            <div class="bio-item-actions">
              ${!isMonitored && html`<button type="button" class="cl-btn cl-btn-sm bio-icon-only" data-action="monitor.quickAdd" data-marker="${r.marker}" ${lbl("Add to monitor")}>${ic("monitor")}<span class="bio-label">Monitor</span></button>`}
              <button type="button" class="cl-btn cl-btn-sm cl-btn-ghost bio-icon-only" data-action="ref.edit" data-id="${r.id}" ${lbl("Edit reference rule")}>${ic("edit")}<span class="bio-label">Edit</span></button>
              <button type="button" class="cl-btn cl-btn-sm cl-btn-ghost bio-icon-only" data-action="ref.delete" data-id="${r.id}" data-confirm="Delete ${r.marker} (${r.lab}) reference rule?" data-danger ${lbl("Delete reference rule")}>${ic("trash")}<span class="bio-label">Delete</span></button>
            </div>
          </div>`;
        })}
      </div>
    `}
  </div>`;
}

function renderLogView(state, html) {
  const rows = [];
  getAllKnownMarkers(state).forEach((m) => {
    buildMarkerTimeline(m, state.metrics, state.refs).forEach((r) => rows.push(r));
  });
  rows.sort((a, b) => b.date.localeCompare(a.date) || a.marker.localeCompare(b.marker));

  const q = String(state.ui.logSearch || "").trim().toLowerCase();
  const search = html`<div class="cl-field">
      <input type="search" class="cl-input" placeholder="Filter results by biomarker name..." aria-label="Filter results by biomarker name" value="${state.ui.logSearch || ""}" data-action="ui.logSearch">
    </div>`;
  const shown = q ? rows.filter((r) => r.marker.toLowerCase().includes(q)) : rows;

  if (rows.length === 0) {
    return html`<div class="cl-empty"><p>No measurements recorded yet.</p></div>`;
  }
  if (shown.length === 0) {
    return html`<div class="cl-stack">${search}<div class="cl-empty"><p>No results match "${state.ui.logSearch}".</p></div></div>`;
  }

  return html`<div class="cl-stack">${search}<div style="overflow-x:auto; background:var(--surface); border:1px solid var(--border); border-radius:var(--r-lg);">
    <table class="bio-history-table bio-stack-table">
      <thead>
        <tr>
          <th>Date</th>
          <th>Biomarker</th>
          <th>Category</th>
          <th>Lab</th>
          <th class="bio-num">Value</th>
          <th>Zone</th>
          <th class="bio-num">Δ Abs</th>
          <th class="bio-num">Vel / 30d</th>
          <th>Notes</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        ${shown.map((r) => {
          const zm = zoneMeta(r.zone);
          return html`<tr>
            <td data-label="Date">${r.date}</td>
            <td data-label="Biomarker"><strong>${r.marker}</strong></td>
            <td data-label="Category">${r.panel}</td>
            <td data-label="Lab">${r.lab}</td>
            <td class="bio-num" data-label="Value">${fmtNum(r.value)} ${r.unit}${r.converted && !sameUnit(r.unit, r.unit_base) && html` <span class="cl-muted">(≈ ${fmtNum(r.value_base)} ${r.unit_base})</span>`}</td>
            <td data-label="Zone"><span class="cl-badge ${zm.badge}">${zm.label}</span></td>
            <td class="bio-num" data-label="Δ Abs">${fmtSigned(r.delta_abs)}</td>
            <td class="bio-num" data-label="Vel / 30d">${fmtSigned(r.velocity_per_30d, 3)}</td>
            <td data-label="Notes">${r.notes || ""}</td>
            <td class="bio-num" style="white-space:nowrap;">
              <button type="button" class="cl-btn cl-btn-sm cl-btn-ghost bio-icon-only" data-action="metric.edit" data-id="${r.id}" ${lbl("Edit measurement")}>${ic("edit")}<span class="bio-label">Edit</span></button>
              <button type="button" class="cl-btn cl-btn-sm cl-btn-ghost bio-icon-only" data-action="metric.delete" data-id="${r.id}" data-confirm="Delete this measurement?" data-danger ${lbl("Delete measurement")}>${ic("trash")}<span class="bio-label">Delete</span></button>
            </td>
          </tr>`;
        })}
      </tbody>
    </table>
  </div></div>`;
}
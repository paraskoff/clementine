/* Pure render functions: Monitor view (category-grouped cards + SVG trend charts),
   Reference Rules view, and All Measurements Log view. */

function renderSparklineSvg(timeline, activeRef, html) {
  if (!timeline || timeline.length === 0) {
    return html`<div class="cl-muted" style="font-size:0.82rem;">No measurements logged yet.</div>`;
  }

  const W = 480, H = 110, PAD_X = 28, PAD_Y = 16;
  const vals = timeline.map((t) => Number(t.value));
  const refBounds = [];
  if (activeRef) {
    [activeRef.risk_low, activeRef.optimal_low, activeRef.optimal_high, activeRef.risk_high].forEach((b) => {
      const n = numOrNull(b);
      if (n !== null) refBounds.push(n);
    });
  }

  const allNums = [...vals, ...refBounds];
  let minV = Math.min(...allNums);
  let maxV = Math.max(...allNums);
  if (minV === maxV) { minV -= 1; maxV += 1; }
  const padRange = (maxV - minV) * 0.14;
  minV -= padRange;
  maxV += padRange;

  const yOf = (v) => PAD_Y + ((maxV - v) / (maxV - minV)) * (H - PAD_Y * 2);
  const xOf = (i) => timeline.length === 1
    ? W / 2
    : PAD_X + (i / (timeline.length - 1)) * (W - PAD_X * 2);

  // Optimal band shading
  let bandSvg = "";
  if (activeRef) {
    const oLow = numOrNull(activeRef.optimal_low);
    const oHigh = numOrNull(activeRef.optimal_high);
    const topVal = oHigh !== null ? oHigh : maxV;
    const botVal = oLow !== null ? oLow : minV;
    if (oLow !== null || oHigh !== null) {
      const y1 = Math.max(PAD_Y, Math.min(H - PAD_Y, yOf(topVal)));
      const y2 = Math.max(PAD_Y, Math.min(H - PAD_Y, yOf(botVal)));
      if (y2 > y1) {
        bandSvg = html`<rect x="${PAD_X}" y="${y1.toFixed(1)}" width="${W - PAD_X * 2}" height="${(y2 - y1).toFixed(1)}" fill="var(--ok-soft)" opacity="0.75" />`;
      }
    }
  }

  const points = timeline.map((t, i) => ({
    x: xOf(i),
    y: yOf(Number(t.value)),
    zone: t.zone,
    date: t.date,
    val: t.value
  }));

  const polyPts = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const dotColor = (z) => z === "optimal" ? "var(--ok)" : z === "borderline" ? "var(--warn)" : (z === "low_risk" || z === "high_risk") ? "var(--danger)" : "var(--primary)";

  return html`<div class="bio-chart-wrap">
    <svg class="bio-chart-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Biomarker trend chart">
      ${bandSvg}
      ${points.length > 1 && html`<polyline fill="none" stroke="var(--primary)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" points="${polyPts}" />`}
      ${points.map((p) => html`
        <g>
          <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.5" fill="${dotColor(p.zone)}" stroke="var(--surface)" stroke-width="1.5" />
          <text x="${p.x.toFixed(1)}" y="${Math.max(11, p.y - 7).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="600" fill="var(--text)">${fmtNum(p.val, 2)}</text>
          <text x="${p.x.toFixed(1)}" y="${H - 3}" text-anchor="middle" font-size="9" fill="var(--text-2)">${p.date.slice(2)}</text>
        </g>
      `)}
    </svg>
  </div>`;
}

function renderToolbar(state, html) {
  const tab = state.ui.tab || "monitor";
  return html`<div class="bio-toolbar">
    <div class="bio-nav" role="tablist" aria-label="Views">
      <button type="button" class="bio-tab ${tab === "monitor" ? "is-active" : ""}" data-action="ui.tab" data-tab="monitor" role="tab" aria-selected="${tab === "monitor"}" ${lbl("Monitor (" + state.monitored.length + ")")}>${ic("monitor")}<span class="bio-label">Monitor</span><span class="bio-count">${state.monitored.length}</span></button>
      <button type="button" class="bio-tab ${tab === "refs" ? "is-active" : ""}" data-action="ui.tab" data-tab="refs" role="tab" aria-selected="${tab === "refs"}" ${lbl("References (" + state.refs.length + ")")}>${ic("refs")}<span class="bio-label">References</span><span class="bio-count">${state.refs.length}</span></button>
      <button type="button" class="bio-tab ${tab === "log" ? "is-active" : ""}" data-action="ui.tab" data-tab="log" role="tab" aria-selected="${tab === "log"}" ${lbl("All checkups (" + state.metrics.length + ")")}>${ic("log")}<span class="bio-label">All checkups</span><span class="bio-count">${state.metrics.length}</span></button>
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

function renderMarkerCard(card, expanded, html) {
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
            <div class="bio-latest-val">${fmtNum(latest.value)} <span class="bio-unit">${latest.unit}</span></div>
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
          <span class="bio-stat-val">${fmtNum(latest.prev_value)} ${latest.unit}</span>
        </div>
        <div>
          <span class="bio-stat-label">Change (Δ)</span>
          <span class="bio-stat-val">${fmtSigned(latest.delta_abs)} (${fmtPct(latest.delta_pct)})</span>
        </div>
        <div>
          <span class="bio-stat-label">Interval</span>
          <span class="bio-stat-val">${latest.days_since_prev} days</span>
        </div>
        <div>
          <span class="bio-stat-label">Velocity / 30d</span>
          <span class="bio-stat-val">${fmtSigned(latest.velocity_per_30d, 3)} ${latest.unit}</span>
        </div>
      </div>
    `}

    ${renderSparklineSvg(card.timeline, card.activeRef, html)}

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
                <td class="bio-num" data-label="Value"><strong>${fmtNum(row.value)}</strong> ${row.unit}</td>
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

  const filteredGroups = groups.map((g) => ({
    panel: g.panel,
    items: zoneFilter === "ALL" ? g.items : g.items.filter((i) => i.zone === zoneFilter)
  })).filter((g) => g.items.length > 0);

  return html`<div class="cl-stack">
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
            ${g.items.map((card) => renderMarkerCard(card, Boolean(state.ui.expanded[card.marker]), html))}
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

  if (rows.length === 0) {
    return html`<div class="cl-empty"><p>No measurements recorded yet.</p></div>`;
  }

  return html`<div style="overflow-x:auto; background:var(--surface); border:1px solid var(--border); border-radius:var(--r-lg);">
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
        ${rows.map((r) => {
          const zm = zoneMeta(r.zone);
          return html`<tr>
            <td data-label="Date">${r.date}</td>
            <td data-label="Biomarker"><strong>${r.marker}</strong></td>
            <td data-label="Category">${r.panel}</td>
            <td data-label="Lab">${r.lab}</td>
            <td class="bio-num" data-label="Value">${fmtNum(r.value)} ${r.unit}</td>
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
  </div>`;
}
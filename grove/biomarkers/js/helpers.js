/* Pure domain helpers: lab-specific date-versioned reference lookup, zone evaluation,
   consecutive checkup deltas & 30-day velocity, category grouping, and CSV export. */

const D = Clementine.dates;

const freshUi = () => ({
  tab: "monitor",        // "monitor" | "refs" | "log"
  expanded: {},          // { [marker]: boolean }
  collapsedPanels: {},   // { [panel]: boolean }
  panelFilter: "ALL",
  zoneFilter: "ALL",
  refSearch: "",
  monitorSearch: "",
  logSearch: "",
  chartMode: "abs"       // "abs" (base unit + lab bands) | "pct" (position in optimal range)
});

function numOrNull(v) {
  if (v === "" || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function fmtNum(v, decimals = 2) {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return Number(v).toFixed(decimals);
}

function fmtSigned(v, decimals = 2) {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  const sign = v > 0 ? "+" : "";
  return sign + Number(v).toFixed(decimals);
}

function fmtPct(v) {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  const pct = v * 100;
  const sign = pct > 0 ? "+" : "";
  return sign + pct.toFixed(1) + "%";
}

/**
 * Date-versioned, lab-specific reference lookup with automatic fallback to lab === "default".
 * Matches (marker, lab, unit) with valid_from <= date (picking the latest valid_from).
 */
function lookupReference(refs, marker, lab, unit, date) {
  const mNorm = String(marker || "").trim().toLowerCase();
  const lNorm = String(lab || "").trim().toLowerCase();
  const uNorm = String(unit || "").trim().toLowerCase();
  const dt = date || "9999-12-31";

  const candidates = (refs || []).filter((r) =>
    String(r.marker || "").trim().toLowerCase() === mNorm &&
    (!uNorm || String(r.unit || "").trim().toLowerCase() === uNorm) &&
    (!r.valid_from || r.valid_from <= dt)
  );

  candidates.sort((a, b) => String(b.valid_from || "").localeCompare(String(a.valid_from || "")));

  const exact = lNorm ? candidates.find((r) => String(r.lab || "").trim().toLowerCase() === lNorm) : null;
  if (exact) return { ref: exact, source: "lab" };

  const fallback = candidates.find((r) => String(r.lab || "").trim().toLowerCase() === "default");
  if (fallback) return { ref: fallback, source: "default" };

  if (candidates.length) return { ref: candidates[0], source: "fallback" };
  return { ref: null, source: "none" };
}

/**
 * Evaluates a numeric value against { risk_low, optimal_low, optimal_high, risk_high }.
 * Returns "optimal" | "borderline" | "low_risk" | "high_risk" | "no_ref".
 */
function evaluateZone(value, ref) {
  if (!ref || value === null || value === undefined || !Number.isFinite(Number(value))) return "no_ref";
  const v = Number(value);
  const rLow = numOrNull(ref.risk_low);
  const oLow = numOrNull(ref.optimal_low);
  const oHigh = numOrNull(ref.optimal_high);
  const rHigh = numOrNull(ref.risk_high);

  if (rLow !== null && v < rLow) return "low_risk";
  if (rHigh !== null && v > rHigh) return "high_risk";
  if (oLow !== null && v < oLow) return "borderline";
  if (oHigh !== null && v > oHigh) return "borderline";
  if (rLow === null && oLow === null && oHigh === null && rHigh === null) return "no_ref";
  return "optimal";
}

function zoneMeta(zone) {
  switch (zone) {
    case "optimal":
      return { label: "Optimal", badge: "cl-badge-ok", tone: "ok" };
    case "borderline":
      return { label: "Borderline", badge: "cl-badge-warn", tone: "warn" };
    case "low_risk":
      return { label: "Low Risk", badge: "cl-badge-danger", tone: "danger" };
    case "high_risk":
      return { label: "High Risk", badge: "cl-badge-danger", tone: "danger" };
    default:
      return { label: "No Ref", badge: "", tone: "muted" };
  }
}

function formatRangeSummary(ref) {
  if (!ref) return "No reference rule";
  const rLow = numOrNull(ref.risk_low);
  const oLow = numOrNull(ref.optimal_low);
  const oHigh = numOrNull(ref.optimal_high);
  const rHigh = numOrNull(ref.risk_high);

  const parts = [];
  if (oLow !== null && oHigh !== null) parts.push(`Optimal ${oLow}–${oHigh}`);
  else if (oLow !== null) parts.push(`Optimal ≥ ${oLow}`);
  else if (oHigh !== null) parts.push(`Optimal ≤ ${oHigh}`);

  if (rLow !== null) parts.push(`Low risk < ${rLow}`);
  if (rHigh !== null) parts.push(`High risk > ${rHigh}`);
  return parts.length ? parts.join(" · ") : "Unbounded";
}

/**
 * Computes enriched View rows for a single biomarker sorted chronologically (oldest -> newest).
 */
function buildMarkerTimeline(marker, metrics, refs) {
  const mNorm = String(marker || "").trim().toLowerCase();
  const rows = (metrics || [])
    .filter((m) => String(m.marker || "").trim().toLowerCase() === mNorm)
    .slice()
    .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));

  const baseUnit = markerBaseUnit(marker, refs, metrics);
  let prev = null; // previous row that could be converted to the base unit

  return rows.map((row) => {
    const { ref, source } = lookupReference(refs, row.marker, row.lab, row.unit, row.date);
    const zone = evaluateZone(row.value, ref);
    const factor = factorFor(row.marker, row.lab, row.unit, row.date, refs, metrics);
    const converted = factor !== null;
    const value_base = converted ? Number(row.value) * factor : null;

    const oLow = ref ? numOrNull(ref.optimal_low) : null;
    const oHigh = ref ? numOrNull(ref.optimal_high) : null;
    const pct_in_range = (oLow !== null && oHigh !== null && oHigh > oLow)
      ? ((Number(row.value) - oLow) / (oHigh - oLow)) * 100
      : null;

    let prev_date = null;
    let prev_value = null;
    let delta_abs = null;
    let delta_pct = null;
    let days_since_prev = null;
    let velocity_per_30d = null;

    if (converted && prev) {
      prev_date = prev.date;
      prev_value = prev.value_base;
      delta_abs = value_base - prev_value;
      delta_pct = prev_value !== 0 ? delta_abs / prev_value : null;
      const diff = D.diffDays(prev.date, row.date);
      days_since_prev = Number.isFinite(diff) ? diff : null;
      velocity_per_30d = (days_since_prev !== null && days_since_prev > 0)
        ? (delta_abs / days_since_prev) * 30
        : null;
    }

    const out = {
      ...row,
      panel: (ref && ref.panel) || "General",
      ref,
      refSource: source,
      zone,
      factor,
      converted,
      unit_base: baseUnit,
      value_base,
      ref_base: ref && converted ? scaleThresholds(ref, factor) : null,
      pct_in_range,
      prev_date,
      prev_value,
      delta_abs,
      delta_pct,
      days_since_prev,
      velocity_per_30d
    };
    if (converted) prev = out;
    return out;
  });
}

function buildMonitoredGroups(state) {
  const monitored = Array.isArray(state.monitored) ? state.monitored : [];
  const groupsMap = new Map();

  monitored.forEach((marker) => {
    const timeline = buildMarkerTimeline(marker, state.metrics, state.refs);
    const latest = timeline.length ? timeline[timeline.length - 1] : null;
    const fallbackLookup = latest ? null : lookupReference(state.refs, marker, "default", "", D.today());
    const panel = (latest && latest.panel) || (fallbackLookup && fallbackLookup.ref && fallbackLookup.ref.panel) || "General";
    const unit = markerBaseUnit(marker, state.refs, state.metrics) || (fallbackLookup && fallbackLookup.ref && fallbackLookup.ref.unit) || "";
    const activeRef = (latest && latest.ref) || (fallbackLookup && fallbackLookup.ref) || null;
    const zone = latest ? latest.zone : "no_ref";

    const card = { marker, panel, unit, activeRef, timeline, latest, zone };
    if (!groupsMap.has(panel)) groupsMap.set(panel, []);
    groupsMap.get(panel).push(card);
  });

  return Array.from(groupsMap.entries()).map(([panel, items]) => ({ panel, items }));
}

function getAllKnownMarkers(state) {
  const set = new Set();
  (state.refs || []).forEach((r) => r.marker && set.add(r.marker.trim()));
  (state.metrics || []).forEach((m) => m.marker && set.add(m.marker.trim()));
  (state.monitored || []).forEach((m) => m && set.add(m.trim()));
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

function getAllKnownLabs(state) {
  const set = new Set(["default"]);
  (state.refs || []).forEach((r) => r.lab && set.add(r.lab.trim()));
  (state.metrics || []).forEach((m) => m.lab && set.add(m.lab.trim()));
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

function getAllKnownPanels(state) {
  const set = new Set(["Lipids", "Metabolic", "Liver", "Kidney", "Inflammation", "Thyroid", "Vitamins", "Iron", "CBC", "General"]);
  (state.refs || []).forEach((r) => r.panel && set.add(r.panel.trim()));
  return Array.from(set);
}

function normalizeState(raw) {
  const o = raw || {};
  const refs = Array.isArray(o.refs) ? o.refs.map((r) => ({
    id: r.id || Clementine.uid("ref"),
    marker: String(r.marker || "").trim(),
    lab: String(r.lab || "default").trim() || "default",
    unit: String(r.unit || "").trim(),
    base_unit: String(r.base_unit || r.unit || "").trim(),
    to_base: refToBase(r),
    updatedAt: Number(r.updatedAt) || 0,
    valid_from: D.parse(r.valid_from) ? r.valid_from : "2020-01-01",
    panel: String(r.panel || "General").trim() || "General",
    risk_low: numOrNull(r.risk_low),
    optimal_low: numOrNull(r.optimal_low),
    optimal_high: numOrNull(r.optimal_high),
    risk_high: numOrNull(r.risk_high),
    notes: String(r.notes || "")
  })).filter((r) => r.marker) : [];

  const metrics = Array.isArray(o.metrics) ? o.metrics.map((m) => ({
    id: m.id || Clementine.uid("m"),
    date: D.parse(m.date) ? m.date : D.today(),
    lab: String(m.lab || "default").trim() || "default",
    marker: String(m.marker || "").trim(),
    value: Number(m.value),
    unit: String(m.unit || "").trim(),
    fasting: Boolean(m.fasting),
    notes: String(m.notes || "")
  })).filter((m) => m.marker && Number.isFinite(m.value)) : [];

  const monitored = Array.isArray(o.monitored)
    ? Array.from(new Set(o.monitored.map((x) => String(x || "").trim()).filter(Boolean)))
    : [];

  const ui = { ...freshUi(), ...(o.ui || {}) };
  return { refs, metrics, monitored, ui };
}

function toCsvRow(cells) {
  return cells.map((c) => {
    if (c === null || c === undefined) return "";
    const s = String(c);
    if (s.includes(",") || s.includes('"') || s.includes("\n")) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }).join(",");
}

function exportViewCsv(state) {
  const header = [
    "date", "lab", "marker", "value", "unit", "value_base", "unit_base", "factor", "fasting", "notes",
    "panel", "zone", "risk_low", "optimal_low", "optimal_high", "risk_high",
    "prev_date", "prev_value", "delta_abs", "delta_pct", "days_since_prev", "velocity_per_30d"
  ];
  const allMarkers = getAllKnownMarkers(state);
  const rows = [toCsvRow(header)];
  allMarkers.forEach((marker) => {
    const timeline = buildMarkerTimeline(marker, state.metrics, state.refs);
    timeline.forEach((t) => {
      const r = t.ref || {};
      rows.push(toCsvRow([
        t.date, t.lab, t.marker, t.value, t.unit, t.value_base ?? "", t.unit_base, t.factor ?? "", t.fasting ? "TRUE" : "FALSE", t.notes,
        t.panel, t.zone,
        r.risk_low ?? "", r.optimal_low ?? "", r.optimal_high ?? "", r.risk_high ?? "",
        t.prev_date ?? "", t.prev_value ?? "",
        t.delta_abs !== null ? t.delta_abs.toFixed(3) : "",
        t.delta_pct !== null ? (t.delta_pct * 100).toFixed(2) + "%" : "",
        t.days_since_prev ?? "",
        t.velocity_per_30d !== null ? t.velocity_per_30d.toFixed(4) : ""
      ]));
    });
  });
  return rows.join("\n");
}
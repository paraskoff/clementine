/* Unit conversion helpers.
   A reference rule carries `unit` (what that lab prints), `base_unit` (what the chart uses for the marker)
   and `to_base` (value_in_base = value_in_unit * to_base). Everything here tolerates refs saved before
   these fields existed (they fall back to base = own unit, factor 1), because data pulled from Google Sheets
   is not normalized on arrival. */

function normUnit(u) {
  return String(u || "").trim().toLowerCase().replace(/[µμ]/g, "u").replace(/\s+/g, "");
}

function sameUnit(a, b) {
  return normUnit(a) === normUnit(b);
}

/* Common conversions used only to pre-fill the factor in the reference form: 1 `from` = `k` `to`. */
const PRESET_FACTORS = [
  { re: /vitamin d|25-?oh|calcidiol/i, from: "ng/mL", to: "nmol/L", k: 2.496 },
  { re: /glucose/i, from: "mg/dL", to: "mmol/L", k: 0.0555 },
  { re: /cholesterol|hdl|ldl/i, from: "mg/dL", to: "mmol/L", k: 0.02586 },
  { re: /triglycerid/i, from: "mg/dL", to: "mmol/L", k: 0.01129 },
  { re: /creatinine/i, from: "mg/dL", to: "umol/L", k: 88.4 },
  { re: /uric/i, from: "mg/dL", to: "umol/L", k: 59.48 },
  { re: /b12|cobalamin/i, from: "pg/mL", to: "pmol/L", k: 0.7378 },
  { re: /ferritin/i, from: "ng/mL", to: "ug/L", k: 1 },
  { re: /hemoglobin|haemoglobin/i, from: "g/dL", to: "g/L", k: 10 },
  { re: /apob|apolipoprotein b/i, from: "mg/dL", to: "g/L", k: 0.01 },
  { re: /crp/i, from: "mg/dL", to: "mg/L", k: 10 },
  { re: /insulin/i, from: "pmol/L", to: "mIU/L", k: 0.1394 }
];

/* Factor to turn `from` into `to` for this marker, or null when unknown. */
function presetFactor(marker, from, to) {
  if (!from || !to) return null;
  if (sameUnit(from, to)) return 1;
  const name = String(marker || "");
  for (const p of PRESET_FACTORS) {
    if (!p.re.test(name)) continue;
    if (sameUnit(from, p.from) && sameUnit(to, p.to)) return p.k;
    if (sameUnit(from, p.to) && sameUnit(to, p.from)) return 1 / p.k;
  }
  return null;
}

function refToBase(ref) {
  const n = Number(ref && ref.to_base);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

function refBaseUnit(ref) {
  const b = String((ref && ref.base_unit) || "").trim();
  return b || String((ref && ref.unit) || "").trim();
}

function markerRefs(marker, refs) {
  const m = String(marker || "").trim().toLowerCase();
  return (refs || []).filter((r) => String(r.marker || "").trim().toLowerCase() === m);
}

/* The unit the chart uses for a marker: base unit of its oldest default-lab rule, else its oldest rule,
   else the unit of its first measurement. */
function markerBaseUnit(marker, refs, metrics) {
  const rs = markerRefs(marker, refs)
    .slice()
    .sort((a, b) => String(a.valid_from || "").localeCompare(String(b.valid_from || "")));
  const def = rs.find((r) => String(r.lab || "").trim().toLowerCase() === "default");
  const pick = def || rs[0];
  if (pick) return refBaseUnit(pick);
  const m = String(marker || "").trim().toLowerCase();
  const first = (metrics || []).find((x) => String(x.marker || "").trim().toLowerCase() === m && x.unit);
  return first ? String(first.unit).trim() : "";
}

/* Factor that converts a reading (marker, lab, unit, date) to the marker's base unit, or null when
   no rule tells us how to convert that unit. */
function factorFor(marker, lab, unit, date, refs, metrics) {
  const base = markerBaseUnit(marker, refs, metrics);
  if (!normUnit(unit) || sameUnit(unit, base)) return 1;
  const hit = lookupReference(refs, marker, lab, unit, date);
  if (hit.ref && sameUnit(hit.ref.unit, unit)) return refToBase(hit.ref);
  const any = markerRefs(marker, refs)
    .filter((r) => sameUnit(r.unit, unit))
    .sort((a, b) => String(b.valid_from || "").localeCompare(String(a.valid_from || "")))[0];
  return any ? refToBase(any) : null;
}

/* Copy of a ref's four thresholds scaled by k (for drawing in the base unit). */
function scaleThresholds(ref, k) {
  const f = (v) => { const n = numOrNull(v); return n === null ? null : n * k; };
  return {
    risk_low: f(ref && ref.risk_low),
    optimal_low: f(ref && ref.optimal_low),
    optimal_high: f(ref && ref.optimal_high),
    risk_high: f(ref && ref.risk_high)
  };
}

/* Modal population helpers (sync datalists and form fields before opening). */

function syncDatalists(app) {
  const state = app.state;
  const markerList = app.$("#known-markers-list");
  if (markerList) {
    markerList.innerHTML = getAllKnownMarkers(state)
      .map((m) => `<option value="${Clementine.esc(m)}"></option>`)
      .join("");
  }
  const labList = app.$("#known-labs-list");
  if (labList) {
    labList.innerHTML = getAllKnownLabs(state)
      .map((l) => `<option value="${Clementine.esc(l)}"></option>`)
      .join("");
  }
  const panelList = app.$("#known-panels-list");
  if (panelList) {
    panelList.innerHTML = getAllKnownPanels(state)
      .map((p) => `<option value="${Clementine.esc(p)}"></option>`)
      .join("");
  }
}

function openMonitorModal(app) {
  syncDatalists(app);
  Clementine.forms.fill(app.$("#monitor-form"), { marker: "" });
  app.modal.open("monitor-modal");
}

function openMetricModal(app, existing, prefillMarker) {
  syncDatalists(app);
  const form = app.$("#metric-form");
  const title = app.$("#metric-modal-title");

  if (existing) {
    title.textContent = "Edit Measurement";
    Clementine.forms.fill(form, {
      id: existing.id,
      date: existing.date,
      lab: existing.lab,
      marker: existing.marker,
      value: existing.value,
      unit: existing.unit,
      fasting: Boolean(existing.fasting),
      notes: existing.notes || ""
    });
  } else {
    title.textContent = "Log Measurement";
    const marker = prefillMarker || "";
    const lookup = marker ? lookupReference(app.state.refs, marker, "default", "", D.today()) : { ref: null };
    const lastLab = app.state.metrics.length ? app.state.metrics[app.state.metrics.length - 1].lab : "Synevo";
    Clementine.forms.fill(form, {
      id: "",
      date: D.today(),
      lab: lastLab,
      marker,
      value: "",
      unit: (lookup.ref && lookup.ref.unit) || "",
      fasting: true,
      notes: ""
    });
  }
  app.modal.open("metric-modal");
}

function openRefModal(app, existing) {
  syncDatalists(app);
  const form = app.$("#ref-form");
  const title = app.$("#ref-modal-title");

  if (existing) {
    title.textContent = "Edit Reference Rule";
    Clementine.forms.fill(form, {
      id: existing.id,
      marker: existing.marker,
      panel: existing.panel,
      lab: existing.lab,
      unit: existing.unit,
      base_unit: refBaseUnit(existing),
      to_base: refToBase(existing),
      valid_from: existing.valid_from,
      risk_low: existing.risk_low ?? "",
      optimal_low: existing.optimal_low ?? "",
      optimal_high: existing.optimal_high ?? "",
      risk_high: existing.risk_high ?? "",
      notes: existing.notes || ""
    });
  } else {
    title.textContent = "New Reference Rule";
    Clementine.forms.fill(form, {
      id: "",
      marker: "",
      panel: "Lipids",
      lab: "default",
      unit: "mmol/L",
      base_unit: "mmol/L",
      to_base: 1,
      valid_from: "2020-01-01",
      risk_low: "",
      optimal_low: "",
      optimal_high: "",
      risk_high: "",
      notes: ""
    });
  }
  ["risk_low", "optimal_low", "optimal_high", "risk_high"].forEach((k) => { form.querySelector(`[name="${k}"]`).disabled = false; });
  const baseInput = form.querySelector('[name="base_unit"]');
  if (baseInput) baseInput.dataset.touched = existing ? "1" : "";
  const factorInput = form.querySelector('[name="to_base"]');
  if (factorInput) factorInput.dataset.touched = existing ? "1" : "";
  refreshRefPreview(app);
  app.modal.open("ref-modal");
}

/* ---- Reference form: live zone preview, conversion note, threshold validation ---- */

const REF_SHAPES = {
  two: { keep: ["risk_low", "optimal_low", "optimal_high", "risk_high"], hint: "Two-sided: too low and too high are both bad. Fill all four (e.g., Vitamin D 20 / 40 / 60 / 100)." },
  lower: { keep: ["optimal_high", "risk_high"], hint: "Lower is better: only high values carry risk. Fill Optimal High and Risk High (e.g., ApoB 70 / 100)." },
  higher: { keep: ["risk_low", "optimal_low"], hint: "Higher is better: only low values carry risk. Fill Risk Low and Optimal Low (e.g., eGFR 60 / 90)." }
};

/* Returns an error message when the thresholds are not in order, else "". */
function validateThresholds(t) {
  const order = [["risk_low", "Risk Low"], ["optimal_low", "Optimal Low"], ["optimal_high", "Optimal High"], ["risk_high", "Risk High"]]
    .map(([k, label]) => ({ label, v: numOrNull(t[k]) }))
    .filter((x) => x.v !== null);
  for (let i = 1; i < order.length; i++) {
    if (order[i].v < order[i - 1].v) return `${order[i].label} (${order[i].v}) must not be below ${order[i - 1].label} (${order[i - 1].v}).`;
  }
  return "";
}

function refreshRefPreview(app) {
  const form = app.$("#ref-form");
  if (!form) return;
  const f = Clementine.formData(form);
  const unit = String(f.unit || "").trim();
  const base = String(f.base_unit || "").trim() || unit;
  const k = Number(f.to_base);
  const factor = Number.isFinite(k) && k > 0 ? k : 1;

  const strip = app.$("#ref-zone-preview");
  if (strip) strip.innerHTML = zoneStripSvg(f, unit, { width: 320, height: 190 });

  const err = validateThresholds(f);
  const errEl = app.$("#ref-zone-error");
  if (errEl) { errEl.hidden = !err; errEl.textContent = err; }

  const note = app.$("#ref-conv-note");
  if (note) {
    const th = scaleThresholds(f, factor);
    const converted = [["risk low", th.risk_low], ["optimal low", th.optimal_low], ["optimal high", th.optimal_high], ["risk high", th.risk_high]]
      .filter(([, v]) => v !== null).map(([n, v]) => `${n} ${Math.round(v * 1000) / 1000}`).join(" · ");
    const others = markerRefs(f.marker, app.state.refs).filter((r) => r.id !== f.id);
    const chartUnit = others.length ? markerBaseUnit(f.marker, app.state.refs.filter((r) => r.id !== f.id), app.state.metrics) : base;
    let text = "";
    if (unit && !sameUnit(unit, base)) {
      text = `1 ${unit} = ${Math.round(factor * 1e6) / 1e6} ${base}.` + (converted ? ` In ${base}: ${converted}.` : "");
    }
    if (others.length && chartUnit && !sameUnit(chartUnit, base)) {
      text += ` Note: this biomarker's other rules chart in ${chartUnit}, so the chart will use ${chartUnit}.`;
    }
    note.textContent = text.trim();
  }
}

/* Chart-unit and factor edits keep the factor pre-filled from the preset table until you type your own. */
function applyPresetFactor(app, formEl) {
  const factorInput = formEl.querySelector('[name="to_base"]');
  if (!factorInput || factorInput.dataset.touched) return;
  const marker = formEl.querySelector('[name="marker"]').value;
  const unit = formEl.querySelector('[name="unit"]').value;
  let baseInput = formEl.querySelector('[name="base_unit"]');
  // Prefill the chart unit from the marker's existing rules, if the user has not typed one.
  if (!baseInput.dataset.touched) {
    const existingBase = markerBaseUnit(marker, app.state.refs, app.state.metrics);
    if (existingBase) baseInput.value = existingBase;
    else if (unit) baseInput.value = unit;
  }
  const p = presetFactor(marker, unit, baseInput.value);
  factorInput.value = p === null ? (sameUnit(unit, baseInput.value) ? 1 : factorInput.value) : Math.round(p * 1e6) / 1e6;
}

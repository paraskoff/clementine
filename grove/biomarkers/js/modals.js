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
      valid_from: "2020-01-01",
      risk_low: "",
      optimal_low: "",
      optimal_high: "",
      risk_high: "",
      notes: ""
    });
  }
  app.modal.open("ref-modal");
}
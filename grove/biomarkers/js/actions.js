/* Actions: the only place state mutates. */

const appActions = {
  "ui.tab": ({ state, data }) => { state.ui.tab = data.tab || "monitor"; },
  "ui.zoneFilter": ({ state, data }) => { state.ui.zoneFilter = data.zone || "ALL"; },
  "ui.chartMode": ({ state, data }) => { state.ui.chartMode = data.mode === "pct" ? "pct" : "abs"; },
  "ui.monitorSearch": ({ state, value }) => { state.ui.monitorSearch = value; },
  "ui.logSearch": ({ state, value }) => { state.ui.logSearch = value; },
  "ui.refSearch": ({ state, value }) => { state.ui.refSearch = value; },
  "ui.togglePanel": ({ state, data }) => {
    const p = data.panel;
    state.ui.collapsedPanels[p] = !state.ui.collapsedPanels[p];
  },

  /* Monitor View Add / Remove */
  "monitor.openAdd": ({ app }) => openMonitorModal(app),
  "monitor.add": ({ app, state, form, formEl, toast }) => {
    if (!Clementine.forms.validate(formEl).ok) return;
    const marker = form.marker.trim();
    if (!marker) return;
    if (state.monitored.some((m) => m.toLowerCase() === marker.toLowerCase())) {
      toast(`${marker} is already on the monitor view`);
      app.modal.close("monitor-modal");
      return;
    }
    state.monitored.push(marker);
    app.modal.close("monitor-modal");
    toast(`Added ${marker} to monitor`);
  },
  "monitor.quickAdd": ({ state, data, toast }) => {
    const marker = (data.marker || "").trim();
    if (marker && !state.monitored.includes(marker)) {
      state.monitored.push(marker);
      toast(`Added ${marker} to monitor`);
    }
  },
  "monitor.remove": ({ state, data, toast }) => {
    const marker = data.marker;
    state.monitored = state.monitored.filter((m) => m !== marker);
    toast(`Removed ${marker} from monitor`);
  },
  "monitor.toggleExpand": ({ state, data }) => {
    const m = data.marker;
    state.ui.expanded[m] = !state.ui.expanded[m];
  },

  /* Measurements CRUD */
  "metric.new": ({ app }) => openMetricModal(app, null, ""),
  "metric.newFor": ({ app, data }) => openMetricModal(app, null, data.marker || ""),
  "metric.edit": ({ app, state, id }) => {
    const item = state.metrics.find((m) => m.id === id);
    if (item) openMetricModal(app, item, "");
  },
  "metric.markerChange": ({ app, value }) => {
    const form = app.$("#metric-form");
    if (!form) return;
    const unitInput = form.querySelector('[name="unit"]');
    if (unitInput && !unitInput.value.trim()) {
      const lookup = lookupReference(app.state.refs, value, form.querySelector('[name="lab"]').value, "", D.today());
      if (lookup.ref && lookup.ref.unit) unitInput.value = lookup.ref.unit;
    }
  },
  "metric.save": ({ app, state, form, formEl, toast }) => {
    if (!Clementine.forms.validate(formEl).ok) return;
    const val = Number(form.value);
    if (!Number.isFinite(val)) {
      toast("Enter a valid numeric value", { tone: "danger" });
      return;
    }
    const entry = {
      date: form.date,
      lab: form.lab.trim() || "default",
      marker: form.marker.trim(),
      value: val,
      unit: form.unit.trim(),
      fasting: Boolean(form.fasting),
      notes: form.notes.trim()
    };

    const existing = form.id && state.metrics.find((m) => m.id === form.id);
    if (existing) {
      Object.assign(existing, entry);
      toast("Measurement updated");
    } else {
      state.metrics.push({ id: Clementine.uid("m"), ...entry });
      // Auto-add to monitor if not yet tracked
      if (!state.monitored.some((m) => m.toLowerCase() === entry.marker.toLowerCase())) {
        state.monitored.push(entry.marker);
      }
      toast("Measurement logged");
    }
    app.modal.close("metric-modal");
  },
  "metric.delete": ({ state, id, toast }) => {
    const idx = state.metrics.findIndex((m) => m.id === id);
    if (idx >= 0) {
      state.metrics.splice(idx, 1);
      toast("Measurement deleted");
    }
  },

  /* Reference Thresholds CRUD */
  "ref.new": ({ app }) => openRefModal(app, null),
  "ref.edit": ({ app, state, id }) => {
    const r = state.refs.find((x) => x.id === id);
    if (r) openRefModal(app, r);
  },
  "ref.preview": ({ app }) => refreshRefPreview(app),
  "ref.unitChange": ({ app, el, formEl }) => {
    if (el.name === "base_unit") el.dataset.touched = el.value.trim() ? "1" : "";
    applyPresetFactor(app, formEl);
    refreshRefPreview(app);
  },
  "ref.factorEdit": ({ app, el }) => { el.dataset.touched = "1"; refreshRefPreview(app); },
  "ref.shape": ({ app, data, formEl }) => {
    const shape = REF_SHAPES[data.shape];
    if (!shape) return;
    ["risk_low", "optimal_low", "optimal_high", "risk_high"].forEach((k) => {
      const input = formEl.querySelector(`[name="${k}"]`);
      const used = shape.keep.includes(k);
      if (!used) input.value = "";
      input.disabled = !used;
    });
    app.$("#ref-shape-hint").textContent = shape.hint;
    refreshRefPreview(app);
  },
  "ref.save": ({ app, state, form, formEl, toast }) => {
    if (!Clementine.forms.validate(formEl).ok) return;
    const problem = validateThresholds(form);
    if (problem) { toast(problem, { tone: "danger" }); return; }
    const k = Number(form.to_base);
    if (form.to_base !== "" && !(Number.isFinite(k) && k > 0)) {
      toast("The conversion factor must be a number above 0", { tone: "danger" });
      return;
    }
    const unit = form.unit.trim();
    const rule = {
      marker: form.marker.trim(),
      panel: form.panel.trim() || "General",
      lab: form.lab.trim() || "default",
      unit,
      base_unit: (form.base_unit || "").trim() || unit,
      to_base: Number.isFinite(k) && k > 0 ? k : 1,
      updatedAt: Date.now(),
      valid_from: form.valid_from || "2020-01-01",
      risk_low: numOrNull(form.risk_low),
      optimal_low: numOrNull(form.optimal_low),
      optimal_high: numOrNull(form.optimal_high),
      risk_high: numOrNull(form.risk_high),
      notes: form.notes.trim()
    };

    const existing = form.id && state.refs.find((r) => r.id === form.id);
    if (existing) {
      Object.assign(existing, rule);
      toast("Reference rule updated");
    } else {
      state.refs.push({ id: Clementine.uid("ref"), ...rule });
      toast("Reference rule added");
    }
    app.modal.close("ref-modal");
  },
  "ref.delete": ({ state, id, toast }) => {
    const idx = state.refs.findIndex((r) => r.id === id);
    if (idx >= 0) {
      state.refs.splice(idx, 1);
      toast("Reference rule deleted");
    }
  },

  /* Export computed View CSV */
  "export.viewCsv": ({ state, toast }) => {
    const csv = exportViewCsv(state);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `biomarkers_view_${D.today()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast("Exported View CSV");
  }
};
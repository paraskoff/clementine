// Run: ./build.sh grove/biomarkers --tests && ./sour/sour.sh --headless out/biomarkers.test.html

function startApp() {
  fakeStorage();
  const app = Clementine.lastApp;
  app.start(mount(""));
  Sour.cleanup(app.destroy);
  Sour.cleanup(Clementine.toast.clear);
  Sour.cleanup(Clementine.modal.closeAll);
  return app;
}

describe("biomarkers: reference lookup & zone evaluation", () => {
  it("performs date-versioned, lab-specific lookup with fallback to default", () => {
    const refs = [
      { id: "1", marker: "HDL-C", lab: "default", unit: "mmol/L", valid_from: "2020-01-01", panel: "Lipids", risk_low: 1.03, optimal_low: 1.55, optimal_high: null, risk_high: null },
      { id: "2", marker: "HDL-C", lab: "Cibalab", unit: "mmol/L", valid_from: "2020-01-01", panel: "Lipids", risk_low: 1.00, optimal_low: 1.45, optimal_high: null, risk_high: null },
      { id: "3", marker: "HDL-C", lab: "Cibalab", unit: "mmol/L", valid_from: "2026-06-01", panel: "Lipids", risk_low: 1.00, optimal_low: 1.60, optimal_high: null, risk_high: null }
    ];

    // Before 2026-06-01 at Cibalab -> uses rule #2 (optimal >= 1.45)
    const r1 = lookupReference(refs, "HDL-C", "Cibalab", "mmol/L", "2026-05-20");
    expect(r1.source).toBe("lab");
    expect(r1.ref.id).toBe("2");
    expect(evaluateZone(1.50, r1.ref)).toBe("optimal");

    // On/after 2026-06-01 at Cibalab -> uses rule #3 (optimal >= 1.60)
    const r2 = lookupReference(refs, "HDL-C", "Cibalab", "mmol/L", "2026-07-01");
    expect(r2.ref.id).toBe("3");
    expect(evaluateZone(1.50, r2.ref)).toBe("borderline");

    // Unknown lab falls back to "default" (rule #1)
    const r3 = lookupReference(refs, "HDL-C", "Ramus", "mmol/L", "2026-05-20");
    expect(r3.source).toBe("default");
    expect(r3.ref.id).toBe("1");
    expect(evaluateZone(0.95, r3.ref)).toBe("low_risk");
  });

  it("computes prev_date, prev_value, delta_abs, delta_pct, days_since_prev, and velocity_per_30d", () => {
    const timeline = buildMarkerTimeline("HDL-C", DEFAULT_METRICS, DEFAULT_REFS);
    expect(timeline).toHaveLength(2);

    expect(timeline[0].prev_date).toBeNull();
    expect(timeline[0].zone).toBe("borderline"); // 1.25 vs Synevo [1.03, 1.55]

    expect(timeline[1].prev_date).toBe("2025-11-14");
    expect(timeline[1].prev_value).toBe(1.25);
    expect(timeline[1].delta_abs).toBeCloseTo(0.25, 4);
    expect(timeline[1].delta_pct).toBeCloseTo(0.20, 4);
    expect(timeline[1].days_since_prev).toBe(187);
    expect(timeline[1].velocity_per_30d).toBeCloseTo((0.25 / 187) * 30, 5);
    expect(timeline[1].zone).toBe("optimal"); // 1.50 >= 1.45 Cibalab optimal_low
  });
});

describe("biomarkers: unit conversion across labs", () => {
  const refs = [
    { id: "a", marker: "Vitamin D (25-OH)", lab: "AmeriMed", unit: "ng/mL", base_unit: "ng/mL", to_base: 1, valid_from: "2020-01-01", panel: "Vitamins", risk_low: 20, optimal_low: 30, optimal_high: 60, risk_high: 100 },
    { id: "c", marker: "Vitamin D (25-OH)", lab: "Cibalab", unit: "nmol/L", base_unit: "ng/mL", to_base: 0.4006, valid_from: "2020-01-01", panel: "Vitamins", risk_low: 50, optimal_low: 75, optimal_high: 150, risk_high: 250 }
  ];
  const metrics = [
    { id: "1", date: "2026-01-10", lab: "AmeriMed", marker: "Vitamin D (25-OH)", value: 48.81, unit: "ng/mL" },
    { id: "2", date: "2026-04-10", lab: "Cibalab", marker: "Vitamin D (25-OH)", value: 86, unit: "nmol/L" },
    { id: "3", date: "2026-05-10", lab: "Cibalab", marker: "Vitamin D (25-OH)", value: 20, unit: "mg/dL" }
  ];

  it("converts each reading to the chart unit and computes deltas on converted values", () => {
    const t = buildMarkerTimeline("Vitamin D (25-OH)", metrics, refs);
    expect(t[0].value_base).toBeCloseTo(48.81, 4);
    expect(t[1].value_base).toBeCloseTo(86 * 0.4006, 4);
    expect(t[1].unit_base).toBe("ng/mL");
    expect(t[1].delta_abs).toBeCloseTo(86 * 0.4006 - 48.81, 4);
    expect(t[1].zone).toBe("optimal");              // 86 nmol/L is inside Cibalab's 75-150
    expect(t[1].ref_base.optimal_low).toBeCloseTo(75 * 0.4006, 4);
  });

  it("leaves readings with an unknown unit out of the series instead of mixing them in", () => {
    const t = buildMarkerTimeline("Vitamin D (25-OH)", metrics, refs);
    expect(t[2].converted).toBe(false);
    expect(t[2].value_base).toBeNull();
    expect(t[2].delta_abs).toBeNull();
  });

  it("treats refs saved before the fields existed as factor 1 in their own unit", () => {
    const legacy = [{ id: "l", marker: "HDL-C", lab: "default", unit: "mmol/L", valid_from: "2020-01-01", optimal_low: 1.5 }];
    expect(refToBase(legacy[0])).toBe(1);
    expect(refBaseUnit(legacy[0])).toBe("mmol/L");
    expect(factorFor("HDL-C", "X", "mmol/L", "2026-01-01", legacy, [])).toBe(1);
  });

  it("normalizeState fills defaults for old refs and keeps new fields", () => {
    const n = normalizeState({ refs: [
      { id: "old", marker: "A", unit: "mg/dL" },
      { id: "new", marker: "B", unit: "nmol/L", base_unit: "ng/mL", to_base: 0.4006, updatedAt: 5 }
    ] });
    expect(n.refs[0].base_unit).toBe("mg/dL");
    expect(n.refs[0].to_base).toBe(1);
    expect(n.refs[1].base_unit).toBe("ng/mL");
    expect(n.refs[1].to_base).toBe(0.4006);
    expect(n.refs[1].updatedAt).toBe(5);
  });

  it("offers preset factors in either direction", () => {
    expect(presetFactor("Vitamin D (25-OH)", "ng/mL", "nmol/L")).toBeCloseTo(2.496, 3);
    expect(presetFactor("Vitamin D (25-OH)", "nmol/L", "ng/mL")).toBeCloseTo(1 / 2.496, 4);
    expect(presetFactor("Mystery", "a", "b")).toBeNull();
  });

  it("validates threshold order", () => {
    expect(validateThresholds({ risk_low: 20, optimal_low: 40, optimal_high: 60, risk_high: 100 })).toBe("");
    expect(validateThresholds({ optimal_high: 60, risk_high: 50 })).not.toBe("");
    expect(validateThresholds({ risk_low: 40, optimal_low: 40 })).toBe("");
  });

  it("draws the zone strip from the thresholds", () => {
    expect(zoneStripSvg({ optimal_high: 70, risk_high: 100 }, "mg/dL")).toContain("High risk");
    expect(zoneStripSvg({}, "")).toContain("Enter at least one threshold");
  });
});

describe("biomarkers: UI & actions", () => {
  it("groups monitored biomarkers by category and adds/removes markers", async () => {
    const app = startApp();
    await tick();

    const panels = app.$$(".bio-panel-title span:first-child").map((el) => el.textContent);
    expect(panels).toEqual(["Lipids", "Metabolic", "Vitamins"]);

    // Remove Triglycerides from monitor view
    click(app.$('[data-action="monitor.remove"][data-marker="Triglycerides"]'));
    await tick();
    click(Sour.$$("button").filter((b) => /^(delete|remove|ok)$/i.test(b.textContent.trim())).pop());   // the confirm dialog's button
    await tick();
    expect(app.state.monitored).not.toContain("Triglycerides");

    // Add Triglycerides back via modal
    click(app.$('[data-action="monitor.openAdd"]'));
    type(app.$("#mon-marker"), "Triglycerides");
    submit(app.$("#monitor-form"));
    await tick();
    expect(app.state.monitored).toContain("Triglycerides");
  });

  it("logs a new measurement and updates the biomarker card", async () => {
    const app = startApp();
    await tick();

    click(app.$('[data-action="metric.newFor"][data-marker="HDL-C"]'));
    app.$("#m-date").value = "2026-11-20";
    app.$("#m-lab").value = "Synevo";
    app.$("#m-value").value = "1.65";
    submit(app.$("#metric-form"));
    await tick();

    const hdlTimeline = buildMarkerTimeline("HDL-C", app.state.metrics, app.state.refs);
    expect(hdlTimeline).toHaveLength(3);
    expect(hdlTimeline[2].zone).toBe("optimal");
    expect(hdlTimeline[2].prev_value).toBe(1.50);
  });

  it("pairs an icon with a text label on every control, each with an accessible name", async () => {
    const app = startApp();
    await tick();
    const controls = app.$$("button[data-action]").filter((b) => !b.closest("[data-shell]"));
    expect(controls.length).toBeGreaterThan(5);
    controls.forEach((b) => {
      expect(b.querySelector("svg.cl-icon")).toBeTruthy();
      if (!b.classList.contains("bio-icon-only")) expect(b.textContent.replace(/[0-9]+/g, "").trim()).not.toBe("");
      expect(b.getAttribute("aria-label")).toBeTruthy();
      expect(b.getAttribute("title")).toBe(b.getAttribute("aria-label"));
    });
  });

  it("saves a rule with a conversion factor and previews zones in the form", async () => {
    const app = startApp();
    await tick();
    click(app.$('[data-action="ui.tab"][data-tab="refs"]'));
    await tick();
    click(app.$('[data-action="ref.new"]'));
    await tick();
    const form = app.$("#ref-form");
    form.querySelector('[name="marker"]').value = "Vitamin D (25-OH)";
    form.querySelector('[name="lab"]').value = "AmeriMed";
    form.querySelector('[name="unit"]').value = "ng/mL";
    form.querySelector('[name="base_unit"]').value = "nmol/L";
    type(form.querySelector('[name="to_base"]'), "2.496");
    type(form.querySelector('[name="optimal_low"]'), "30");
    type(form.querySelector('[name="optimal_high"]'), "60");
    expect(app.$("#ref-zone-preview").innerHTML).toContain("Optimal");
    expect(app.$("#ref-conv-note").textContent).toContain("1 ng/mL = 2.496 nmol/L");
    submit(form);
    await tick();
    const saved = app.state.refs.find((r) => r.lab === "AmeriMed");
    expect(saved.to_base).toBe(2.496);
    expect(saved.base_unit).toBe("nmol/L");
    expect(saved.updatedAt).toBeGreaterThan(0);
  });

  it("filters the monitor cards and the checkup log by biomarker name", async () => {
    const app = startApp();
    await tick();
    expect(app.$$(".bio-marker-card").length).toBe(5);
    type(app.$('[data-action="ui.monitorSearch"]'), "vitamin");
    await tick();
    expect(app.$$(".bio-marker-card").map((c) => c.dataset.marker)).toEqual(["Vitamin D (25-OH)"]);

    click(app.$('[data-action="ui.tab"][data-tab="log"]'));
    await tick();
    expect(app.$$("tbody tr").length).toBe(10);
    type(app.$('[data-action="ui.logSearch"]'), "hdl");
    await tick();
    expect(app.$$("tbody tr").length).toBe(2);
  });

  it("offers Google Sheets sync", async () => {
    const app = startApp();
    await tick();
    expect(app.sync.configured()).toBe(false);
    app.sync.configure({ provider: "gsheets", config: { url: "https://script.google.com/macros/s/x/exec", token: "SECRET" }, auto: false });
    expect(app.sync.configured()).toBe(true);
    expect(app.sync.provider()).toBe("gsheets");
    expect(app.sync.config().token).toBe("SECRET");
  });
});

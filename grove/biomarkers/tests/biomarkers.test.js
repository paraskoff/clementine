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

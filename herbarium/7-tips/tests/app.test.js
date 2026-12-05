// Run:  ./build.sh herbarium/7-tips --tests && ./sour/sour.sh --headless out/herbarium-7-tips.test.html
function start() {
  fakeStorage();                                   // never touch the real localStorage
  const app = Clementine.lastApp;
  app.start(mount(""));
  Sour.cleanup(app.destroy);
  return app;
}
const cards = (app) => app.$$('[data-region="tips"] .cl-card');

describe("Herbarium 7: Tips", () => {
  it("renders every tip, with a not-this/this pair where there is one", () => {
    const app = start();
    expect(cards(app).length).toBe(22);
    expect(app.$$('[data-region="tips"] .tip-pair').length).toBe(9);
  });

  it("the topic filter shows only that topic", async () => {
    const app = start();
    const counts = { screen: 9, state: 6, build: 7 };
    for (const k of Object.keys(counts)) {
      click(app.$(`[data-action="kid.tipcat"][data-name="${k}"]`)); await tick();
      expect(cards(app).length).toBe(counts[k]);
      expect(app.$(`[data-action="kid.tipcat"][data-name="${k}"]`).getAttribute("aria-pressed")).toBe("true");
    }
    click(app.$('[data-action="kid.tipcat"][data-name="all"]')); await tick();
    expect(cards(app).length).toBe(22);
  });

  it("has the three new tips: thing.verb, helpers and split files, and components without writes", () => {
    const app = start();
    const titles = app.$$('[data-region="tips"] h3').map((h) => h.textContent);
    ["Name actions thing.verb", "Helpers above createApp, or split the files", "Keep components free of notebook writes"].forEach((t) => expect(titles).toContain(t));
    expect(app.$(".herbarium-welcome").textContent).toContain("Twenty-two tips");
    expect(app.root.textContent).not.toMatch(/fifteen/i);
  });

  it("keeps only the general tips (the moved tips are in other guides)", () => {
    const app = start();
    const text = app.$('[data-region="tips"]').textContent;
    expect(text).not.toContain("data-confirm");
    expect(text).not.toContain("Never alert()");
    expect(text).not.toContain("This guide's sliders");
    expect(text).toContain("Migrate only runs");
  });

  it("the search tip says why typing differs from dragging, and tips that repeat Basics point to Basics", () => {
    const app = start();
    const text = app.$('[data-region="tips"]').textContent;
    expect(text).toContain("sliders live outside frames");
    expect((text.match(/\bBasics\b/g) || []).length).toBeGreaterThan(2);
  });

  it("never says widget and never shows an emoji in a tip title", () => {
    const app = start();
    expect(app.root.textContent.toLowerCase()).not.toContain("widget");
    expect(app.$$('[data-region="tips"] h3').some((h) => /[\u{1F300}-\u{1FAFF}]/u.test(h.textContent))).toBe(false);
  });

  it("says ephemeral keys are still saved on the device, and that a slider needs data-on to fire while dragging", () => {
    const app = start();
    const text = app.root.textContent;
    expect(text).toContain("still saved on this device as plain text");
    expect(text).toContain('data-on="input" is different');
  });

  it("shows the shared welcome box and ends with the standard closing sections in order", () => {
    const app = start();
    expect(app.$(".herbarium-welcome")).not.toBe(null);
    const heads = app.$$("h2.kid-h2").map((h) => h.textContent);
    expect(heads.slice(0, 2).map((t) => t.replace(/\D/g, ""))).toEqual(["1", "2"]);
    expect(heads.slice(2).map((t) => t.slice(0, 2))).toEqual(["🆘", "🧠"]);
  });

  it("has the Herbarium header strip and links to the neighbouring guides", () => {
    const app = start();
    expect(app.$('.herbarium-nav [aria-current="page"]').textContent).toContain("7");
    expect(app.$$(".herbarium-nav ol a").length).toBe(7);
    const hrefs = app.$$(".herbarium-foot a").map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(["herbarium-6-sync.html", "index.html"]);
  });
});

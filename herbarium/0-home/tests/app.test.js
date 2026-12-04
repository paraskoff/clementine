// Run:  ./build.sh herbarium/0-home --tests && ./sour/sour.sh --headless out/herbarium-0-home.test.html
function start() {
  fakeStorage();
  const app = Clementine.lastApp;
  app.start(mount(""));
  Sour.cleanup(app.destroy);
  return app;
}

describe("Herbarium 0: Home", () => {
  it("shows the seven guides in order, linking to the right pages", () => {
    const app = start();
    const hrefs = app.$$('[data-region="path"] a.cl-btn-primary').map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(["herbarium-1-basics.html", "herbarium-2-looks.html", "herbarium-3-bigger-apps.html", "herbarium-4-tests.html", "herbarium-5-components.html", "herbarium-6-sync.html", "herbarium-7-tips.html"]);
  });

  it("starts as a Seed and grows when guides are ticked", async () => {
    const app = start();
    expect(app.$('[data-region="progress"]').textContent).toContain("Seed");
    click(app.$('[data-action="kid.done"][data-id="basics"]')); await tick();
    expect(app.$('[data-region="progress"]').textContent).toContain("Seedling");
    expect(app.$(".guide.is-done")).toBeTruthy();
    GUIDES.forEach((g) => { app.state.done[g.id] = true; });
    await tick();
    expect(app.$('[data-region="progress"]').textContent).toContain("Clementine Master");
    expect(app.$(".meter > i").style.width).toBe("100%");
  });

  it("remembers what you finished after a restart", async () => {
    const app = start();
    click(app.$('[data-action="kid.done"][data-id="looks"]')); await tick();
    app.destroy();
    app.start(mount(""));
    expect(app.state.done.looks).toBe(true);
  });

  it("the goal chooser recommends a guide", async () => {
    const app = start();
    click(app.$('[data-action="kid.goal"][data-name="share"]')); await tick();
    expect(app.$('[data-region="goals"] a').getAttribute("href")).toBe("herbarium-6-sync.html");
    expect(app.$$(".guide.is-rec").length).toBe(1);
  });

  it("shows the Clementine family and how a piece travels from idea to app", () => {
    const app = start();
    const names = app.$$(".family > b").map((b) => b.textContent);
    expect(names).toEqual(["Clementine", "Sour Clementine", "Clementine Herbarium", "Sprouts Nursery", "Sprouts", "Florets", "Grove", "Crate"]);
    expect(app.$$(".family-logo").length).toBe(8);
    expect(app.$$(".family-logo").every((i) => i.getAttribute("src").indexOf("data:image/svg") === 0 || i.getAttribute("src").indexOf("florets/") >= 0)).toBe(true);
    const text = app.root.textContent;
    expect(text).toContain("From a small piece to a finished app");
    expect(text).toContain("Prototype, export, wire in, test.");
    expect(text).not.toContain("Clementine Nursery");
  });

  it("says how the family pieces fit: core is packed into every build", () => {
    const app = start();
    expect(app.root.textContent).toContain("is packed into your one HTML file");
  });

  it("the sprout goal points at the Components guide", async () => {
    const app = start();
    click(app.$('[data-action="kid.goal"][data-name="sprout"]')); await tick();
    expect(app.$('[data-region="goals"] a').getAttribute("href")).toBe("herbarium-5-components.html");
  });

  it("the glossary knows ctx.data, props and sprouts", () => {
    const words = GLOSSARY.map((g) => g[0]);
    ["ctx.data", "data-* tag", "props", "sprout", "Sprouts Nursery"].forEach((w) => expect(words).toContain(w));
  });

  it("the glossary searches words and keeps the cursor in the box", async () => {
    const app = start();
    const all = app.$$(".gloss").length;
    expect(all).toBe(GLOSSARY.length);
    app.$("#gloss-q").focus();
    type(app.$("#gloss-q"), "gist"); await tick();
    expect(app.$$(".gloss").length).toBeLessThan(all);
    expect(app.$(".gloss").textContent).toContain("gist");
    expect(document.activeElement.id).toBe("gloss-q");
    type(app.$("#gloss-q"), "zzzzz"); await tick();
    expect(app.$(".cl-empty")).toBeTruthy();
  });

  it("every glossary entry points at a real guide", () => {
    GLOSSARY.forEach(([, , g]) => expect(GUIDE_BY_ID[g]).toBeDefined());
  });

  it("the progress title grows with the number of finished guides", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((n) => TITLES[stageOf(n)][0])).toEqual(
      ["Seed", "Seedling", "Seedling", "Sapling", "Sapling", "Tree", "Tree", "Clementine Master"]);
  });

  it("every guide in the path is a real guide of the shared list", () => {
    expect(GUIDES.map((g) => g.app)).toEqual(HERBARIUM_GUIDES.slice(1).map((g) => g.id));
  });

  it("is the home of the series: the strip marks Home and there is no Previous/Next footer", () => {
    const app = start();
    expect(app.$(".herbarium-brand").getAttribute("aria-current")).toBe("true");
    expect(app.$(".herbarium-foot")).toBeNull();
  });
});

// Run:  ./build.sh examples/kids-home --tests && ./sour/sour.sh --headless out/kids-home.test.html
function start() {
  fakeStorage();
  const app = Clementine.lastApp;
  app.start(mount(""));
  Sour.cleanup(app.destroy);
  return app;
}

describe("Clementine for Kids home", () => {
  it("shows the four guides in order, linking to the right pages", () => {
    const app = start();
    const hrefs = app.$$('[data-region="path"] a.cl-btn-primary').map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(["clementine-for-kids.html", "clementine-styles-for-kids.html", "clementine-testing-for-kids.html", "clementine-pro-tips-for-kids.html"]);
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
    click(app.$('[data-action="kid.done"][data-id="styles"]')); await tick();
    app.destroy();
    app.start(mount(""));
    expect(app.state.done.styles).toBe(true);
  });

  it("the goal chooser recommends a guide", async () => {
    const app = start();
    click(app.$('[data-action="kid.goal"][data-name="share"]')); await tick();
    expect(app.$('[data-region="goals"] a').getAttribute("href")).toBe("clementine-pro-tips-for-kids.html");
    expect(app.$$(".guide.is-rec").length).toBe(1);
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
});

// Run:  ./build.sh herbarium/5-components --tests && ./sour/sour.sh --headless out/herbarium-5-components.test.html
function start() {
  fakeStorage();                                   // never touch the real localStorage
  const app = Clementine.lastApp;
  app.start(mount(""));
  Sour.cleanup(app.destroy);
  return app;
}

describe("Herbarium 5: Components", () => {
  it("renders the meter, the arrow and the five stars", () => {
    const app = start();
    expect(app.$$(".stars .star").length).toBe(5);
    expect(app.$('[data-region="meter-code"]').textContent).toContain("function rangeMeter");
    expect(app.$('[data-region="trend-code"]').textContent).toContain("function dailyTrend");
    expect(app.$('[data-region="meter-peek"] .range-marker')).not.toBe(null);
  });

  it("the meter marker follows the sliders, is clamped, and is guarded", async () => {
    const app = start();
    const marker = () => app.$('[data-region="meter"] .range-marker');
    expect(marker().style.left).toBe("50%");                       // (120-80)/(160-80)
    const price = app.$("#s-price"); price.value = "220"; price.dispatchEvent(new Event("input", { bubbles: true }));
    await tick();
    expect(marker().style.left).toBe("100%");                      // clamped
    const low = app.$("#s-low"); low.value = "200"; low.dispatchEvent(new Event("input", { bubbles: true }));
    await tick();
    expect(app.$('[data-region="meter"] .range-marker')).toBe(null); // high is not above low: guard
    expect(app.$('[data-region="meter"]').textContent).toContain("No range to show");
  });

  it("rangeMeter itself is a plain function of its data", () => {
    expect(String(rangeMeter({ price: 5, low: 10, high: 10 }))).toContain("No range to show");
    expect(String(rangeMeter({ price: 120, low: 80, high: 160 }))).toContain("left: 50.0%");
  });

  it("the trend arrow picks icon and class from the number", async () => {
    const app = start();
    expect(app.$('[data-region="trend"] .trend').className).toContain("is-up");
    const dp = app.$("#s-dp"); dp.value = "-30"; dp.dispatchEvent(new Event("input", { bubbles: true }));
    await tick();
    expect(app.$('[data-region="trend"] .trend').className).toContain("is-down");
    expect(dailyTrend(0).icon).toBe("flat");
    expect(dailyTrend(2.5).icon).toBe("fastUp");
  });

  it("the star rating reacts to taps", async () => {
    const app = start();
    click(app.$('[data-action="kid.rate"][data-n="5"]'));
    await tick();
    expect(app.$$('.star[aria-pressed="true"]').length).toBe(5);
  });

  it("has numbered chapters without emoji, then the four closing sections in order", () => {
    const app = start();
    const heads = app.$$(".kid-h2").map((x) => x.textContent);
    const first = heads.findIndex((x) => x.indexOf("🆘") >= 0);
    expect(heads.slice(first)).toEqual(["🆘 When something goes wrong", "🧠 Remember", "📋 Cheat sheet", "🏆 Challenges"]);
    expect(heads.slice(0, first).every((x, i) => x.indexOf((i + 1) + ". ") === 0 && !/[\u{1F300}-\u{1FAFF}]/u.test(x))).toBe(true);
  });

  it("'Putting components together' shows the real Chores files and comes before the two sprout chapters", () => {
    const app = start();
    const heads = app.$$(".kid-h2").map((x) => x.textContent);
    const numbered = heads.filter((x) => /^\d+\. /.test(x));
    expect(numbered[numbered.length - 1]).toBe("9. From Sprouts Nursery to your app");
    expect(heads.indexOf("7. Putting components together")).toBe(heads.indexOf("8. Inside Sprouts Nursery and inside an app") - 1);
    expect(heads.indexOf("9. From Sprouts Nursery to your app")).toBe(heads.indexOf("🆘 When something goes wrong") - 1);
    const files = app.$$("pre[data-file]").map((p) => p.getAttribute("data-file"));
    expect(files).toContain("herbarium/samples/chores/js/components.js");
    expect(app.root.textContent).toContain("const choreRow = (chore, html)");
    expect(app.root.textContent).toContain("choreList(visibleChores(state.chores, state.ui.showDone), html)");
    expect(app.root.textContent).toContain("never writes in the notebook");
  });

  it("the new chapter is in Remember, the cheat sheet and the challenges", () => {
    const app = start();
    expect(app.root.textContent).toContain("picks components and hands them data");
    expect(app.root.textContent).toContain("pure function");
    expect(app.root.textContent).toContain("progressBar(done, total, html)");
    expect(app.$(".herbarium-welcome").textContent).toContain("Putting components together");
  });

  it("the meter is the guide's own component: one object in, no mention of another app", () => {
    const app = start();
    const text = app.root.textContent;
    expect(text).toContain("rangeMeter({ price, low, high })");
    expect(text).not.toMatch(/Orders|examples\/orders/);
  });

  it("the shared welcome box replaces the guide's own welcome card", () => {
    const app = start();
    expect(app.$(".herbarium-welcome-wrap").textContent).toContain("Components");
    expect(app.$(".herbarium-welcome-wrap").textContent).not.toContain("Orders");
  });

  it("the data-on section is there and the lab sliders use it", () => {
    const app = start();
    expect(app.$$(".kid-h2").map((x) => x.textContent)).toContain("4. Pick which event runs the action");
    expect(app.$$('input[type="range"][data-on="input"]').length).toBe(4);
  });

  it("explains props and the component contract in chapter 1", () => {
    const app = start();
    const text = app.root.textContent;
    expect(text).toContain("A recipe card, not a kitchen");
    expect(text).toContain("title and body come in as props");
    expect(text).toContain("Props in, HTML out.");
    expect(text).toContain("It never writes in the notebook.");
  });

  it("chapters 8 and 9 compare Sprouts Nursery with an app, and show how to move a sprout into one", () => {
    const app = start();
    const heads = app.$$(".kid-h2").map((x) => x.textContent);
    expect(heads).toContain("8. Inside Sprouts Nursery and inside an app");
    expect(heads).toContain("9. From Sprouts Nursery to your app");
    const text = app.root.textContent;
    expect(text).toContain("sealed so that it cannot see your page");
    expect(text).toContain("escapeHTML(value)");
    expect(text).toContain("html is not defined");
    expect(text).toContain('html.raw(MyComponents.CollapsiblePanel.render({');
    expect(text).toContain('"../../components/collapsible-panel.js", "app.js"');
    expect(text).toContain("MyComponents.<Name>.render");
    expect(text).not.toContain("Clementine Nursery");
    expect(app.$$("ol.journey > li").length).toBe(6);
  });

  it("names the Nursery tabs as the Nursery does: Props, JavaScript, Actions, Tests, CSS, README", () => {
    const app = start();
    const text = app.root.textContent;
    expect(text).toContain("the Props tab");
    expect(text).toContain("Component data");
    expect(text.indexOf("Props")).toBeLessThan(text.indexOf("JavaScript holds"));
    expect(text).not.toContain("the Instance tab");
    expect(text).toContain("In an app use ctx.el");
  });

  it("says there is no sprout library yet, how to test a sprout, and why html.raw needs a careful sprout", () => {
    const app = start();
    const text = app.root.textContent;
    ["No sprout library yet", "call MyComponents.CollapsiblePanel.render", "forgets escapeHTML", "change the ../../ to match"].forEach((w) => expect(text).toContain(w));
  });

  it("the sprout is pure: props in, one string out, no Clementine and no html pen", () => {
    const app = start();
    const code = app.$('[data-region="sprout-code"]').textContent;
    expect(code).toContain("function renderComponent(props)");
    expect(code).not.toMatch(/Clementine|html`/);
    expect(app.$$('[data-region="sprout-lab"] .sprout-panel').length).toBe(2);
    const props = app.$('[data-region="sprout-props"]').textContent;
    expect(props).toContain('"name":"vitals"');
    expect(props).toContain('"collapsed":true');          // labs starts folded
  });

  it("two panels from one sprout fold independently, each from its own data-panel tag", async () => {
    const app = start();
    const panel = (n) => app.$('[data-region="sprout-lab"] [data-panel="' + n + '"]');
    expect(panel("labs").getAttribute("aria-expanded")).toBe("false");
    click(panel("labs"));
    await tick();
    expect(panel("labs").getAttribute("aria-expanded")).toBe("true");
    expect(panel("vitals").getAttribute("aria-expanded")).toBe("true");
    click(panel("vitals"));
    await tick();
    expect(panel("vitals").getAttribute("aria-expanded")).toBe("false");
    expect(panel("labs").getAttribute("aria-expanded")).toBe("true");
  });

  it("has the Herbarium header strip and links to the neighbouring guides", () => {
    const app = start();
    expect(app.$('.herbarium-nav [aria-current="page"]').textContent).toContain("5");
    expect(app.$$(".herbarium-nav ol a").length).toBe(7);
    const hrefs = app.$$(".herbarium-foot a").map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(["herbarium-4-tests.html", "herbarium-6-sync.html"]);
  });
});

/* This file does two jobs.
   1. When the page is opened normally it turns the automatic Sour report off and starts the GUIDE, so the page
      works as a guide with the real Sour built in (the Playground calls Sour.isolated()).
   2. When the address has ?grep=... (that is what `sour.sh --grep` adds) it does NOT start the guide, and the tests
      below run instead:   ./build.sh herbarium/4-tests --tests
                           ./sour/sour.sh --headless --grep guide out/herbarium-4-tests.test.html            */
const SELFTEST = /[?&]grep=/.test(location.search);
if (!SELFTEST) { Sour.manual = true; GUIDE.start(); }

function start() {
  fakeStorage();
  GUIDE.start(mount(""));
  Sour.cleanup(GUIDE.destroy);
  return GUIDE;
}
const runExample = async (app, key) => {
  click(app.$('[data-action="kid.example"][data-name="' + key + '"]'));
  await tick();
  click(app.$('[data-action="kid.run"]'));
  await waitFor(() => app.state.pg.ran, 5000);
  await tick();
  return app.state.pg;
};
const count = (pg, status) => pg.results.filter((r) => r.status === status).length;

describe("guide: Herbarium 4: Tests", () => {
  it("renders the page and fills the playground", () => {
    const app = start();
    expect(app.$$('[data-region="examples"] .cl-chip').length).toBe(8);
    expect(app.$("#pg-code").value).toContain('describe("maths"');
    expect(app.$$('[data-region="quiz"] .cl-card').length).toBe(7);
  });

  // Every example must do what its hint promises, using the real Sour on the page.
  Object.keys(EXAMPLES).forEach((key) => {
    it("playground example '" + key + "' gives " + EXAMPLES[key].expect.pass + " pass / " + EXAMPLES[key].expect.fail + " fail", async () => {
      const app = start();
      const pg = await runExample(app, key);
      expect(pg.error).toBe("");
      expect(count(pg, "pass")).toBe(EXAMPLES[key].expect.pass);
      expect(count(pg, "fail")).toBe(EXAMPLES[key].expect.fail);
    });
  });

  it("a failing example shows the failure message in the report", async () => {
    const app = start();
    await runExample(app, "fail");
    expect(app.$(".pg-err").textContent.length).toBeGreaterThan(10);
    expect(app.$(".pg-report").className).toContain("is-bad");
  });

  it("'Test first' goes from red to green when you ask for the Reset button", async () => {
    const app = start();
    let pg = await runExample(app, "first");
    expect(count(pg, "fail")).toBe(1);
    expect(pg.results[0].error).toContain("element not found");
    app.$("#pg-code").value = app.$("#pg-code").value.replace("snackApp()", "snackApp({ reset: true })");
    click(app.$('[data-action="kid.run"]'));
    await waitFor(() => app.state.pg.results.length && count(app.state.pg, "fail") === 0, 5000);
    expect(count(app.state.pg, "pass")).toBe(1);
  });

  it("a syntax error is reported, not thrown", async () => {
    const app = start();
    app.$("#pg-code").value = "describe(";
    click(app.$('[data-action="kid.run"]'));
    await waitFor(() => app.state.pg.ran, 3000);
    expect(app.state.pg.error).not.toBe("");
    await tick();
    expect(app.$(".pg-report").textContent).toContain("could not run");
  });

  it("a playground run leaves no app behind", async () => {
    const app = start();
    await runExample(app, "app");
    expect(pgApps.every((a) => !a.started)).toBe(true);
  });

  it("the quiz marks right and wrong answers and keeps score", async () => {
    const app = start();
    click(app.$('[data-action="kid.answer"][data-q="0"][data-opt="0"]')); await tick();    // right
    click(app.$('[data-action="kid.answer"][data-q="1"][data-opt="0"]')); await tick();    // wrong
    expect(app.$$(".quiz-opt.is-right").length).toBe(2);
    expect(app.$$(".quiz-opt.is-wrong").length).toBe(1);
    expect(app.$('[data-region="quiz"]').textContent).toContain("Score: 1 / 7");
  });

  it("has the Herbarium header strip and links to the neighbouring guides", () => {
    const app = start();
    expect(app.$('.herbarium-nav [aria-current="page"]').textContent).toContain("4");
    expect(app.$$(".herbarium-nav ol a").length).toBe(7);
    expect(app.$$(".herbarium-foot a").map((a) => a.getAttribute("href"))).toEqual(["herbarium-3-bigger-apps.html", "herbarium-5-components.html"]);
  });

  it("the numbered chapters end with the pro chapter and the quiz, then the four closing sections", () => {
    const app = start();
    const heads = app.$$(".kid-h2").map((x) => x.textContent);
    const at = (t) => heads.findIndex((x) => x.indexOf(t) >= 0);
    expect(at("Running tests like a pro")).toBeLessThan(at("Quick quiz"));
    expect(at("Quick quiz")).toBe(at("🆘") - 1);
    expect(heads.slice(at("🆘"))).toEqual(["🆘 When something goes wrong", "🧠 Remember", "📋 Cheat sheet", "🏆 Challenges"]);
    expect(heads.filter((x) => /^\d+\. /.test(x)).every((x) => !/[\u{1F300}-\u{1FAFF}]/u.test(x))).toBe(true);   // numbered titles carry no emoji
  });

  it("covers hooks, the extra fakes, what tests cannot cover, and running a folder", () => {
    const app = start();
    const text = app.root.textContent;
    ["afterEach", "beforeAll", "advanceAsync", "runAll", "on(method, url, handler)", "What tests cannot cover", "sour.include"].forEach((w) => expect(text).toContain(w));
  });

  it("shows the RESULT line and tells the truth about tick()", () => {
    const app = start();
    const text = app.root.textContent;
    expect(text).toContain("RESULT passed=1 failed=1 skipped=0 total=2");
    expect(text).toContain("one animation frame plus about 8 milliseconds");
    expect(text).not.toContain("only waits for the microtasks");
  });

  it("the shared welcome box replaces the guide's own welcome card", () => {
    const app = start();
    expect(app.$(".herbarium-welcome-wrap").textContent).toContain("Tests");
    expect(app.$$(".kid-h2").map((x) => x.textContent)[0]).toBe("1. Why would anyone test?");
  });

  it("removing the second tick in 'Tap a button' makes the screen check fail", async () => {
    const app = start();
    click(app.$('[data-action="kid.example"][data-name="app"]'));
    await tick();
    const code = app.$("#pg-code").value, i = code.lastIndexOf("await tick();");
    app.$("#pg-code").value = code.slice(0, i) + code.slice(i + "await tick();".length);
    click(app.$('[data-action="kid.run"]'));
    await waitFor(() => app.state.pg.ran, 5000);
    expect(count(app.state.pg, "fail")).toBe(1);
  });

  it("the playground's Snack Votes sorts by votes like Basics", async () => {
    fakeStorage();
    const snack = snackApp();
    Sour.cleanup(snack.destroy);
    snack.start(mount(""));
    snack.state.snacks.push({ id: "a", name: "Apple", votes: 1 }, { id: "b", name: "Cookie", votes: 4 });
    await tick();
    expect(snack.$$(".cl-item-title").map((x) => x.textContent)).toEqual(["Cookie", "Apple"]);
  });
});

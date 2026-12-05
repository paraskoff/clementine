// Run:  ./build.sh herbarium/6-sync --tests && ./sour/sour.sh --headless out/herbarium-6-sync.test.html
function start() {
  fakeStorage();                                   // never touch the real localStorage
  const app = Clementine.lastApp;
  app.start(mount(""));
  Sour.cleanup(app.destroy);
  return app;
}
const logText = (app) => app.$$(".sim-log li").map((n) => n.textContent).join(" | ");
const votes = (app, key) => app.state.sim[key].items.map((i) => i.votes).join(",");

describe("Herbarium 6: Sync", () => {
  it("renders the simulator and the provider chooser", () => {
    const app = start();
    expect(app.$$('[data-region="providers"] ol li').length).toBe(5);
    expect(app.$$('[data-region="sim"] .sim-col').length).toBe(3);
    expect(app.$(".kid-fig svg")).not.toBe(null);
  });

  it("sync simulator: replace loses an edit, merge keeps both", async () => {
    const app = start();
    const play = async () => {
      click(app.$('[data-action="kid.sim.vote"][data-dev="laptop"][data-id="b"]')); await tick();   // laptop +1 Cookie (t=2)
      click(app.$('[data-action="kid.sim.vote"][data-dev="phone"][data-id="a"]')); await tick();    // phone  +1 Apple  (t=3)
      click(app.$('[data-action="kid.sim.sync"][data-dev="phone"]')); await tick();                 // phone is newer: uploads
      click(app.$('[data-action="kid.sim.sync"][data-dev="laptop"]')); await tick();                // cloud is newer than laptop
    };
    await play();
    expect(votes(app, "laptop")).toBe("1,0");                      // laptop took the cloud copy: its Cookie vote is gone
    expect(logText(app)).toContain("overwritten");

    click(app.$('[data-action="kid.sim.reset"]')); await tick();
    click(app.$('[data-action="kid.sim.merge"]')); await tick();
    await play();
    expect(votes(app, "laptop")).toBe("1,1");                      // merged: both edits survive
    expect(votes(app, "cloud")).toBe("1,1");
  });

  it("a fresh install takes the cloud copy, but only until its first edit", async () => {
    const app = start();
    click(app.$('[data-action="kid.sim.vote"][data-dev="phone"][data-id="a"]')); await tick();
    click(app.$('[data-action="kid.sim.sync"][data-dev="phone"]')); await tick();
    click(app.$('[data-action="kid.sim.fresh"]')); await tick();
    click(app.$('[data-action="kid.sim.sync"][data-dev="laptop"]')); await tick();
    expect(votes(app, "laptop")).toBe("1,0");                      // t=0: takes the cloud copy

    click(app.$('[data-action="kid.sim.fresh"]')); await tick();
    click(app.$('[data-action="kid.sim.vote"][data-dev="laptop"][data-id="b"]')); await tick();   // first edit: now a normal device
    click(app.$('[data-action="kid.sim.sync"][data-dev="laptop"]')); await tick();
    expect(votes(app, "cloud")).toBe("0,1");                       // it was newer, so it overwrote the cloud
  });

  it("the provider chooser switches provider, and the Gist is a check, not a lock", async () => {
    const app = start();
    expect(app.$('[data-region="providers"]').textContent).toContain("not an atomic lock");
    click(app.$('[data-action="kid.provider"][data-name="gsheets"]')); await tick();
    expect(app.$('[data-region="providers"] .cl-card-head h3').textContent).toContain("Google Sheets");
    expect(app.$('[data-region="providers"] .cl-notice').textContent).toContain("NOT noticed");
  });

  it("explains merge once, with the stamp and the deleted flag", () => {
    const app = start();
    const text = app.$$("details.cl-notice").map((d) => d.textContent).find((t) => t.includes("deleted = true"));
    expect(text).toContain("mergeById");
    expect(text).toContain("deleted = true");
  });

  it("states the exact merge rules, clock skew, and what Restore previous really does", () => {
    const app = start();
    const text = app.root.textContent;
    ["The exact rules of a merge", "item by item", "the locker's copy wins", "every item in both copies", "Two different updatedAts exist", "far ahead wins every comparison",
      "becomes the new \"previous\" copy"].forEach((w) => expect(text).toContain(w));
  });

  it("does not promise that merge rescues every lost edit", () => {
    const app = start();
    const text = app.root.textContent;
    expect(text).toContain("only when the other device uploaded first");
    expect(text).toContain("when the locker is newer, unite two lists");
    expect(text).not.toContain("keep both edits");
    expect(text).not.toContain("Turn on mergeById, or use Restore");
  });

  it("gives the correct Gist token steps (classic, gist scope), the help link and the test example anchor", async () => {
    const app = start();
    const prov = app.$('[data-region="providers"]').textContent;
    expect(prov).toContain("Tokens (classic)");
    expect(prov).toContain("gist");
    expect(prov).not.toContain("Fine-grained tokens, then Generate");
    expect(app.$('[data-region="providers"] a[href*="personal-access-tokens"]')).not.toBe(null);
    expect(prov).toContain("create a personal access token");
    expect(app.$("#test-sync")).not.toBe(null);
    expect(app.$("#backups")).not.toBe(null);
    expect(app.$('a[href="herbarium-1-basics.html#where-to-type"]')).not.toBe(null);
  });

  it("explains conflicts, rate limits, unencrypted tokens and backups honestly", () => {
    const app = start();
    const text = app.root.textContent;
    ["Sheets never reports one", "HTTP 429", "unencrypted", "longer than 3 characters", "If a token leaks", "never contains sync credentials",
      "ClementineData", "sync: false", "auto: false", "Only <b>mergeById</b>".replace(/<\/?b>/g, "")].forEach((w) => expect(text).toContain(w));
    expect(text).not.toContain("GitHub token");
  });

  it("shows the shared welcome box and ends with the standard closing sections in order", () => {
    const app = start();
    expect(app.$(".herbarium-welcome")).not.toBe(null);
    const heads = app.$$("h2.kid-h2").map((h) => h.textContent);
    expect(heads.slice(0, 5).map((t) => t.replace(/\D/g, ""))).toEqual(["1", "2", "3", "4", "5"]);
    expect(heads.slice(5).map((t) => t.slice(0, 2))).toEqual(["🆘", "🧠", "📋", "🏆"]);
    expect(heads.slice(0, 5).some((t) => /[\u{1F300}-\u{1FAFF}]/u.test(t))).toBe(false);
  });

  it("has the Herbarium header strip and links to the neighbouring guides", () => {
    const app = start();
    expect(app.$('.herbarium-nav [aria-current="page"]').textContent).toContain("6");
    expect(app.$$(".herbarium-nav ol a").length).toBe(7);
    const hrefs = app.$$(".herbarium-foot a").map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(["herbarium-5-components.html", "herbarium-7-tips.html"]);
  });
});

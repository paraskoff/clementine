// Run:  ./build.sh examples/pro-tips-for-kids --tests && ./sour/sour.sh --headless out/pro-tips-for-kids.test.html
function start() {
  fakeStorage();                                   // never touch the real localStorage
  const app = Clementine.lastApp;
  app.start(mount(""));
  Sour.cleanup(app.destroy);
  return app;
}
const logText = (app) => app.$$(".sim-log li").map((n) => n.textContent).join(" | ");
const votes = (app, key) => app.state.sim[key].items.map((i) => i.votes).join(",");

describe("Clementine Pro Tips for Kids", () => {
  it("renders every part", () => {
    const app = start();
    expect(app.$$('[data-region="tips"] .cl-card').length).toBeGreaterThan(15);
    expect(app.$$('[data-region="providers"] ol li').length).toBe(5);
    expect(app.$$(".stars .star").length).toBe(5);
    expect(app.$('[data-region="meter-code"]').textContent).toContain("function rangeMeter");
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
  });

  it("the trend arrow picks icon and class from the number", async () => {
    const app = start();
    expect(app.$('[data-region="trend"] .trend').className).toContain("is-up");
    const dp = app.$("#s-dp"); dp.value = "-30"; dp.dispatchEvent(new Event("input", { bubbles: true }));
    await tick();
    expect(app.$('[data-region="trend"] .trend').className).toContain("is-down");
  });

  it("the star rating is a control", async () => {
    const app = start();
    click(app.$('[data-action="kid.rate"][data-n="5"]'));
    await tick();
    expect(app.$$('.star[aria-pressed="true"]').length).toBe(5);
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

  it("a fresh install always takes the cloud copy", async () => {
    const app = start();
    click(app.$('[data-action="kid.sim.vote"][data-dev="phone"][data-id="a"]')); await tick();
    click(app.$('[data-action="kid.sim.sync"][data-dev="phone"]')); await tick();
    click(app.$('[data-action="kid.sim.fresh"]')); await tick();
    click(app.$('[data-action="kid.sim.sync"][data-dev="laptop"]')); await tick();
    expect(votes(app, "laptop")).toBe("1,0");
  });

  it("provider and tip filters work", async () => {
    const app = start();
    click(app.$('[data-action="kid.provider"][data-name="gsheets"]')); await tick();
    expect(app.$('[data-region="providers"] .cl-card-head h3').textContent).toContain("Google Sheets");
    click(app.$('[data-action="kid.tipcat"][data-name="sync"]')); await tick();
    expect(app.$$('[data-region="tips"] .cl-card').length).toBe(3);
  });
});

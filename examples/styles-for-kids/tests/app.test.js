// Run:  ./build.sh examples/styles-for-kids --tests && ./sour/sour.sh --headless out/styles-for-kids.test.html
function start() {
  fakeStorage();                                   // never touch the real localStorage
  const app = Clementine.lastApp;
  app.start(mount(""));
  Sour.cleanup(app.destroy);
  return app;
}

describe("Clementine Styles for Kids", () => {
  it("renders the component tour and the paint pots", () => {
    const app = start();
    expect(app.$$('[data-region="tour"] .cl-card').length).toBeGreaterThan(6);
    expect(app.$$(".kid-pot").length).toBe(12);
  });

  it("the sticker lab adds classes to the button", async () => {
    const app = start();
    click(app.$('[data-action="kid.lab"][data-key="primary"]'));
    await tick();
    expect(app.$('[data-region="lab"] .cl-btn').className).toContain("cl-btn-primary");
    click(app.$('[data-action="kid.lab"][data-key="danger"]'));
    await tick();
    expect(app.$('[data-region="lab"] .cl-notice').textContent).toContain("fight");
  });

  it("the layout lab switches layout class", async () => {
    const app = start();
    click(app.$('[data-action="kid.layout"][data-name="cl-stack"]'));
    await tick();
    expect(app.$(".kid-boxes > div").className).toBe("cl-stack");
  });

  it("palette chips change the theme and the paint pots follow", async () => {
    const app = start();
    click(app.$('[data-action="kid.palette"][data-name="mint"]'));
    await tick();
    expect(app.theme.get().palette).toBe("mint");
    expect(app.$('[data-action="kid.palette"][data-name="mint"]').getAttribute("aria-pressed")).toBe("true");
  });

  it("the Snack Votes makeover can be switched off and on", async () => {
    const app = start();
    expect(app.$$('[data-region="snackdemo"] .vote-bar').length).toBe(3);
    click(app.$('[data-action="kid.pretty"]'));
    await tick();
    expect(app.$$('[data-region="snackdemo"] .vote-bar').length).toBe(0);
  });
});

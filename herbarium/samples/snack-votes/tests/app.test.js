function start() {
  fakeStorage();                        // don't touch the real saved data
  const app = Clementine.lastApp;
  app.start(mount(""));                 // run the app in a safe sandbox
  Sour.cleanup(app.destroy);
  return app;
}

describe("Snack Votes", () => {
  it("starts empty", () => {
    expect(start().$(".cl-empty").textContent).toContain("No snacks yet");
  });

  it("adds snacks and votes", async () => {
    const app = start();
    for (const n of ["Apple", "Cookie"]) {
      type(app.$("#snack-name"), n);    // pretend to type
      submit(app.$("form"));            // pretend to press Add
      await tick();                     // wait for the redraw
    }
    click(app.$$('[data-action="snack.vote"]')[1]);   // vote for Cookie
    await tick();
    expect(app.$$(".cl-item-title").map((x) => x.textContent)).toEqual(["Cookie", "Apple"]);
  });
});

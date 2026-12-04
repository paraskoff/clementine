// Run:  ./build.sh herbarium/samples/chores --tests && ./sour/sour.sh --headless out/chores.test.html
function start() {
  fakeStorage();                        // never touch the real saved data
  const app = Clementine.lastApp;
  app.start(mount(""));
  Sour.cleanup(app.destroy);
  return app;
}
const names = (app) => app.$$("[data-region=list] .cl-item-title").map((x) => x.textContent);
const ask = () => Array.from(document.querySelectorAll(".cl-modal")).find((m) => m.textContent.includes("Are you sure?"));
const answer = (label) => click(Array.from(ask().querySelectorAll("button")).find((b) => b.textContent.trim() === label));

describe("Chores: helpers (plain functions, called directly)", () => {
  const chores = [{ id: "a", name: "Sweep", done: true }, { id: "b", name: "Cook", done: false }];

  it("cleanName and makeChore", () => {
    expect(cleanName("  Sweep  ")).toBe("Sweep");
    expect(cleanName(null)).toBe("");
    const chore = makeChore(" Dust ");
    expect(chore.name).toBe("Dust");
    expect(chore.done).toBe(false);
    expect(chore.id).toContain("chore");
  });

  it("visibleChores hides finished ones and does not change the list", () => {
    expect(visibleChores(chores, true).length).toBe(2);
    expect(visibleChores(chores, false).map((c) => c.name)).toEqual(["Cook"]);
    expect(chores.length).toBe(2);
  });

  it("findChore and countDone", () => {
    expect(findChore(chores, "b").name).toBe("Cook");
    expect(findChore(chores, "zzz")).toBe(undefined);
    expect(countDone(chores)).toBe(1);
  });

  it("summaryText says how far you are", () => {
    expect(summaryText([])).toBe("No chores yet");
    expect(summaryText(chores)).toBe("1 of 2 chores done");
    expect(summaryText([chores[0]])).toContain("All 1 chores done");
  });
});

describe("Chores: components (call one, check its markup)", () => {
  const html = Clementine.html;

  it("choreRow carries data-action and data-id on its buttons", () => {
    const markup = String(choreRow({ id: "c9", name: "Sweep", done: false }, html));
    expect(markup).toContain('data-action="chore.toggle" data-id="c9"');
    expect(markup).toContain('data-action="chore.edit" data-id="c9"');
    expect(markup).toContain('data-action="chore.delete" data-id="c9"');
    expect(markup).toContain("data-danger");
    expect(markup).toContain("Delete “Sweep”?");
    expect(markup).not.toContain("is-done");
  });

  it("choreRow escapes a name that looks like HTML", () => {
    const markup = String(choreRow({ id: "c9", name: "<b>x</b>", done: true }, html));
    expect(markup).not.toContain("<b>x</b>");
    expect(markup).toContain("is-done");
  });

  it("choreList and controlsBar", () => {
    expect(String(choreList([], html))).toContain("Nothing to show.");
    expect(String(choreList([{ id: "a", name: "Sweep", done: false }], html))).toContain("Sweep");
    expect(String(controlsBar(true, false, html))).toContain("checked");
    expect(String(controlsBar(false, false, html))).not.toContain("checked");
    expect(String(controlsBar(true, false, html))).not.toContain("chore.clearDone");
    expect(String(controlsBar(true, true, html))).toContain("chore.clearDone");
  });

  it("components never write: the same data gives the same markup", () => {
    const chore = { id: "a", name: "Sweep", done: false };
    const before = JSON.stringify(chore);
    expect(String(choreRow(chore, html))).toBe(String(choreRow(chore, html)));
    expect(JSON.stringify(chore)).toBe(before);
  });
});

describe("Chores: the app (click, type, submit, tick)", () => {
  it("starts with three frames, the seed chores and a summary", () => {
    const app = start();
    expect(app.$$("[data-region]").length).toBe(3);
    expect(names(app)).toEqual(["Water the plants", "Feed the fish"]);
    expect(app.$("[data-region=summary]").textContent).toContain("0 of 2 chores done");
  });

  it("checking a chore updates the summary", async () => {
    const app = start();
    click(app.$('[data-action="chore.toggle"]'));
    await tick();
    expect(app.$("[data-region=summary]").textContent).toContain("1 of 2 chores done");
    expect(app.state.chores[0].done).toBe(true);
  });

  it("the pop-up form adds a chore, then closes and empties", async () => {
    const app = start();
    click(app.$('[data-action="chore.new"]'));
    await tick();
    expect(app.$("#chore-modal").getAttribute("aria-hidden")).toBe("false");
    expect(app.$("#chore-modal-title").textContent).toBe("New chore");
    type(app.$("#chore-name"), "  Sweep  ");
    submit(app.$("#chore-form"));
    await tick();
    expect(names(app)).toEqual(["Water the plants", "Feed the fish", "Sweep"]);
    expect(app.$("#chore-modal").getAttribute("aria-hidden")).toBe("true");
    expect(app.$("#chore-name").value).toBe("");
  });

  it("an empty name adds nothing", async () => {
    const app = start();
    click(app.$('[data-action="chore.new"]'));
    await tick();
    type(app.$("#chore-name"), "   ");
    submit(app.$("#chore-form"));
    await tick();
    expect(app.state.chores.length).toBe(2);
  });

  it("Edit fills the form first and changes the notebook only on save", async () => {
    const app = start();
    click(app.$('[data-action="chore.edit"]'));
    await tick();
    expect(app.$("#chore-name").value).toBe("Water the plants");
    expect(app.$("#chore-modal-title").textContent).toBe("Edit chore");
    expect(app.state.chores[0].name).toBe("Water the plants");
    type(app.$("#chore-name"), "Water the roses");
    submit(app.$("#chore-form"));
    await tick();
    expect(names(app)[0]).toBe("Water the roses");
    expect(app.state.chores.length).toBe(2);
  });

  it("Delete asks first (data-confirm and data-danger), then deletes", async () => {
    const app = start();
    const del = app.$('[data-action="chore.delete"]');
    expect(del.getAttribute("data-confirm")).toContain("Water the plants");
    expect(del.hasAttribute("data-danger")).toBe(true);
    click(del);
    await waitFor(ask, 1000);
    answer("Delete");
    await waitFor(() => app.state.chores.length === 1, 1000);
    expect(names(app)).toEqual(["Feed the fish"]);
  });

  it("saying no keeps the chore", async () => {
    const app = start();
    click(app.$('[data-action="chore.delete"]'));
    await waitFor(ask, 1000);
    answer("Cancel");
    await tick();
    expect(app.state.chores.length).toBe(2);
  });

  it("Show finished hides finished chores and lives in an ephemeral page", async () => {
    const app = start();
    click(app.$('[data-action="chore.toggle"]'));
    await tick();
    click(app.$('[data-action="finished.toggle"]'));
    await tick();
    expect(names(app)).toEqual(["Feed the fish"]);
    expect(app.state.ui.showDone).toBe(false);
    expect(Object.keys(app.snapshot())).toEqual(["chores"]);          // ui is not data
  });

  it("Clear finished deletes only the finished chores, after asking", async () => {
    const app = start();
    expect(app.$('[data-action="chore.clearDone"]')).toBe(null);
    click(app.$('[data-action="chore.toggle"]'));
    await tick();
    click(app.$('[data-action="chore.clearDone"]'));
    await waitFor(ask, 1000);
    answer("Delete");
    await waitFor(() => app.state.chores.length === 1, 1000);
    expect(names(app)).toEqual(["Feed the fish"]);
  });

  it("keeps the chores after a restart", async () => {
    const app = start();
    click(app.$('[data-action="chore.toggle"]'));
    await tick();
    app.flush();
    app.destroy();
    app.start(mount(""));
    expect(app.state.chores[0].done).toBe(true);
  });
});

// Run:  ./build.sh herbarium/3-bigger-apps --tests && ./sour/sour.sh --headless out/herbarium-3-bigger-apps.test.html
function start() {
  fakeStorage();                                   // never touch the real localStorage
  const app = Clementine.lastApp;
  app.start(mount(""));
  Sour.cleanup(app.destroy);
  return app;
}
const names = (app) => app.$$("#chores-root .cl-item .cl-check span").map((x) => x.textContent);

describe("Herbarium 3: Bigger apps", () => {
  it("renders the guide: diagram, journey, tables", () => {
    const app = start();
    expect(app.$$("svg.dg").length).toBe(1);
    expect(app.$$("ol.journey > li").length).toBe(5);
    const h2 = app.$$("h2.kid-h2").map((h) => h.textContent);
    expect(h2.filter((t) => /^\d+\. /.test(t)).length).toBe(9);
    ["🆘", "🧠", "📋", "🏆"].forEach((e) => expect(h2.some((t) => t.indexOf(e) === 0)).toBe(true));
    expect(app.root.textContent).toContain("3 frames, 1 form and 7 actions");
    expect(app.$('[data-region="gwelcome"] h2').textContent).toContain("Bigger apps");
    expect(app.root.textContent).not.toMatch(/\bwe\b|repaint|token|widget/i);
  });

  it("'Several files', 'More languages' and 'Several apps in one' sit after the Chores overview and before Tiny Chores; the closing sections stay last", () => {
    const app = start();
    const heads = app.$$("h2.kid-h2").map((h) => h.textContent);
    expect(heads.slice(4)).toEqual(["5. The whole Chores app on one page", "6. Several files", "7. More languages", "8. Several apps in one", "9. Try it: Tiny Chores",
      "🆘 When something goes wrong", "🧠 Remember", "📋 Cheat sheet", "🏆 Challenges"]);
    expect(heads.slice(0, 9).every((t, i) => t.indexOf((i + 1) + ". ") === 0)).toBe(true);
  });

  it("the new chapter shows the real Chores files and explains the order, thing.verb and the manifest", () => {
    const app = start();
    const files = app.$$("pre[data-file]").map((p) => p.getAttribute("data-file"));
    ["manifest.json", "js/helpers.js", "js/actions.js", "app.js"].forEach((f) => expect(files).toContain("herbarium/samples/chores/" + f));
    const text = app.root.textContent;
    expect(text).toContain("Helpers first, then components, then actions. createApp comes last.");
    expect(text).toContain("Name actions thing.verb");
    expect(text).toContain("manifest.json is the app's manifest, its ID card");
    expect(text).toContain("There are no modules.");
    expect(text).toContain("Cannot access 'x' before initialization");
    expect(text).toContain("The build says a file is missing");
    expect(app.$(".herbarium-welcome").textContent).toContain("splitting it into files");
  });

  it("describes Chores as it is: four script files, a file tree, a where-it-lives table", () => {
    const app = start();
    const text = app.root.textContent;
    const tree = app.$("pre[data-lines-of]").textContent;
    ["app.js", "helpers.js", "components.js", "actions.js"].forEach((f) => expect(tree).toContain(f));
    expect(tree).toMatch(/helpers\.js\s+\d+ lines/);
    const place = app.$$("table").map((t) => t.textContent).find((t) => t.includes("Where it lives"));
    expect(place).toContain("js/actions.js");
    expect(place).toContain("js/components.js");
    expect(text).toContain("Chores has 7 actions.");
    expect(text).not.toMatch(/Deadlines|examples\/deadlines/);
    expect(text).not.toContain("scroll through");
    expect(text).not.toContain("in one long file");
  });

  it("tells the truth about reserved names and about the confirm box", () => {
    const app = start();
    const text = app.root.textContent;
    expect(text).toContain("Using one of those exact names is an error");
    expect(text).toContain('action name "modal.close" is reserved');
    expect(text).not.toContain('"modal.x"');
    expect(text).toContain("lang.");
    expect(text).toContain("the OK button turns red");
    expect(text).toContain("data-danger on its own does nothing");
    expect(text).not.toMatch(/the box is red|makes the box red|Try the red box/);
  });

  it("explains where the notebook is saved, migrate with an example, and what pop-ups and messages do", () => {
    const app = start();
    const text = app.root.textContent;
    expect(text).toContain("clementine:data");
    expect(text).toContain("still saved on this device as plain text");
    expect(text).toContain("migrate(old, fromVersion)");
    expect(text).toContain("always return the notebook");
    expect(text).toContain("whenever there is no usable saved data");
    expect(text).toContain("Without seed(), state is used");
    expect(text).toContain("keeps no copy");
    expect(text).toContain("(old.snacks || [])");
    expect(text).toContain("form.reset()");
    expect(text).toContain("2.4 to 7 seconds");
    expect(text).toContain("count as no");
    const badge = app.$$("pre").map((p) => p.textContent).find((t) => t.indexOf('t("votes"') >= 0 && t.indexOf("cl-badge") >= 0);
    expect(badge).toContain("cl-badge cl-badge-primary");
  });

  it("Tiny Chores toasts when the chore has no name, like the Chores sample", async () => {
    const app = start();
    click(app.$('#chores-root [data-action="chore.new"]'));
    await tick();
    type(app.$("#chore-name"), "   ");
    submit(app.$("#chore-form"));
    await waitFor(() => document.body.textContent.includes("Give the chore a name"), 1000);
    expect(app.chores.state.chores.length).toBe(2);
  });

  it("tells the languages story: label and button in frames, shell.title, tests, where-to-type links", () => {
    const app = start();
    const text = app.root.textContent;
    expect(text).toContain("formlabel");
    expect(text).toContain("shell: { title:");
    expect(text).toContain("chore.confirmDelete");
    expect(text).toContain("out/chores.test.html");
    expect(app.$$('a[href="herbarium-1-basics.html#where-to-type"]').length).toBeGreaterThan(1);
    expect(app.$("#cheat-sheet").textContent).toContain("Cheat sheet");
  });

  it("the printed manifest is valid JSON and lists the scripts in order", () => {
    const app = start();
    const pre = app.$$("pre[data-file]").find((p) => p.getAttribute("data-file") === "herbarium/samples/chores/manifest.json");
    const manifest = JSON.parse(pre.textContent);
    expect(manifest.scripts).toEqual(["js/helpers.js", "js/components.js", "js/actions.js", "app.js"]);
  });

  it("the pop-up buttons: toast, confirm, alert and a pop-up", async () => {
    const app = start();
    click(app.$('[data-action="kid.toast"]'));
    await waitFor(() => document.body.textContent.includes("This is a toast"), 1000);
    click(app.$('[data-action="kid.modal"]'));
    await tick();
    expect(app.$("#demo-modal").getAttribute("aria-hidden")).toBe("false");
    click(app.$('#demo-modal [data-action="modal.close"]'));
    await tick();
    expect(app.$("#demo-modal").getAttribute("aria-hidden")).toBe("true");
    click(app.$('[data-action="kid.confirm.danger"]'));
    const box = () => Array.from(document.querySelectorAll(".cl-modal")).find((m) => m.textContent.includes("Are you sure?"));
    await waitFor(box, 1000);
    click(Array.from(box().querySelectorAll("button")).find((b) => b.textContent.trim() === "Delete"));
    await waitFor(() => document.body.textContent.includes("Deleted (not really"), 1000);
  });

  it("the printed snack.clear action works", async () => {
    const app = start();
    const code = app.$("#t-clear").textContent;
    const actions = new Function("return ({" + code + "})")();
    const state = { snacks: [{ id: "a" }] }, said = [];
    await actions["snack.clear"]({ state, confirm: async () => false, toast: (m) => said.push(m) });
    expect(state.snacks.length).toBe(1);
    await actions["snack.clear"]({ state, confirm: async () => true, toast: (m) => said.push(m) });
    expect(state.snacks.length).toBe(0);
    expect(said).toEqual(["All gone"]);
  });

  it("starts Tiny Chores with three frames and keeps lastApp on the guide", () => {
    const app = start();
    expect(Clementine.lastApp).toBe(app);
    expect(app.chores.started).toBe(true);
    expect(app.$$('#chores-root [data-region]').length).toBe(3);
    expect(names(app)).toEqual(["Water the plants", "Feed the fish"]);
    expect(app.chores.repaints).toEqual({ summary: 1, controls: 1, list: 1 });
  });

  it("ticking a chore repaints summary and list, but not controls", async () => {
    const app = start();
    click(app.$('#chores-root [data-action="chore.toggle"]'));
    await tick(); await tick();
    expect(app.$("#chores-root [data-region=summary]").textContent).toContain("2 of 2");
    expect(app.chores.repaints).toEqual({ summary: 2, controls: 1, list: 2 });
    expect(app.$('#chores-root [data-count="controls"]').textContent).toBe("1");
  });

  it("the bound tick-box in a frame hides finished chores and lives in an ephemeral page", async () => {
    const app = start();
    click(app.$('#chores-root [data-action="done.toggle"]'));
    await tick(); await tick();
    expect(app.chores.state.ui.showDone).toBe(false);
    expect(names(app)).toEqual(["Water the plants"]);
    expect(app.$('#chores-root [data-action="done.toggle"]').checked).toBe(false);
    expect(app.chores.repaints.summary).toBe(1);
    expect(Object.keys(app.chores.snapshot())).toEqual(["chores"]);     // ui is ephemeral: not in the snapshot
  });

  it("a pop-up form adds a chore: forms.fill, modal.open, modal.close", async () => {
    const app = start();
    click(app.$('#chores-root [data-action="chore.new"]'));
    await tick();
    expect(app.$("#chore-modal").getAttribute("aria-hidden")).toBe("false");
    expect(app.$("#chore-modal-title").textContent).toBe("New chore");
    type(app.$("#chore-name"), "Sweep");
    submit(app.$("#chore-form"));
    await tick();
    expect(names(app)).toEqual(["Water the plants", "Feed the fish", "Sweep"]);
    expect(app.$("#chore-modal").getAttribute("aria-hidden")).toBe("true");
    expect(app.$("#chore-name").value).toBe("");                         // forms are emptied on close
  });

  it("Edit copies the chore into the form without touching the notebook", async () => {
    const app = start();
    click(app.$('#chores-root [data-action="chore.edit"]'));
    await tick();
    expect(app.$("#chore-name").value).toBe("Water the plants");
    expect(app.$("#chore-modal-title").textContent).toBe("Edit chore");
    expect(app.chores.state.chores[0].name).toBe("Water the plants");
    type(app.$("#chore-name"), "Water the roses");
    submit(app.$("#chore-form"));
    await tick();
    expect(names(app)[0]).toBe("Water the roses");
    expect(app.chores.state.chores.length).toBe(2);
    click(app.$('[data-action="modal.close"]'));                          // free built-in; harmless when already closed
  });

  it("Delete carries data-confirm and data-danger", async () => {
    const app = start();
    const del = app.$('#chores-root [data-action="chore.delete"]');
    expect(del.getAttribute("data-confirm")).toContain("Water the plants");
    expect(del.hasAttribute("data-danger")).toBe(true);
    click(del);
    const box = () => Array.from(document.querySelectorAll(".cl-modal")).find((m) => m.textContent.includes("Are you sure?"));
    const buttons = () => Array.from(box().querySelectorAll("button"));
    await waitFor(box, 1000);
    expect(buttons().map((b) => b.textContent.trim())).toContain("Delete");
    click(buttons().find((b) => b.textContent.trim() === "Delete"));
    await waitFor(() => app.chores.state.chores.length === 1, 1000);
    expect(names(app)).toEqual(["Feed the fish"]);
  });

  it("the demo never writes to storage and is cleaned up with the guide", async () => {
    const fs = fakeStorage();
    const app = Clementine.lastApp;
    app.start(mount(""));
    click(app.$('#chores-root [data-action="chore.toggle"]'));
    await tick();
    expect(Object.keys(fs.dump()).filter((k) => /chores/.test(k))).toEqual([]);
    const pg = app.chores, root = app.$("#chores-root");
    app.destroy();
    expect(pg.started).toBe(false);
    expect(herbariumEmbedded.length).toBe(0);
    expect(root.children.length).toBe(0);
  });

  it("has the Herbarium header strip and links to the neighbouring guides", () => {
    const app = start();
    expect(app.$('.herbarium-nav [aria-current="page"]').textContent).toContain("3");
    expect(app.$$(".herbarium-nav ol a").length).toBe(7);
    const hrefs = app.$$(".herbarium-foot a").map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(["herbarium-2-looks.html", "herbarium-4-tests.html"]);
  });

  it("does not use the old structure's names", () => {
    const app = start();
    expect(app.root.textContent).not.toMatch(/for Kids|kids-home|about twenty/i);
  });
});

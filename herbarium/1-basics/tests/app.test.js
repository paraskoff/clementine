// Run:  ./build.sh herbarium/1-basics --tests && ./sour/sour.sh --headless out/herbarium-1-basics.test.html
function start() {
  fakeStorage();                                   // never touch the real localStorage
  const app = Clementine.lastApp;
  app.start(mount(""));
  Sour.cleanup(app.destroy);
  return app;
}
const texts = (app, sel) => app.$$(sel).map((x) => x.textContent);

describe("Herbarium 1: Basics", () => {
  it("renders the guide with the diagrams and the tutorial steps", () => {
    const app = start();
    expect(app.$$("svg.dg").length).toBe(3);
    expect(app.$$("h3").filter((h) => /^Step \d/.test(h.textContent)).length).toBe(7);
    expect(app.$$("ol.journey > li").length).toBe(6);
  });

  it("starts the real Clementine playground and keeps lastApp on the guide", () => {
    const app = start();
    expect(Clementine.lastApp).toBe(app);
    expect(app.playground.started).toBe(true);
    expect(texts(app, "#pg-root .cl-item-title")).toEqual(["Cookie", "Apple"]);
    expect(app.$("#pg-root .pg-state").textContent).toContain('"name": "Apple"');
  });

  it("votes in the playground and the four-step log appears", async () => {
    const app = start();
    click(app.$$('#pg-root [data-action="snack.vote"]')[1]);          // Apple
    await tick();
    expect(app.playground.state.snacks.find((s) => s.name === "Apple").votes).toBe(4);
    expect(app.$$("#pg-root .pg-log li").length).toBe(4);
    expect(app.$("#pg-root .pg-log li").textContent).toContain('data-action="snack.vote"');
    expect(app.$("#pg-root .pg-state").textContent).toContain('"votes": 4');
    // the guide itself has no snack.vote action: the tap must not have reached it (it would have shouted)
    expect(app.state.snacks).toBe(undefined);
  });

  it("adds a snack in the playground, sorts, and an empty name changes nothing", async () => {
    const app = start();
    type(app.$("#pg-snack-name"), "Banana");
    submit(app.$("#pg-root form"));
    await tick();
    expect(texts(app, "#pg-root .cl-item-title")).toEqual(["Cookie", "Apple", "Banana"]);
    expect(app.$("#pg-snack-name").value).toBe("");
    type(app.$("#pg-snack-name"), "   ");
    submit(app.$("#pg-root form"));
    await tick();
    expect(app.playground.state.snacks.length).toBe(3);
    expect(app.$$("#pg-root .pg-log li").length).toBe(2);
  });

  it("removes a snack in the playground", async () => {
    const app = start();
    click(app.$('#pg-root [data-action="snack.remove"]'));
    await tick();
    expect(texts(app, "#pg-root .cl-item-title")).toEqual(["Apple"]);
  });

  it("the playground never writes to storage and is cleaned up with the guide", async () => {
    const fs = fakeStorage();
    const app = Clementine.lastApp;
    app.start(mount(""));
    click(app.$('#pg-root [data-action="snack.vote"]'));
    await tick();
    expect(Object.keys(fs.dump()).filter((k) => /playground|snack-votes/.test(k))).toEqual([]);
    const pg = app.playground, root = app.$("#pg-root");
    app.destroy();
    expect(pg.started).toBe(false);
    expect(herbariumEmbedded.length).toBe(0);
    expect(root.children.length).toBe(0);
  });

  it("chapter 5 explains ctx.data: the three stages, camelCase, the four meanings and the tags Clementine knows", () => {
    const app = start();
    const heads = app.$$("h2.kid-h2").map((h) => h.textContent);
    expect(heads.slice(0, 6).map((t) => t.replace(/\s+/g, " "))).toEqual([
      "1. What is Clementine?", "2. The one big idea", "3. The four building blocks", "4. What happens when you tap a button?",
      "5. Where does ctx.data come from?", "6. Build Snack Votes"]);
    const text = app.root.textContent;
    expect(text).toContain('data-panel="${p.name}"');
    expect(text).toContain('data-panel="vitals"');
    expect(text).toContain('{ action: "panel.toggle", panel: "vitals" }');
    expect(text).toContain("data.panelId");
    expect(text).toContain("Everything in the backpack is text");
    expect(text).toContain('The four meanings of "data"');
    expect(text).toContain("data-panel is not magic");
    const reserved = app.$$("table").map((t) => t.textContent).find((t) => t.includes("What Clementine does with it"));
    ["data-action", "data-id", "data-on", "data-confirm", "data-danger", "data-native", "data-region", "data-keep", "data-key"]
      .forEach((a) => expect(reserved).toContain(a));
  });

  it("the backpack lab shows the tag of the tapped button and flips only that panel", async () => {
    const app = start();
    const lab = "#tag-root ";
    expect(app.$(lab + '[data-region="backpack"]').textContent).toContain("Tap a panel button");
    click(app.$(lab + '[data-action="panel.toggle"][data-panel="vitals"]'));
    await tick();
    const pack = JSON.parse(app.$(lab + '[data-region="backpack"]').textContent);
    expect(pack).toEqual({ action: "panel.toggle", panel: "vitals" });
    expect(JSON.parse(app.$(lab + '[data-region="notes"]').textContent).collapsed).toEqual({ vitals: true, labs: true });
    click(app.$(lab + '[data-action="panel.toggle"][data-panel="labs"]'));
    await tick();
    expect(JSON.parse(app.$(lab + '[data-region="notes"]').textContent).collapsed).toEqual({ vitals: true, labs: false });
    expect(app.state.ui).toBe(undefined);          // the lab never reached the guide itself
  });

  it("the live state box shows a snack named like HTML as plain text (html escapes it)", async () => {
    const app = start();
    type(app.$("#pg-snack-name"), "<b>HACKED</b>");
    submit(app.$("#pg-root form"));
    await tick();
    const box = app.$('#pg-root [data-region="state"]');
    expect(box.querySelector("b")).toBe(null);
    expect(box.textContent).toContain("<b>HACKED</b>");
  });

  it("is honest about render returning nothing and about which data- tags it lists", () => {
    const app = start();
    const text = app.root.textContent;
    expect(text).toContain("leaves the frame as it was");
    expect(text).not.toContain("returns nothing leaves the frame empty");
    expect(text).toContain("the ones you will use");
    expect(text).not.toContain("Here are all of them");
    expect(text).toContain("chapter 6 (Step 2)");
  });

  it("teaches the whole action bag and which event runs which element", () => {
    const app = start();
    const text = app.root.textContent;
    ["value", "el, event", "app, toast, confirm, t", "data.action"].forEach((w) => expect(text).toContain(w));
    expect(text).toContain("Which action runs when?");
    expect(text).toContain("on every key you type");
    expect(text).toContain("let go");
    expect(text).toContain("An action receives one object, called ctx");
    expect(text).not.toContain("some people write");
  });

  it("explains how an app works offline and where the notebook is filed", () => {
    const app = start();
    const text = app.root.textContent;
    expect(text).toContain("How can an app work with no internet?");
    expect(text).toContain("snack-votes:clementine:data");
  });

  it("answers the questions beginners asked, in the problems section", () => {
    const app = start();
    const q = app.$$("details.cl-notice summary").map((d) => d.textContent);
    expect(q.some((t) => t.includes("Where does ctx.data come from?"))).toBe(true);
    expect(q.some((t) => t.includes("data-panel"))).toBe(true);
    expect(q.some((t) => t.includes("props"))).toBe(true);
    expect(q.some((t) => t.includes("ephemeral"))).toBe(true);
  });

  it("leaves colours to Clementine, and the header logo is the picture of this guide, with no "guide 1" chip", async () => {
    const app = start();
    expect(app.$('select[data-action="kid.palette"]')).toBe(null);
    expect(app.$('[data-action="kid.mode"]')).toBe(null);
    expect(app.$$('[data-action="theme.toggle"]').length).toBe(1);          // the header's own button
    expect(app.$(".cl-logo use").getAttribute("href")).toBe("#gi-basics");
    expect(app.$(".cl-ver")).toBe(null);
    expect(app.$(".herbarium-brand")).not.toBe(null);                         // the small Herbarium mark stays
    click(app.$('[data-action="theme.toggle"]'));
    await tick();
    expect(document.documentElement.getAttribute("data-theme")).toBe(app.theme.get().resolved);
  });

  it("the Jump box lists every chapter, each with an id, and scrolls to the one you pick", async () => {
    const app = start();
    const heads = app.$$("h2.kid-h2");
    expect(heads.every((h) => h.id)).toBe(true);
    const options = app.$$('select[data-action="kid.jump"] option').filter((o) => o.value);
    expect(options.map((o) => o.value)).toEqual(heads.map((h) => h.id));
    const target = heads[2];
    let scrolled = null;
    target.scrollIntoView = () => { scrolled = target.id; };
    change(app.$('select[data-action="kid.jump"]'), target.id);
    await tick();
    expect(scrolled).toBe(target.id);
    expect(app.$('select[data-action="kid.jump"]').value).toBe("");
  });

  it("has the Herbarium header strip, the welcome box and links to the neighbouring guides", () => {
    const app = start();
    expect(app.$('.herbarium-nav [aria-current="page"]').textContent).toContain("1");
    expect(app.$$(".herbarium-nav ol a").length).toBe(7);
    const hrefs = app.$$(".herbarium-foot a").map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(["index.html", "herbarium-2-looks.html"]);
    expect(app.$(".kid-h1").textContent).toContain("Basics");
    expect(app.$$(".herbarium-welcome > div").length).toBe(3);
  });

  it("ends with the same skeleton as every guide: problems, remember, cheat sheet, challenges", () => {
    const app = start();
    const heads = app.$$("h2.kid-h2").map((h) => h.textContent.replace(/^\S+\s/, "").replace(/^\d+\.\s/, ""));
    expect(heads.slice(-4)).toEqual(["When something goes wrong", "Remember", "Cheat sheet", "Challenges"]);
  });

  it("does not mention the old structure", () => {
    const app = start();
    expect(app.root.textContent).not.toMatch(/chapter 6|for Kids|kids-home/i);
  });
});

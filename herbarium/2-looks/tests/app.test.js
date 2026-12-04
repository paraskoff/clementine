// Run:  ./build.sh herbarium/2-looks --tests && ./sour/sour.sh --headless out/herbarium-2-looks.test.html
function start() {
  fakeStorage();                                   // never touch the real localStorage
  const app = Clementine.lastApp;
  app.start(mount(""));
  Sour.cleanup(app.destroy);
  return app;
}

describe("Herbarium 2: Looks", () => {
  it("renders the tour of looks (without pop-ups) and the paint pots", () => {
    const app = start();
    expect(app.$$('[data-region="tour"] > section').length).toBe(7);
    expect(app.$$(".kid-pot").length).toBe(12);
    expect(app.$('[data-region="tour"]').textContent).not.toMatch(/Toast|Open modal/);
    expect(app.$("#demo-modal")).toBe(null);
    expect(app.$('[data-action="kid.toast"]')).toBe(null);
  });

  it("uses the shared welcome box and has the standard closing sections", () => {
    const app = start();
    expect(app.$('[data-region="gwelcome"] h2').textContent).toContain("Looks");
    const h2 = app.$$("h2.kid-h2").map((h) => h.textContent);
    expect(h2.filter((t) => /^\d+\. /.test(t)).length).toBe(10);
    ["🆘", "🧠", "📋", "🏆"].forEach((e) => expect(h2.some((t) => t.indexOf(e) === 0)).toBe(true));
    expect(app.root.textContent).not.toMatch(/\bwe\b|region|token|widget/i);
  });

  it("the sticker lab adds classes to the button", async () => {
    const app = start();
    click(app.$('[data-action="kid.lab"][data-key="primary"]'));
    await tick();
    expect(app.$('[data-region="lab"] .cl-btn').className).toContain("cl-btn-primary");
    click(app.$('[data-action="kid.lab"][data-key="danger"]'));
    await tick();
    expect(app.$('[data-region="lab"] .cl-notice').textContent).toContain("overlap");
    click(app.$('[data-action="kid.lab"][data-key="ghost"]'));
    await tick();
    expect(app.$('[data-region="lab"] .cl-notice').textContent).toContain("ghost");
  });

  it("the layout lab switches layout class, and cl-grow only works in a cl-row", async () => {
    const app = start();
    click(app.$('[data-action="kid.layout"][data-name="cl-stack"]'));
    await tick();
    expect(app.$(".kid-boxes > div").className).toBe("cl-stack");
    expect(app.$('[data-action="kid.grow"]').disabled).toBe(true);
    click(app.$('[data-action="kid.layout"][data-name="cl-row"]'));
    await tick();
    click(app.$('[data-action="kid.grow"]'));
    await tick();
    expect(app.$$(".kid-boxes .cl-grow").length).toBe(1);
  });

  it("the segmented row allows one on, because the page's own action says so", () => {
    const app = start();
    click(app.$$('[data-action="kid.seg"]')[2]);
    expect(app.$$('[data-action="kid.seg"]').map((b) => b.getAttribute("aria-pressed"))).toEqual(["false", "false", "true"]);
  });

  it("chapter 9 teaches the panel: which tool first, the box, clipping and flexbox", () => {
    const app = start();
    const heads = app.$$("h2.kid-h2").map((h) => h.textContent);
    expect(heads).toContain("9. Build a panel: borders, flexbox and paint pots");
    expect(heads).toContain("10. Make Snack Votes prettier");
    const text = app.root.textContent;
    expect(text).toContain("Which tool first?");
    expect(text).toContain("overflow: hidden");
    expect(text).toContain("justify-content: space-between");
    expect(text).toContain("Do not copy them");
    expect(text).toContain("as in chapter 10");
  });

  it("the panel lab starts plain, and each switch adds one idea to the panel and to the CSS", async () => {
    const app = start();
    const lab = '[data-region="panel-lab"] ';
    expect(app.$(lab + ".pl").className).toBe("pl");
    expect(app.$(lab + "pre").textContent).not.toContain("border");
    click(app.$(lab + '[data-key="box"]'));
    await tick();
    expect(app.$(lab + ".pl").classList.contains("pl-box")).toBe(true);
    expect(app.$(lab + "pre").textContent).toContain("border: 1px solid var(--border);");
    click(app.$(lab + '[data-key="flex"]'));
    await tick();
    expect(app.$(lab + "pre").textContent).toContain("justify-content: space-between;");
    expect(app.$(lab + '[data-key="box"]').checked).toBe(true);          // an earlier switch stays on
  });

  it("the panel lab warns when rounded corners and a header colour are on without clipping", async () => {
    const app = start();
    const lab = '[data-region="panel-lab"] ';
    click(app.$(lab + '[data-key="round"]')); click(app.$(lab + '[data-key="tint"]'));
    await tick();
    expect(app.$(lab).textContent).toContain("The header colour pokes out");
    click(app.$(lab + '[data-key="clip"]'));
    await tick();
    expect(app.$(lab).textContent).not.toContain("The header colour pokes out");
    expect(app.$(lab + "pre").textContent).toContain("overflow: hidden;");
  });

  it("says what each button sticker wins, and that three kinds are smaller than 44px", async () => {
    const app = start();
    const text = app.root.textContent;
    expect(text).toContain("sets only the background, the border and the shadow");
    expect(text).toContain("Three kinds are smaller on purpose");
    const lab = '[data-region="lab"] ';
    click(app.$(lab + '[data-key="primary"]')); click(app.$(lab + '[data-key="ghost"]'));
    await tick();
    expect(app.$(lab).textContent).toContain("Each sticker wins only the things it sets");
  });

  it("explains the extra helper classes and the readability numbers", () => {
    const app = start();
    const text = app.root.textContent;
    ["cl-hide-sm hides a thing on small screens", "4.5 to 1", "3 to 1", "a cl-row, or a cl-item in a list"].forEach((w) => expect(text).toContain(w));
  });

  it("the palette comes from Clementine's Settings and the paint pots follow", async () => {
    const app = start();
    app.theme.set({ palette: "mint" });
    await tick();
    expect(document.documentElement.getAttribute("data-palette")).toBe("mint");
    expect(app.root.textContent).toContain("Settings");
  });

  it("the Snack Votes makeover can be switched off and on", async () => {
    const app = start();
    expect(app.$$('[data-region="snackdemo"] .vote-bar').length).toBe(3);
    click(app.$('[data-action="kid.pretty"]'));
    await tick();
    expect(app.$$('[data-region="snackdemo"] .vote-bar').length).toBe(0);
  });

  it("pretending nobody has voted keeps every vote bar empty (no NaN)", async () => {
    const app = start();
    click(app.$('[data-action="kid.zero"]'));
    await tick();
    const widths = app.$$('[data-region="snackdemo"] .vote-bar > i').map((i) => i.getAttribute("style"));
    expect(widths.length).toBe(3);
    widths.forEach((w) => expect(w).toContain("width: 0%"));
    expect(app.$('[data-region="snackdemo"] .kid-demo').innerHTML).not.toContain("NaN");
    expect(app.$$('[data-region="snackdemo"] .cl-badge-warn').length).toBe(0);
  });

  it("the Snack Votes code the guide prints is safe and matches the CSS it uses", () => {
    expect(SNACK_CSS).toContain("transition: width 0.25s");
    const html = (strings, ...v) => strings.reduce((out, s, i) => out + s + (i < v.length ? (Array.isArray(v[i]) ? v[i].join("") : v[i]) : ""), "");
    const run = new Function("sorted", "html", SNACK_JS);
    const zero = run([{ id: "a", name: "A", votes: 0 }, { id: "b", name: "B", votes: 0 }], html);
    expect(zero).not.toContain("NaN");
    expect(zero).toContain("width: 0%");
    expect(zero).not.toContain("is-flash");
    const some = run([{ id: "a", name: "A", votes: 3 }, { id: "b", name: "B", votes: 1 }], html);
    expect(some).toContain("width: 75%");
    expect(some).toContain("is-flash");
  });

  it("has the Herbarium header strip and links to the neighbouring guides", () => {
    const app = start();
    expect(app.$('.herbarium-nav [aria-current="page"]').textContent).toContain("2");
    expect(app.$$(".herbarium-nav ol a").length).toBe(7);
    const hrefs = app.$$(".herbarium-foot a").map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(["herbarium-1-basics.html", "herbarium-3-bigger-apps.html"]);
  });
});

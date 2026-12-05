/* Tests for the Reading List showcase. They run against the built page (./build.sh docs/examples/showcase --tests),
   so they exercise the real framework + app together. Good examples of how to test a Clementine app. */

function startShowcase() {
  fakeStorage();                                  // never touch the real localStorage
  var app = Clementine.lastApp;
  app.start(mount(""));                           // render the app into an isolated sandbox
  Sour.cleanup(app.destroy);
  Sour.cleanup(Clementine.toast.clear);
  Sour.cleanup(Clementine.modal.closeAll);
  return app;
}
var titles = function (app) { return app.$$(".cl-item-title").map(function (n) { return n.textContent; }); };
var byText = function (root, sel, text) { return Array.prototype.filter.call(root.querySelectorAll(sel), function (n) { return n.textContent.trim() === text; })[0]; };
var settle = function () { return tick(); };

describe("showcase: list", function () {
  it("starts with three sample books and matching stats", function () {
    var app = startShowcase();
    expect(titles(app)).toEqual(["The Left Hand of Darkness", "Piranesi", "A Psalm for the Wild-Built"]);
    expect(app.$$(".book-stat strong").map(function (n) { return n.textContent; })).toEqual(["1", "1", "1"]);
    expect(app.updatedAt).toBe(0);                 // seed data must never outrank cloud data
  });

  it("cycles a book through want -> reading -> done -> want", async function () {
    var app = startShowcase();
    var btn = function () { return app.$$('[data-action="book.cycle"]')[2]; };   // "A Psalm ...", currently "want"
    click(btn()); await settle();
    expect(app.state.books[2].status).toBe("reading");
    click(btn()); await settle();
    expect(app.state.books[2].status).toBe("done");
    expect(app.$$(".cl-item")[2].className).toContain("is-done");
    click(btn()); await settle();
    expect(app.state.books[2].status).toBe("want");
  });

  it("filters by status with accessible pressed state", async function () {
    var app = startShowcase();
    click(byText(app.root, ".cl-chip", "Finished")); await settle();
    expect(titles(app)).toEqual(["The Left Hand of Darkness"]);
    expect(byText(app.root, ".cl-chip", "Finished").getAttribute("aria-pressed")).toBe("true");
    expect(byText(app.root, ".cl-chip", "All").getAttribute("aria-pressed")).toBe("false");
    click(byText(app.root, ".cl-chip", "All")); await settle();
    expect(titles(app)).toHaveLength(3);
  });

  it("searches title and author, shows an empty message, and keeps focus while typing (guardrail 1)", async function () {
    var app = startShowcase();
    var input = app.$("#q"); input.focus();
    type(app.$("#q"), "pira"); await settle();
    expect(titles(app)).toEqual(["Piranesi"]);
    expect(document.activeElement.id).toBe("q");                       // the controls region re-rendered, focus survived
    type(document.activeElement, "chambers"); await settle();
    expect(titles(app)).toEqual(["A Psalm for the Wild-Built"]);       // matches the author
    type(document.activeElement, "zzz"); await settle();
    expect(app.$(".cl-empty").textContent).toContain("No books match");
    expect(document.activeElement.id).toBe("q");
  });
});

describe("showcase: add, edit, delete", function () {
  function fill(app, v) {
    Object.keys(v).forEach(function (k) { var el = app.$("#book-form [name=" + k + "]"); if (el.tagName === "SELECT") change(el, v[k]); else type(el, v[k]); });
  }

  it("adds a book through the bottom-sheet form", async function () {
    var app = startShowcase();
    click(app.$('[data-action="book.new"]'));
    expect(app.$("#book-modal").classList.contains("open")).toBe(true);
    expect(app.$("#book-modal-title").textContent).toBe("Add book");
    await settle();
    expect(document.activeElement.name).toBe("title");
    fill(app, { title: "  Dune  ", author: "Frank Herbert", status: "reading", rating: "4", notes: "spice" });
    submit(app.$("#book-form")); await settle();
    expect(app.$("#book-modal").classList.contains("open")).toBe(false);
    expect(titles(app)[0]).toBe("Dune");                                // trimmed, newest first
    var b = app.state.books[0];
    expect([b.author, b.status, b.rating, b.notes]).toEqual(["Frank Herbert", "reading", 4, "spice"]);
    expect(app.$$(".book-stat strong")[1].textContent).toBe("2");
    expect(document.querySelector(".cl-toast").textContent).toBe("Book added");
    expect(app.$(".book-stars").getAttribute("aria-label")).toBe("4 of 5 stars");
  });

  it("the form is empty again the next time it opens", async function () {
    var app = startShowcase();
    click(app.$('[data-action="book.new"]')); fill(app, { title: "Draft" });
    click(app.$('#book-modal [data-action="modal.close"]'));            // Cancel
    expect(app.state.books).toHaveLength(3);
    click(app.$('[data-action="book.new"]'));
    expect(app.$("#book-form [name=title]").value).toBe("");
  });

  it("refuses an empty title, explains why, and keeps the sheet open", async function () {
    var app = startShowcase();
    click(app.$('[data-action="book.new"]'));
    submit(app.$("#book-form")); await settle();
    expect(app.$("#book-modal").classList.contains("open")).toBe(true);
    expect(app.$("#book-form .cl-field-error")).not.toBeNull();
    expect(app.state.books).toHaveLength(3);
  });

  it("edits an existing book in place", async function () {
    var app = startShowcase();
    click(app.$$('[data-action="book.edit"]')[1]);
    expect(app.$("#book-modal-title").textContent).toBe("Edit book");
    expect(app.$("#book-form [name=title]").value).toBe("Piranesi");
    fill(app, { title: "Piranesi (reread)", rating: "5" });
    submit(app.$("#book-form")); await settle();
    expect(app.state.books).toHaveLength(3);
    expect(titles(app)[1]).toBe("Piranesi (reread)");
    expect(app.state.books[1].rating).toBe(5);
  });

  it("deleting asks first; cancel keeps the book, confirm removes it", async function () {
    var app = startShowcase();
    click(app.$$('[data-action="book.delete"]')[0]);
    var dlg = document.querySelector(".cl-backdrop.open");
    expect(dlg.textContent).toContain("Delete “The Left Hand of Darkness”?");
    click(byText(dlg, "button", "Cancel")); await settle();
    expect(app.state.books).toHaveLength(3);
    click(app.$$('[data-action="book.delete"]')[0]);
    click(document.querySelector(".cl-backdrop.open .cl-btn-danger")); await settle();
    expect(titles(app)).toEqual(["Piranesi", "A Psalm for the Wild-Built"]);
    expect(document.querySelector(".cl-toast").textContent).toBe("Book deleted");
  });

  it("book titles are text, never markup", async function () {
    var app = startShowcase();
    app.state.books.unshift({ id: "x", title: "<img src=x onerror=window.__pwned=1>", author: "<b>a</b>", status: "want", rating: 0, notes: "", createdAt: 1, updatedAt: 1 });
    await settle();
    expect(app.$(".cl-item img")).toBeNull();
    expect(app.$(".cl-item-title").textContent).toContain("<img");
    expect(window.__pwned).toBeUndefined();
  });
});

describe("showcase: data", function () {
  it("keeps data across restarts but the filter and search are device-local", async function () {
    var app = startShowcase();
    app.state.books.unshift(Object.assign({ id: "n1", title: "New one", author: "", status: "want", rating: 0, notes: "", createdAt: 1, updatedAt: 1 }));
    app.state.ui.filter = "want";
    await settle();
    var saved = JSON.parse(localStorage.getItem("showcase:data"));
    expect(saved.state.books[0].title).toBe("New one");
    expect(saved.state.ui.filter).toBe("want");
    expect(app.snapshot().ui).toBeUndefined();                          // not in backups or sync
    expect(Clementine.backup.snapshot(app).state.ui).toBeUndefined();
    app.destroy(); app.start(mount(""));
    expect(app.state.books[0].title).toBe("New one");
    expect(app.state.ui.filter).toBe("want");
  });

  it("device-local changes (filter) do not count as data edits", async function () {
    var app = startShowcase();
    app.state.books[0].title = "edited"; await settle();
    var stamp = app.updatedAt;
    await sleep(5);
    app.state.ui.filter = "done"; await settle();
    expect(app.updatedAt).toBe(stamp);
  });

  it("downloads a backup through the Crate bridge and restores it", async function () {
    var app = startShowcase(), hub = fakeHub();
    click(app.$('[data-action="settings.open"]'));
    click(document.querySelector('[data-action="backup.download"]'));
    var b64 = hub.saveFile.calls[0][2], text = Clementine.base64.decode(b64);
    expect(JSON.parse(text).state.books).toHaveLength(3);
    app.state.books.splice(0, 3); await settle();
    expect(titles(app)).toEqual([]);
    Clementine.backup.restore(app, text, "replace"); await settle();
    expect(titles(app)).toHaveLength(3);
  });

  it("Settings: adds sample books, switches theme and palette", async function () {
    var app = startShowcase();
    click(app.$('[data-action="settings.open"]'));
    var dlg = document.querySelector(".cl-backdrop.open");
    expect(dlg.textContent).toContain("3 books on your list");
    click(byText(dlg, "button", "Add sample books")); await settle();
    expect(app.state.books).toHaveLength(6);
    expect(document.querySelector(".cl-backdrop.open").textContent).toContain("6 books on your list");
    click(document.querySelector('.cl-backdrop.open [data-mode="dark"]'));
    click(document.querySelector('.cl-backdrop.open [data-palette="lavender"]'));
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(document.documentElement.getAttribute("data-palette")).toBe("lavender");
    expect(JSON.parse(localStorage.getItem("showcase:clementine:theme"))).toEqual({ mode: "dark", palette: "lavender" });
  });
});

describe("showcase: sync with the custom 'demo' adapter", function () {
  it("a second device picks up data pushed by the first one", async function () {
    var app = startShowcase();
    app.state.books.unshift({ id: "s1", title: "Synced book", author: "", status: "want", rating: 0, notes: "", createdAt: 1, updatedAt: 1 });
    await settle();
    app.sync.configure({ provider: "demo", config: {} });
    var r = await app.sync.syncNow();
    expect(r.ok).toBe(true);
    var cloud = localStorage.getItem("showcase:demo-cloud"), syncCfg = localStorage.getItem("showcase:clementine:sync");
    expect(JSON.parse(cloud).state.books[0].title).toBe("Synced book");
    expect(JSON.parse(cloud).state.ui).toBeUndefined();                // device-local state never leaves the device
    app.destroy();

    // "device two": fresh storage that only knows the cloud and the sync settings
    var fs2 = fakeStorage(); fs2.setItem("showcase:demo-cloud", cloud); fs2.setItem("showcase:clementine:sync", syncCfg);
    app.start(mount(""));
    await waitFor(function () { return app.state.books.length && app.state.books[0].title === "Synced book"; });
    expect(app.updatedAt).toBe(JSON.parse(cloud).updatedAt);
  });

  it("the Settings sync form can connect the demo provider", async function () {
    var app = startShowcase();
    click(app.$('[data-action="settings.open"]'));
    var dlg = document.querySelector(".cl-backdrop.open");
    change(dlg.querySelector("#sync-provider"), "demo");
    submit(document.querySelector(".cl-backdrop.open form"));
    await waitFor(function () { return app.sync.configured() && localStorage.getItem("showcase:demo-cloud"); });
    expect(app.sync.provider()).toBe("demo");
  });
});

describe("showcase: phone layout and accessibility", function () {
  it("fits a 390px-wide phone without horizontal scrolling", function () {
    var app = startShowcase();
    expect(app.root.scrollWidth).toBeLessThan(391);
    app.state.books.unshift({ id: "l", title: "A very long title that must wrap instead of pushing the layout wider than the phone screen allows ".repeat(2), author: "Someone With A Rather Long Name", status: "want", rating: 5, notes: "notes ".repeat(30), createdAt: 1, updatedAt: 1 });
    app.flush();
    expect(app.root.scrollWidth).toBeLessThan(391);
  });

  it("touch targets are at least 44px (36px for compact list buttons)", function () {
    var app = startShowcase(), small = [];
    app.$$("button, select, input:not([type=hidden]), textarea").forEach(function (el) {
      if (el.closest(".cl-backdrop")) return;
      var h = el.getBoundingClientRect().height, compact = el.classList.contains("cl-btn-sm") || el.classList.contains("cl-chip");
      if (h < (compact ? 36 : 44)) small.push(el.outerHTML.slice(0, 70) + " -> " + Math.round(h) + "px");
    });
    expect(small).toEqual([]);
  });

  it("icon-only buttons have accessible names, and the modal is a labelled dialog", function () {
    var app = startShowcase();
    app.$$("button").forEach(function (b) {
      if (!b.textContent.trim() && !b.getAttribute("aria-label")) throw new Error("button without a name: " + b.outerHTML.slice(0, 80));
    });
    var m = app.$("#book-modal .cl-modal");
    expect(m.getAttribute("role")).toBe("dialog");
    expect(m.getAttribute("aria-modal")).toBe("true");
    expect(app.$("#" + m.getAttribute("aria-labelledby")).textContent).toBe("Add book");
  });

  it("every palette and mode renders readable text and buttons (computed styles, not just tokens)", function () {
    var app = startShowcase(), bad = [];
    var noMotion = document.createElement("style");                    // computed colours would lag behind CSS transitions
    noMotion.textContent = "*{transition:none !important;animation:none !important}";
    document.head.appendChild(noMotion); Sour.cleanup(function () { noMotion.remove(); });
    var bgOf = function (el) {
      for (var n = el; n; n = n.parentElement) { var c = getComputedStyle(n).backgroundColor; if (c && !/rgba\(.*, 0\)|transparent/.test(c)) return c; }
      return "rgb(255,255,255)";
    };
    Clementine.paletteNames.forEach(function (p) {
      ["light", "dark"].forEach(function (mode) {
        app.theme.set({ mode: mode, palette: p });
        [".cl-title", ".cl-item-title", ".cl-item-meta", ".cl-btn-primary", ".cl-chip", ".cl-btn-danger", ".cl-footer"].forEach(function (sel) {
          var el = app.$(sel); if (!el) return;
          var fg = getComputedStyle(el).color, bg = bgOf(el);
          if (Sour.contrast(fg, bg) < 4.5) bad.push(p + "/" + mode + " " + sel + " " + fg + " on " + bg + " = " + Sour.contrast(fg, bg).toFixed(2));
        });
      });
    });
    expect(bad).toEqual([]);
  });
});

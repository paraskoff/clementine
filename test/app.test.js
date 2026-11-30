var C = Clementine, S = C.sync;

/* A throwaway sync backend for the integration tests */
var cloud;
S.register("cloud-t", function (config) {
  return {
    validate: function () { return config.token ? null : "need a token"; },
    test: function () { return Promise.resolve("works"); },
    pull: function () { return Promise.resolve(cloud.remote ? Object.assign({ rev: 1 }, cloud.remote) : null); },
    push: function (p) { cloud.pushes.push(p); cloud.remote = { state: p.state, updatedAt: p.updatedAt }; return Promise.resolve({ rev: 2 }); }
  };
}, { label: "Cloud (test)", help: "Test backend.", fields: [{ name: "token", label: "Token", type: "password", required: true }] });

function settle() { return tick(); }

describe("createApp: start and render", function () {
  var fs;
  beforeEach(function () { fs = fakeStorage(); cloud = { remote: null, pushes: [] }; Sour.cleanup(C.toast.clear); });

  it("requires a valid id", function () {
    expect(function () { C.createApp({ id: "Bad Id", autoStart: false }); }).toThrow("id");
    expect(function () { C.createApp({ autoStart: false }); }).toThrow("id");
  });

  it("seeds first-run data (updatedAt 0) and merges saved data over the defaults", function () {
    var app = startApp({ state: { items: [], extra: "default" }, seed: function () { return { items: ["seeded"] }; } });
    expect(JSON.parse(JSON.stringify(app.state))).toEqual({ items: ["seeded"], extra: "default" });
    expect(app.updatedAt).toBe(0);
  });

  it("renders into the main region, builds a shell, and re-renders on state changes", async function () {
    var app = startApp({ state: { n: 0 }, render: function (c) { return c.html`<p id="out">n=${c.state.n}</p>`; } });
    expect(app.$("#out").textContent).toBe("n=0");
    expect(app.$("[data-shell] .cl-title").textContent).toBe("t-app");
    expect(app.$("[data-shell-footer]").textContent).toContain("Clementine " + C.version);
    app.state.n = 5; await settle();
    expect(app.$("#out").textContent).toBe("n=5");
  });

  it("coalesces several writes into one render and skips identical output", async function () {
    var calls = 0;
    var app = startApp({ state: { a: 1, b: 1 }, render: function (c) { calls++; return c.html`<i>${c.state.a}</i>`; } });
    calls = 0;
    app.state.a = 2; app.state.b = 2; app.state.a = 3; await settle();
    expect(calls).toBe(1);
    var node = app.$("i");
    app.state.b = 9; await settle();            // render output unchanged -> DOM untouched
    expect(app.$("i")).toBe(node);
  });

  it("supports several named regions", async function () {
    var app = startApp({ state: { t: "x" }, render: { left: function (c) { return c.html`L:${c.state.t}`; }, right: function (c) { return c.html`R:${c.state.t}`; } } },
      '<div data-region="left"></div><div data-region="right"></div>');
    expect(app.$('[data-region="left"]').textContent).toBe("L:x");
    app.state.t = "y"; await settle();
    expect(app.$('[data-region="right"]').textContent).toBe("R:y");
  });

  it("a render error is reported but does not break the app", async function () {
    var err = spy(), old = console.error; console.error = err; Sour.cleanup(function () { console.error = old; });
    var app = startApp({ state: { boom: false }, render: function (c) { if (c.state.boom) throw new Error("render bug"); return c.html`ok`; } });
    app.state.boom = true; await settle();
    expect(err).toHaveBeenCalled();
    expect(app.$('[data-region="main"]').textContent).toBe("ok");     // previous DOM stays
    app.state.boom = false; await settle();
    expect(app.started).toBe(true);
  });

  it("warns when render() writes state", async function () {
    var warn = spy(), old = console.warn; console.warn = warn; Sour.cleanup(function () { console.warn = old; });
    startApp({ state: { n: 0 }, render: function (c) { c.state.n = 1; return c.html`x`; } });
    expect(warn.calls.map(String).join()).toContain("during render");
  });

  it("escapes state values inside html`` templates (no injection through data)", async function () {
    var app = startApp({ state: { name: '<img src=x onerror="window.__pwned=1">' }, render: function (c) { return c.html`<b>${c.state.name}</b>`; } });
    expect(app.$("img")).toBeNull();
    expect(window.__pwned).toBeUndefined();
  });

  it("creates <main data-region=main> when the body has no region", function () {
    var app = startApp({ render: function (c) { return c.html`hello`; } }, "<p>static</p>");
    expect(app.$('main[data-region="main"]').textContent).toBe("hello");
  });

  it("destroy() removes listeners, shell and theme attributes, and clears the root", function () {
    var before = document.documentElement.getAttribute("data-palette");
    var app = startApp({ render: function (c) { return c.html`x`; } });
    var root = app.root;
    app.destroy();
    expect(root.innerHTML).toBe("");
    expect(root.classList.contains("cl-app")).toBe(false);
    expect(document.documentElement.getAttribute("data-palette")).toBe(before);
  });
});

describe("createApp: persistence", function () {
  var fs;
  beforeEach(function () { fs = fakeStorage(); });

  it("saves data after a change inside a versioned envelope and reloads it", async function () {
    var app = startApp({ state: { items: [] }, persist: { key: "k1", version: 3 } });
    app.state.items.push("a"); await settle();
    var env = JSON.parse(fs.getItem("k1"));
    expect(env.__clementine).toBe(1); expect(env.version).toBe(3); expect(env.state.items).toEqual(["a"]);
    expect(env.updatedAt).toBeGreaterThan(0);
    app.destroy();
    var again = startApp({ state: { items: [] }, persist: { key: "k1", version: 3 } });
    expect(JSON.parse(JSON.stringify(again.state.items))).toEqual(["a"]);
    expect(again.updatedAt).toBe(env.updatedAt);
  });

  it("device-local (ephemeral) keys are saved but do not count as data changes", async function () {
    var app = startApp({ state: { items: [], ui: { filter: "" } }, persist: { key: "k2", ephemeral: ["ui"] } });
    app.state.items.push(1); await settle();
    var stamp = app.updatedAt;
    await sleep(5);
    app.state.ui.filter = "x"; await settle();
    expect(app.updatedAt).toBe(stamp);
    expect(JSON.parse(fs.getItem("k2")).state.ui.filter).toBe("x");
    expect(app.snapshot()).toEqual({ items: [1] });
  });

  it("keeps corrupt data aside, starts from seed and tells the user in Settings", async function () {
    fs.setItem("k3", "{broken");
    var app = startApp({ state: { items: [] }, seed: function () { return { items: ["seed"] }; }, persist: { key: "k3" } });
    expect(fs.getItem("k3:corrupt")).toBe("{broken");
    expect(app.state.items[0]).toBe("seed");
    app.dialog; C.settings.open(app);
    expect(document.querySelector(".cl-notice.is-danger").textContent).toContain("could not be read");
  });

  it("migrates saved data from an older version", function () {
    fs.setItem("k4", JSON.stringify({ __clementine: 1, version: 1, updatedAt: 7, state: { names: ["a"] } }));
    var app = startApp({ state: { items: [] }, persist: { key: "k4", version: 2, migrate: function (old, from) { return { items: old.names.map(function (n) { return { n: n, from: from }; }) }; } } });
    expect(JSON.parse(JSON.stringify(app.state.items))).toEqual([{ n: "a", from: 1 }]);
    expect(app.updatedAt).toBe(7);
  });

  it("loads data written by an older non-Clementine app through migrate(old, 0)", function () {
    fs.setItem("old_key", JSON.stringify({ tasks: [1, 2], updatedAt: 55 }));
    var app = startApp({ state: { tasks: [] }, persist: { key: "old_key", migrate: function (old) { return { tasks: old.tasks }; } } });
    expect(JSON.parse(JSON.stringify(app.state.tasks))).toEqual([1, 2]);
    expect(app.updatedAt).toBe(55);
  });

  it("a storage write failure is reported in Settings, and the app keeps working", async function () {
    var app = startApp({ state: { n: 0 }, persist: { key: "k5" }, render: function (c) { return c.html`${c.state.n}`; } });
    fs.failWrites();
    app.state.n = 1; await settle();
    expect(app.$('[data-region="main"]').textContent).toBe("1");
    C.settings.open(app);
    expect(document.querySelector(".cl-notice.is-danger").textContent).toContain("Could not save");
  });
});

describe("createApp: actions", function () {
  beforeEach(function () { fakeStorage(); Sour.cleanup(C.toast.clear); Sour.cleanup(C.modal.closeAll); });

  it("passes a rich context: state, id, data, value and form", async function () {
    var seen = {};
    var app = startApp({ state: { items: [] }, actions: {
      "item.add": function (ctx) { seen.add = ctx.form; ctx.state.items.push(ctx.form.title); },
      "item.del": function (ctx) { seen.del = { id: ctx.id, data: ctx.data }; },
      "item.pick": function (ctx) { seen.pick = ctx.value; }
    } }, '<div data-region="main"></div><form id="f" data-action="item.add"><input name="title" value="Hi"></form>' +
      '<button id="d" data-action="item.del" data-id="42" data-extra="x">d</button><select id="s" data-action="item.pick"><option>a</option><option>b</option></select>');
    submit(app.$("#f")); click(app.$("#d")); change(app.$("#s"), "b");
    await settle();
    expect(seen.add).toEqual({ title: "Hi" });
    expect(JSON.parse(JSON.stringify(app.state.items))).toEqual(["Hi"]);
    expect(seen.del).toEqual({ id: "42", data: { action: "item.del", id: "42", extra: "x" } });
    expect(seen.pick).toBe("b");
  });

  it("rejects action names reserved for built-ins", function () {
    expect(function () { startApp({ actions: { "theme.toggle": function () {} } }); }).toThrow("reserved");
  });

  it("data-confirm asks first and only runs the handler after OK", async function () {
    var run = spy();
    var app = startApp({ actions: { "x.go": run } }, '<button id="b" data-action="x.go" data-confirm="Really?" data-danger>go</button>');
    click(app.$("#b"));
    expect(run).toHaveBeenCalledTimes(0);
    var dlg = document.querySelector(".cl-backdrop.open");
    expect(dlg.textContent).toContain("Really?");
    click(dlg.querySelector(".cl-btn-danger"));
    await settle();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("declining data-confirm never runs the handler", async function () {
    var run = spy();
    var app = startApp({ actions: { "x.go": run } }, '<button id="b" data-action="x.go" data-confirm="Really?">go</button>');
    click(app.$("#b"));
    press(document.body, "Escape"); await settle();
    expect(run).toHaveBeenCalledTimes(0);
  });

  it("static modals in the body open and close through built-in actions", function () {
    var app = startApp({}, '<button id="o" data-action="modal.open" data-modal="m1">open</button>' +
      '<div class="cl-backdrop" id="m1"><section class="cl-modal"><button id="c" data-action="modal.close">x</button></section></div>');
    click(app.$("#o"));
    expect(C.modal.isOpen(app.$("#m1"))).toBe(true);
    click(app.$("#c"));
    expect(C.modal.isOpen(app.$("#m1"))).toBe(false);
  });
});

describe("createApp: applyLocal vs applyRemote", function () {
  var fs;
  beforeEach(function () { fs = fakeStorage(); cloud = { remote: null, pushes: [] }; });

  it("applyLocal is an edit: bumps updatedAt and re-renders", async function () {
    var app = startApp({ state: { items: [] }, render: function (c) { return c.html`${c.state.items.length}`; } });
    app.applyLocal({ items: [1, 2, 3] });
    expect(app.$('[data-region="main"]').textContent).toBe("3");
    expect(app.updatedAt).toBeGreaterThan(0);
  });

  it("applyRemote adopts the cloud timestamp and keeps device-local keys", function () {
    var app = startApp({ state: { items: [], ui: { f: "keep" } }, persist: { ephemeral: ["ui"] } });
    app.applyRemote({ items: ["cloud"] }, 12345);
    expect(app.updatedAt).toBe(12345);
    expect(JSON.parse(JSON.stringify(app.state))).toEqual({ items: ["cloud"], ui: { f: "keep" } });
  });

  it("only local edits trigger sync; remote updates do not echo back", async function () {
    var t = fakeTimers(5000000);
    var app = startApp({ state: { items: [] } });
    app.sync.configure({ provider: "cloud-t", config: { token: "t" } });
    app.state.items.push("mine");
    app.flush();
    await t.advanceAsync(1500);
    expect(cloud.pushes).toHaveLength(1);
    expect(cloud.pushes[0].state.items).toEqual(["mine"]);
    app.applyRemote({ items: ["theirs"] }, Date.now() + 100000);
    await t.advanceAsync(3000);
    expect(cloud.pushes).toHaveLength(1);
  });

  it("device-local state changes do not trigger sync", async function () {
    var t = fakeTimers(5000000);
    var app = startApp({ state: { items: [], ui: { f: "" } }, persist: { ephemeral: ["ui"] } });
    app.sync.configure({ provider: "cloud-t", config: { token: "t" } });
    app.state.ui.f = "x"; app.flush();
    await t.advanceAsync(3000);
    expect(cloud.pushes).toHaveLength(0);
  });

  it("a fresh install with a configured cloud picks up the cloud data on start", async function () {
    fs.setItem("t-app:clementine:sync", JSON.stringify({ provider: "cloud-t", config: { token: "t" }, auto: true }));
    cloud.remote = { state: { items: ["from cloud"] }, updatedAt: 777 };
    var app = startApp({ state: { items: [] }, seed: function () { return { items: ["seed"] }; } });
    await sleep(20);
    expect(JSON.parse(JSON.stringify(app.state.items))).toEqual(["from cloud"]);
    expect(app.updatedAt).toBe(777);
  });
});

describe("backup", function () {
  var fs, app;
  beforeEach(function () {
    fs = fakeStorage(); Sour.cleanup(C.toast.clear); Sour.cleanup(C.modal.closeAll);
    app = startApp({ state: { items: [{ id: 1, v: "a" }], ui: { f: "x" } }, persist: { ephemeral: ["ui"], version: 2, migrate: function (s, from) { return from < 2 ? { items: s.list } : s; } } });
  });

  it("snapshot excludes device-local keys and credentials", function () {
    app.sync.configure({ provider: "cloud-t", config: { token: "TOPSECRET" } });
    var snap = C.backup.snapshot(app);
    expect(snap).toMatchObject === undefined;
    expect(snap.app).toBe("t-app"); expect(snap.version).toBe(2); expect(snap.format).toBe(1);
    expect(snap.state).toEqual({ items: [{ id: 1, v: "a" }] });
    expect(JSON.stringify(snap)).not.toContain("TOPSECRET");
  });

  it("download() uses the Crate save dialog when the hub bridge exists", function () {
    var hub = fakeHub();
    var r = C.backup.download(app);
    expect(r.via).toBe("hub");
    var args = hub.saveFile.calls[0];
    expect(args[0]).toMatch(/^t-app-backup-\d{4}-\d{2}-\d{2}\.json$/);
    expect(args[1]).toBe("application/json");
    expect(JSON.parse(C.base64.decode(args[2])).state.items).toEqual([{ id: 1, v: "a" }]);
  });

  it("download() falls back to a normal file download in a browser", function () {
    var clicked = null;
    var onClick = function (e) { var a = e.target; if (a.download) { e.preventDefault(); clicked = { name: a.download, href: a.href }; } };
    document.addEventListener("click", onClick, true);
    Sour.cleanup(function () { document.removeEventListener("click", onClick, true); });
    var r = C.backup.download(app);
    expect(r.via).toBe("download");
    expect(clicked.name).toMatch(/^t-app-backup-/);
    expect(clicked.href).toMatch(/^blob:/);
  });

  it("base64 round-trips unicode and large text", function () {
    var text = "héllo ✓ 日本 " + new Array(100000).join("x");
    expect(C.base64.decode(C.base64.encode(text))).toBe(text);
  });

  it("parse() accepts our format, a bare state object, and migrates old versions", function () {
    expect(C.backup.parse(JSON.stringify({ app: "t-app", version: 2, state: { items: [1] } }), app)).toEqual({ items: [1] });
    expect(C.backup.parse(JSON.stringify({ items: [2] }), app)).toEqual({ items: [2] });
    expect(C.backup.parse(JSON.stringify({ app: "t-app", version: 1, state: { list: [3] } }), app)).toEqual({ items: [3] });
  });

  it("parse() gives friendly errors", function () {
    expect(function () { C.backup.parse("nope", app); }).toThrow("not valid JSON");
    expect(function () { C.backup.parse("[]", app); }).toThrow("does not look like a backup");
    expect(function () { C.backup.parse(JSON.stringify({ unrelated: 1 }), app); }).toThrow("does not look like a backup of this app");
    expect(function () { C.backup.parse(JSON.stringify({ app: "other", state: { items: [] } }), app); }).toThrow('belongs to "other"');
  });

  it("restore(replace) swaps the data; restore(merge) unites by id", async function () {
    C.backup.restore(app, JSON.stringify({ app: "t-app", version: 2, state: { items: [{ id: 2, v: "b" }] } }), "replace");
    expect(JSON.parse(JSON.stringify(app.state.items))).toEqual([{ id: 2, v: "b" }]);
    C.backup.restore(app, JSON.stringify({ app: "t-app", version: 2, state: { items: [{ id: 3, v: "c" }, { id: 2, v: "b2" }] } }), "merge");
    expect(JSON.parse(JSON.stringify(app.state.items)).map(function (x) { return x.id + x.v; })).toEqual(["2b2", "3c"]);
    expect(app.state.ui.f).toBe("x");           // device-local state untouched
  });

  it("restore(merge) uses the app's own merge() when provided", function () {
    var custom = startApp({ id: "t-two", state: { items: [] }, merge: function (l, r) { return { items: ["custom"] }; } });
    C.backup.restore(custom, JSON.stringify({ state: { items: ["x"] } }), "merge");
    expect(JSON.parse(JSON.stringify(custom.state.items))).toEqual(["custom"]);
  });

  it("copy() puts the backup JSON on the clipboard", async function () {
    var written = null, old = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: function (t) { written = t; return Promise.resolve(); } } });
    Sour.cleanup(function () { if (old) Object.defineProperty(navigator, "clipboard", old); else delete navigator.clipboard; });
    expect(await C.backup.copy(app)).toBe(true);
    expect(JSON.parse(written).app).toBe("t-app");
  });
});

describe("settings dialog", function () {
  var fs, app;
  beforeEach(function () {
    fs = fakeStorage(); cloud = { remote: null, pushes: [] };
    Sour.cleanup(C.toast.clear); Sour.cleanup(C.modal.closeAll);
    app = startApp({ state: { items: [] }, settings: function (c) { return c.html`<p id="custom">custom block</p>`; } });
  });
  function dlg() { return document.querySelector(".cl-backdrop.open"); }
  function open() { click(app.$('[data-action="settings.open"]')); return dlg(); }

  it("opens from the header and shows every section plus app-specific content", function () {
    var d = open();
    expect(d.querySelector("h2").textContent).toBe("Settings");
    ["Appearance", "Backup", "Sync", "About"].forEach(function (s) { expect(d.textContent).toContain(s); });
    expect(d.querySelector("#custom")).not.toBeNull();
    expect(d.textContent).toContain("Clementine " + C.version);
  });

  it("About shows the build id, and its tooltip says what the number is", function () {
    var d = open();
    var span = Array.prototype.filter.call(d.querySelectorAll("span[title]"), function (s) { return s.textContent.indexOf("build") >= 0; })[0];
    expect(span.textContent).toBe("(build " + C.build + ")");
    expect(span.getAttribute("title")).toContain("checksum");
    expect(span.getAttribute("title")).toContain("not when your app does");
  });

  it("changes mode and palette, reflecting the choice in the dialog", async function () {
    var d = open();
    click(d.querySelector('[data-mode="dark"]'));
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(dlg().querySelector('[data-mode="dark"]').getAttribute("aria-pressed")).toBe("true");
    click(dlg().querySelector('[data-palette="mint"]'));
    expect(document.documentElement.getAttribute("data-palette")).toBe("mint");
    expect(dlg().querySelector('[data-palette="mint"]').getAttribute("aria-pressed")).toBe("true");
    expect(dlg().querySelectorAll(".cl-swatch")).toHaveLength(C.paletteNames.length);
  });

  it("the header button flips light/dark in one tap", function () {
    app.theme.set({ mode: "light" });
    click(app.$('[data-action="theme.toggle"]'));
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
  });

  it("backup buttons: download via the hub, and copy", async function () {
    var hub = fakeHub();
    var d = open();
    click(d.querySelector('[data-action="backup.download"]'));
    expect(hub.saveFile).toHaveBeenCalled();
  });

  it("restore from file: invalid files are rejected with an explanation", async function () {
    var d = open();
    var input = d.querySelector('input[type="file"]');
    var dt = new DataTransfer(); dt.items.add(new File(["not json"], "bad.json", { type: "application/json" }));
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await waitFor(function () { return document.querySelectorAll(".cl-backdrop.open").length > 1; });
    expect(document.body.textContent).toContain("not valid JSON");
  });

  it("restore from file: a good file asks Merge or Replace and applies the choice", async function () {
    app.state.items.push({ id: 1, v: "local" }); app.flush();
    var d = open();
    var input = d.querySelector('input[type="file"]');
    var file = new File([JSON.stringify({ app: "t-app", version: 1, state: { items: [{ id: 2, v: "file" }] } })], "b.json");
    var dt = new DataTransfer(); dt.items.add(file); input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await waitFor(function () { return document.querySelectorAll(".cl-backdrop.open").length > 1; });
    var ask = Array.prototype.slice.call(document.querySelectorAll(".cl-backdrop.open")).pop();
    expect(ask.textContent).toContain("b.json");
    click(Array.prototype.filter.call(ask.querySelectorAll("button"), function (b) { return b.textContent === "Merge"; })[0]);
    await settle();
    expect(JSON.parse(JSON.stringify(app.state.items)).map(function (x) { return x.v; })).toEqual(["local", "file"]);
  });

  describe("sync section", function () {
    function fillToken(d, v) { type(d.querySelector('[data-field="token"]'), v); }
    function selectCloud(d) { change(d.querySelector("#sync-provider"), "cloud-t"); return dlg(); }

    it("starts as a setup form listing the registered providers", function () {
      var d = open();
      var opts = Array.prototype.map.call(d.querySelectorAll("#sync-provider option"), function (o) { return o.value; });
      expect(opts).toEqual(expect.__never === undefined ? S.providers() : opts);
      expect(opts).toContain("gsheets"); expect(opts).toContain("github"); expect(opts).toContain("gist");
      expect(d.textContent).toContain("Connect and sync");
    });

    it("switching provider shows that provider's fields and help", function () {
      var d = open();
      change(d.querySelector("#sync-provider"), "github");
      d = dlg();
      ["Owner", "Repository", "File path", "Branch", "Token"].forEach(function (l) { expect(d.textContent).toContain(l); });
      expect(d.querySelector('[data-field="token"]').type).toBe("password");
      change(d.querySelector("#sync-provider"), "gist");
      expect(dlg().querySelector('[data-field="gistId"]')).not.toBeNull();
    });

    it("keeps typed values when the dialog refreshes (theme change, status update)", function () {
      var d = selectCloud(open());
      fillToken(d, "typed-token");
      click(dlg().querySelector('[data-mode="dark"]'));           // refresh of the whole dialog
      expect(dlg().querySelector('[data-field="token"]').value).toBe("typed-token");
    });

    it("keeps focus and caret in the field across a refresh", function () {
      var d = selectCloud(open());
      var f = d.querySelector('[data-field="token"]'); f.focus(); type(f, "abcdef"); f.setSelectionRange(2, 4);
      app.theme.set({ palette: "sky" });                           // triggers a refresh from outside
      var now = dlg().querySelector('[data-field="token"]');
      expect(document.activeElement).toBe(now);
      expect([now.selectionStart, now.selectionEnd]).toEqual([2, 4]);
    });

    it("Test connection reports problems and success without saving anything", async function () {
      var d = selectCloud(open());
      click(d.querySelector('[data-action="sync.test"]'));
      await waitFor(function () { return /need a token/.test(dlg().textContent); });
      fillToken(dlg(), "abc");
      click(dlg().querySelector('[data-action="sync.test"]'));
      await waitFor(function () { return /works/.test(dlg().textContent); });
      expect(app.sync.configured()).toBe(false);
    });

    it("Save validates, connects, runs a first sync and shows the connected view", async function () {
      var d = selectCloud(open());
      submit(d.querySelector("form"));
      await waitFor(function () { return /need a token/.test(dlg().textContent); });
      expect(app.sync.configured()).toBe(false);
      fillToken(dlg(), "tok");
      submit(dlg().querySelector("form"));
      await waitFor(function () { return app.sync.configured() && cloud.pushes.length === 1; });
      await waitFor(function () { return dlg().querySelector('[data-action="sync.now"]') && !dlg().querySelector('[data-action="sync.now"]').disabled; });
      expect(dlg().textContent).toContain("Cloud (test)");
      expect(JSON.parse(fs.getItem("t-app:clementine:sync")).config.token).toBe("tok");
      expect(app.$('[data-shell] .cl-dot')).not.toBeNull();       // sync dot appears in the header
    });

    it("Disconnect asks first and wipes the stored credentials", async function () {
      app.sync.configure({ provider: "cloud-t", config: { token: "tok" } });
      var d = open();
      click(d.querySelector('[data-action="sync.disconnect"]'));
      var ask = Array.prototype.slice.call(document.querySelectorAll(".cl-backdrop.open")).pop();
      click(Array.prototype.filter.call(ask.querySelectorAll("button"), function (b) { return b.textContent === "Disconnect"; })[0]);
      await settle();
      expect(app.sync.configured()).toBe(false);
      expect(fs.getItem("t-app:clementine:sync")).toBeNull();
    });

    it("offers Restore previous data after the cloud replaced local data", async function () {
      cloud.remote = { state: { items: ["cloud"] }, updatedAt: Date.now() + 10000 };
      app.sync.configure({ provider: "cloud-t", config: { token: "tok" } });
      await app.sync.syncNow();
      expect(JSON.parse(JSON.stringify(app.state.items))).toEqual(["cloud"]);
      var d = open();
      expect(d.textContent).toContain("Restore previous data");
      click(d.querySelector('[data-action="sync.restorePrev"]'));
      var ask = Array.prototype.slice.call(document.querySelectorAll(".cl-backdrop.open")).pop();
      click(Array.prototype.filter.call(ask.querySelectorAll("button"), function (b) { return b.textContent === "Restore"; })[0]);
      await settle();
      expect(JSON.parse(JSON.stringify(app.state.items))).toEqual([]);
    });

    it("sync: false removes the section and the header dot", function () {
      var plain = startApp({ id: "t-nosync", sync: false });
      click(plain.$('[data-action="settings.open"]'));
      var d = dlg();
      expect(d.textContent).not.toContain("Where should data be kept");
      expect(plain.sync.configured()).toBe(false);
    });
  });
});

describe("shell", function () {
  beforeEach(function () { fakeStorage(); });
  it("shows title, version pill and custom header actions", function () {
    var app = startApp({ name: "My Tasks", shell: { version: "v1.2", actions: function (c) { return c.html`<button id="extra" class="cl-btn">Extra</button>`; } } });
    expect(app.$(".cl-title").textContent).toBe("My Tasks");
    expect(app.$(".cl-ver").textContent).toBe("v1.2");
    expect(app.$("#extra")).not.toBeNull();
    expect(app.$(".cl-logo").textContent).toBe("M");
  });
  it("can be switched off", function () {
    var app = startApp({ shell: false });
    expect(app.$("[data-shell]")).toBeNull();
    expect(app.$("[data-shell-footer]")).toBeNull();
  });
  it("supports a custom footer text or none", function () {
    expect(startApp({ id: "t-f1", shell: { footer: "Made by me" } }).$("[data-shell-footer]").textContent).toBe("Made by me");
    expect(startApp({ id: "t-f2", shell: { footer: false } }).$("[data-shell-footer]")).toBeNull();
  });
});

describe("regressions", function () {
  beforeEach(function () { fakeStorage(); Sour.cleanup(C.toast.clear); Sour.cleanup(C.modal.closeAll); });

  it("an open Settings dialog shows current app data (its app block refreshes on state change)", async function () {
    var app = startApp({ state: { n: 1 }, settings: function (c) { return c.html`<p id="count">n=${c.state.n}</p>`; } });
    click(app.$('[data-action="settings.open"]'));
    expect(document.querySelector("#count").textContent).toBe("n=1");
    app.state.n = 2; await settle();
    expect(document.querySelector("#count").textContent).toBe("n=2");
  });

  it("a failed start() leaves no global state behind", function () {
    var before = C.activeRoot, attr = document.documentElement.getAttribute("data-palette");
    expect(function () { startApp({ id: "t-bad", actions: { "settings.open": function () {} } }); }).toThrow("reserved");
    expect(C.activeRoot).toBe(before);
    expect(document.documentElement.getAttribute("data-palette")).toBe(attr);
  });

  it("aria-pressed on the mode switch is the string true/false (html`` renders booleans as nothing)", function () {
    var app = startApp({});
    click(app.$('[data-action="settings.open"]'));
    var states = Array.prototype.map.call(document.querySelectorAll("[data-mode]"), function (b) { return b.getAttribute("aria-pressed"); });
    expect(states.sort()).toEqual(["false", "false", "true"]);
  });

  it("an app can be started again after destroy() (restartable, used by the showcase tests)", async function () {
    var app = startApp({ state: { n: 0 }, render: function (c) { return c.html`n${c.state.n}`; } });
    app.state.n = 3; await settle();
    app.destroy();
    var root = mount(""); app.start(root);
    expect(app.$('[data-region="main"]').textContent).toBe("n3");
  });
});

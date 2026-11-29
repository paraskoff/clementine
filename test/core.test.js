var C = Clementine;

describe("store", function () {
  it("keeps proxy identity stable (guardrail 2)", function () {
    var s = C.store({ items: [{ n: 1 }] });
    expect(s.state.items).toBe(s.state.items);
    expect(s.state.items[0]).toBe(s.state.items[0]);
    expect(s.state.items.indexOf(s.state.items[0])).toBe(0);
  });

  it("coalesces many writes into one notification", async function () {
    var s = C.store({ a: 1, list: [] }), calls = [];
    s.subscribe(function (info) { calls.push(info); });
    s.state.a = 2; s.state.a = 3; s.state.list.push(1); s.state.list.push(2);
    expect(calls).toHaveLength(0);          // nothing synchronous
    await tick();
    expect(calls).toEqual([{ data: true }]);
  });

  it("does not notify for no-op writes, but does for deletes and new keys", async function () {
    var s = C.store({ a: 1 }), n = 0;
    s.subscribe(function () { n++; });
    s.state.a = 1; await tick(); expect(n).toBe(0);
    s.state.b = 1; await tick(); expect(n).toBe(1);
    delete s.state.b; await tick(); expect(n).toBe(2);
  });

  it("reports ephemeral keys as non-data changes", async function () {
    var s = C.store({ items: [], ui: { open: false } }, { ephemeral: ["ui"] }), seen = [];
    s.subscribe(function (i) { seen.push(i.data); });
    s.state.ui.open = true; await tick();
    s.state.items.push(1); await tick();
    s.state.ui.open = false; s.state.items.push(2); await tick();   // mixed in one tick: data wins
    expect(seen).toEqual([false, true, true]);
  });

  it("stores raw objects even when a proxy is assigned", function () {
    var s = C.store({ draft: { t: 1 }, items: [] });
    s.state.items.push(s.state.draft);
    expect(s.raw().items[0]).toBe(s.raw().draft);
    expect(JSON.stringify(s.state)).toBe('{"draft":{"t":1},"items":[{"t":1}]}');
  });

  it("only wraps plain objects and arrays", function () {
    var d = new Date(0), s = C.store({ d: d });
    expect(s.state.d).toBe(d);
  });

  it("batch defers notification until the end", async function () {
    var s = C.store({ a: 0 }), n = 0;
    s.subscribe(function () { n++; });
    s.batch(function (st) { st.a = 1; st.a = 2; });
    await tick(); expect(n).toBe(1);
  });

  it("flush() runs pending notifications immediately", function () {
    var s = C.store({ a: 0 }), n = 0;
    s.subscribe(function () { n++; });
    s.state.a = 1; s.flush();
    expect(n).toBe(1);
  });

  it("replace() swaps contents but keeps ephemeral keys and the root proxy", async function () {
    var s = C.store({ items: [1], ui: { x: 1 } }, { ephemeral: ["ui"] }), root = s.state, seen = [];
    s.subscribe(function (i) { seen.push(i.data); });
    s.replace({ items: [9], extra: true });
    await tick();
    expect(s.state).toBe(root);
    expect(JSON.parse(JSON.stringify(s.state))).toEqual({ items: [9], ui: { x: 1 }, extra: true });
    expect(seen).toEqual([true]);
  });

  it("snapshot() is a deep copy without ephemeral keys", function () {
    var s = C.store({ items: [{ a: 1 }], ui: { x: 1 } }, { ephemeral: ["ui"] });
    var snap = s.snapshot();
    expect(snap).toEqual({ items: [{ a: 1 }] });
    s.state.items[0].a = 2;
    expect(snap.items[0].a).toBe(1);
  });

  it("warns when state is written during render", function () {
    var warn = spy(), old = console.warn; console.warn = warn;
    try {
      var s = C.store({ a: 1 });
      s.setRendering(true); s.state.a = 2; s.setRendering(false);
    } finally { console.warn = old; }
    expect(warn).toHaveBeenCalled();
    expect(String(warn.calls[0].join(" "))).toContain("during render");
  });

  it("isolates a failing subscriber", async function () {
    var s = C.store({ a: 0 }), ok = spy(), old = console.warn; console.warn = spy();
    try {
      s.subscribe(function () { throw new Error("bad"); });
      s.subscribe(ok);
      s.state.a = 1; await tick();
    } finally { console.warn = old; }
    expect(ok).toHaveBeenCalled();
  });
});

describe("html", function () {
  var html = C.html;
  it("escapes interpolated values (including attribute quotes)", function () {
    var evil = '<img src=x onerror="alert(1)"> & \'q\'';
    var out = String(html`<p title="${evil}">${evil}</p>`);
    expect(out).not.toContain("<img");
    expect(out).toContain("&lt;img");
    expect(out).toContain("&quot;");
    expect(out).toContain("&#39;");
    expect(out).toContain("&amp;");
  });
  it("joins arrays and keeps nested html raw", function () {
    var items = ["a", "<b>"].map(function (t) { return html`<li>${t}</li>`; });
    expect(String(html`<ul>${items}</ul>`)).toBe("<ul><li>a</li><li>&lt;b&gt;</li></ul>");
  });
  it("renders null, undefined and booleans as nothing; numbers as numbers", function () {
    expect(String(html`${null}|${undefined}|${false}|${true}|${0}|${5}`)).toBe("||||0|5");
  });
  it("html.raw opts out of escaping", function () {
    expect(String(html`<div>${html.raw("<i>ok</i>")}</div>`)).toBe("<div><i>ok</i></div>");
  });
  it("conditional rendering with && and ternaries composes", function () {
    var on = true;
    expect(String(html`${on && html`<b>x</b>`}${!on && html`<i>y</i>`}`)).toBe("<b>x</b>");
  });
  it("C.esc is the same escaper", function () { expect(C.esc("<&>")).toBe("&lt;&amp;&gt;"); });
});

describe("patch (guardrail 1)", function () {
  function region(inner) { return mount("<div id='r'>" + (inner || "") + "</div>").firstChild; }

  it("writes once and skips identical markup without touching the DOM", function () {
    var r = region();
    expect(C.patch(r, "<p>a</p>")).toBe(true);
    var p = r.firstChild;
    expect(C.patch(r, "<p>a</p>")).toBe(false);
    expect(r.firstChild).toBe(p);
    expect(C.patch(r, "<p>b</p>")).toBe(true);
    expect(r.textContent).toBe("b");
  });

  it("accepts html`` results", function () {
    var r = region(); C.patch(r, C.html`<b>${"x<"}</b>`);
    expect(r.innerHTML).toBe("<b>x&lt;</b>");
  });

  it("keeps focus and caret in an input matched by id", function () {
    var r = region(); C.patch(r, "<input id='q' value='hello world'>");
    var input = r.querySelector("#q"); input.focus(); input.setSelectionRange(2, 7);
    C.patch(r, "<h2>New heading</h2><input id='q' value='hello world'>");
    var now = r.querySelector("#q");
    expect(now).not.toBe(input);
    expect(document.activeElement).toBe(now);
    expect([now.selectionStart, now.selectionEnd]).toEqual([2, 7]);
  });

  it("keeps focus by data-key, then by position", function () {
    var r = region(); C.patch(r, "<div><button data-key='a'>A</button><button data-key='b'>B</button></div>");
    r.querySelector("[data-key=b]").focus();
    C.patch(r, "<div><button data-key='b'>B!</button><button data-key='a'>A</button></div>");
    expect(document.activeElement.textContent).toBe("B!");
    C.patch(r, "<div><button>1</button><button>2</button></div>");
    r.querySelectorAll("button")[1].focus();
    C.patch(r, "<div><button>1</button><button>two</button></div>");
    expect(document.activeElement.textContent).toBe("two");
  });

  it("restores scroll position of [data-keep] containers", function () {
    var r = region();
    var markup = function (t) { return "<div data-keep='list' style='height:50px;overflow:auto'><div style='height:500px'>" + t + "</div></div>"; };
    C.patch(r, markup("one"));
    r.firstChild.scrollTop = 120;
    C.patch(r, markup("two"));
    expect(r.firstChild.scrollTop).toBe(120);
  });

  it("does not steal focus that lives outside the region", function () {
    var m = mount("<input id='out'><div id='r'></div>");
    var out = m.querySelector("#out"), r = m.querySelector("#r");
    out.focus(); C.patch(r, "<p>x</p>");
    expect(document.activeElement).toBe(out);
  });
});

describe("storage", function () {
  var fs;
  beforeEach(function () { fs = fakeStorage(); });

  it("round-trips state inside a versioned envelope", function () {
    var p = C.persistence({ key: "app", version: 2 });
    expect(p.save({ a: [1] }, 123)).toBe(true);
    var env = JSON.parse(fs.getItem("app"));
    expect(env).toEqual({ __clementine: 1, version: 2, updatedAt: 123, state: { a: [1] } });
    expect(p.load()).toEqual({ state: { a: [1] }, updatedAt: 123, source: "storage" });
  });

  it("reports an empty store", function () {
    expect(C.persistence({ key: "app" }).load().source).toBe("empty");
  });

  it("migrates an older version", function () {
    fs.setItem("app", JSON.stringify({ __clementine: 1, version: 1, updatedAt: 5, state: { old: true } }));
    var migrate = spy(function (s, from) { return { migrated: s.old, from: from }; });
    var r = C.persistence({ key: "app", version: 2, migrate: migrate }).load();
    expect(migrate).toHaveBeenCalledWith({ old: true }, 1);
    expect(r).toEqual({ state: { migrated: true, from: 1 }, updatedAt: 5, source: "migrated" });
  });

  it("treats data without an envelope as legacy: migrate(old, 0), updatedAt taken from it", function () {
    fs.setItem("legacy", JSON.stringify({ projects: [1], updatedAt: 99 }));
    var r = C.persistence({ key: "legacy", version: 1, migrate: function (s) { return { projects: s.projects }; } }).load();
    expect(r.state).toEqual({ projects: [1] });
    expect(r.updatedAt).toBe(99);
  });

  it("keeps a copy of corrupt data instead of losing it", function () {
    fs.setItem("app", "{not json");
    var status = [], p = C.persistence({ key: "app", onStatus: function (s) { status.push(s.ok); } });
    var r = p.load();
    expect(r.source).toBe("corrupt");
    expect(fs.getItem("app:corrupt")).toBe("{not json");
    expect(status).toEqual([false]);
  });

  it("falls back when migrate throws", function () {
    fs.setItem("app", JSON.stringify({ x: 1 }));
    var r = C.persistence({ key: "app", migrate: function () { throw new Error("no"); } }).load();
    expect(r.source).toBe("corrupt");
  });

  it("save() reports quota errors instead of throwing", function () {
    var seen = [], p = C.persistence({ key: "app", onStatus: function (s) { seen.push(s); } });
    fs.failWrites();
    expect(p.save({ a: 1 }, 1)).toBe(false);
    expect(p.status().ok).toBe(false);
    expect(seen[0].message).toContain("Could not save");
    fs.failWrites(false);
    expect(p.save({ a: 1 }, 1)).toBe(true);
    expect(p.status().ok).toBe(true);
  });

  it("settingsStore never throws", function () {
    var st = C.settingsStore("k");
    expect(st.get("fb")).toBe("fb");
    expect(st.set({ a: 1 })).toBe(true);
    expect(st.get()).toEqual({ a: 1 });
    fs.failWrites();
    expect(st.set({ a: 2 })).toBe(false);
    fs.setItem = function () {};
    fs.getItem = function () { throw new Error("blocked"); };
    expect(st.get("fb")).toBe("fb");
  });
});

describe("dates", function () {
  var d = C.dates;
  it("formats and parses strictly", function () {
    expect(d.fmt(new Date(2025, 0, 5))).toBe("2025-01-05");
    expect(d.parse("2025-02-30")).toBeNull();
    expect(d.parse("2025-2-3")).toBeNull();
    expect(d.parse(null)).toBeNull();
    expect(d.fmt(d.parse("2024-02-29"))).toBe("2024-02-29");
  });
  it("adds days across month and year boundaries", function () {
    expect(d.addDays("2025-12-31", 1)).toBe("2026-01-01");
    expect(d.addDays("2025-03-01", -1)).toBe("2025-02-28");
  });
  it("adds months with end-of-month clamping", function () {
    expect(d.addMonths("2025-01-31", 1)).toBe("2025-02-28");
    expect(d.addMonths("2024-01-31", 1)).toBe("2024-02-29");
    expect(d.addMonths("2025-11-15", 3)).toBe("2026-02-15");
    expect(d.add("2024-02-29", 1, "years")).toBe("2025-02-28");
    expect(d.add("2025-01-01", 2, "weeks")).toBe("2025-01-15");
    expect(d.add("2025-01-01", 3, "days")).toBe("2025-01-04");
  });
  it("counts whole days even across daylight-saving changes", function () {
    expect(d.diffDays("2025-03-08", "2025-03-10")).toBe(2);
    expect(d.diffDays("2025-10-25", "2025-10-27")).toBe(2);
    expect(d.diffDays("2025-01-02", "2025-01-01")).toBe(-1);
    expect(isNaN(d.diffDays("x", "2025-01-01"))).toBe(true);
  });
  it("describes dates relative to today", function () {
    expect(d.relative("2025-06-10", "2025-06-10")).toBe("Today");
    expect(d.relative("2025-06-11", "2025-06-10")).toBe("Tomorrow");
    expect(d.relative("2025-06-09", "2025-06-10")).toBe("Yesterday");
    expect(d.relative("2025-06-15", "2025-06-10")).toBe("In 5 days");
    expect(d.relative("2025-06-01", "2025-06-10")).toBe("9 days ago");
    expect(d.relative("nope")).toBe("");
  });
  it("today() uses the (fakeable) clock", function () {
    fakeTimers(new Date(2030, 4, 6, 12).getTime());
    expect(d.today()).toBe("2030-05-06");
  });
  it("human() falls back to the raw text", function () {
    expect(d.human("garbage")).toBe("garbage");
    expect(d.human("2025-06-10")).toContain("2025");
  });
});

describe("actions (guardrail 3)", function () {
  var errSpy;
  beforeEach(function () { errSpy = spy(); var old = console.error; console.error = errSpy; cleanup(function () { console.error = old; C.toast && C.toast.clear(); }); });
  function cleanup(fn) { Sour.cleanup(fn); }

  function setup(markup, registry) {
    var root = mount(markup);
    var ctl = C.actions(root, registry, function (el, ev) { return { el: el, event: ev, id: el.dataset.id, value: el.type === "checkbox" ? el.checked : el.value }; });
    cleanup(ctl.destroy);
    return { root: root, ctl: ctl };
  }

  it("runs a handler for clicks on data-action elements, also for inner nodes", function () {
    var h = spy();
    var s = setup("<button data-action='go' data-id='7'><span id='in'>x</span></button>", { go: h });
    click(s.root.querySelector("#in"));
    expect(h).toHaveBeenCalledTimes(1);
    expect(h.calls[0][0].id).toBe("7");
  });

  it("keeps working after the markup is re-rendered", function () {
    var h = spy(), s = setup("<div id='r'><button data-action='go'>a</button></div>", { go: h });
    s.root.querySelector("#r").innerHTML = "<button data-action='go'>b</button>";
    click(s.root.querySelector("button"));
    expect(h).toHaveBeenCalledTimes(1);
  });

  it("uses the natural event per element type", function () {
    var log = [];
    var reg = { f: function () { log.push("submit"); }, s: function (c) { log.push("select:" + c.value); },
                c: function (c) { log.push("check:" + c.value); }, t: function (c) { log.push("text:" + c.value); },
                b: function () { log.push("click"); } };
    var s = setup("<form data-action='f'><input name='x' value='1'><button type='submit'>go</button></form>" +
      "<select data-action='s'><option value='a'>a</option><option value='b'>b</option></select>" +
      "<input id='ck' type='checkbox' data-action='c'><input id='tx' data-action='t'><button id='bt' data-action='b'>b</button>", reg);
    submit(s.root.querySelector("form"));
    change(s.root.querySelector("select"), "b");
    click(s.root.querySelector("#ck"));
    type(s.root.querySelector("#tx"), "hi");
    click(s.root.querySelector("#bt"));
    click(s.root.querySelector("select"));       // a click on a select must not trigger it
    expect(log).toEqual(["submit", "select:b", "check:true", "text:hi", "click"]);
  });

  it("data-on overrides the trigger event", function () {
    var h = spy();
    var s = setup("<input id='i' data-action='go' data-on='change'>", { go: h });
    type(s.root.querySelector("#i"), "x");
    expect(h).toHaveBeenCalledTimes(0);
    change(s.root.querySelector("#i"), "y");
    expect(h).toHaveBeenCalledTimes(1);
  });

  it("prevents default for submits and action links", function () {
    var seen = [];
    var s = setup("<form id='f' data-action='f'></form><a id='a' href='#nowhere' data-action='a'>x</a>", { f: function () {}, a: function () {} });
    s.root.addEventListener("submit", function (e) { seen.push("submit:" + e.defaultPrevented); });
    s.root.addEventListener("click", function (e) { seen.push("click:" + e.defaultPrevented); });
    submit(s.root.querySelector("#f")); click(s.root.querySelector("#a"));
    expect(seen).toEqual(["submit:true", "click:true"]);
  });

  it("an unknown action throws a clear error and logs it", function () {
    var s = setup("<button id='b' data-action='typo'>x</button>", {});
    expect(function () { s.ctl.run("typo", s.root.querySelector("#b"), {}); }).toThrow('Unknown action "typo"');
    expect(errSpy).toHaveBeenCalled();
  });

  it("an unknown action fails the click as an uncaught error (Sour reports it)", async function () {
    var res = await Sour.isolated(function () {
      it("clicks a typo", function () {
        var s = setup("<button id='b' data-action='typo'>x</button>", {});
        click(s.root.querySelector("#b"));
        return Sour.sleep(5);
      });
    });
    expect(res[0].status).toBe("fail");
    expect(res[0].error.message).toContain("Unknown action");
  });

  it("reports handler errors and rejected promises", async function () {
    var s = setup("<button id='a' data-action='boom'>x</button><button id='b' data-action='rej'>y</button>", {
      boom: function () { throw new Error("sync fail"); }, rej: function () { return Promise.reject(new Error("async fail")); } });
    expect(function () { s.ctl.run("boom", s.root.querySelector("#a"), {}); }).toThrow("sync fail");
    s.ctl.run("rej", s.root.querySelector("#b"), {});
    await tick();
    expect(errSpy.calls.map(String).join("|")).toContain("async fail");
  });

  it("destroy() removes the listeners", function () {
    var h = spy(), s = setup("<button data-action='go'>x</button>", { go: h });
    s.ctl.destroy();
    click(s.root.querySelector("button"));
    expect(h).toHaveBeenCalledTimes(0);
  });

  it("formData collects values, repeated names and checkboxes", function () {
    var m = mount("<form><input name='a' value='1'><input name='t' value='x'><input name='t' value='y'>" +
      "<input type='checkbox' name='on' checked><input type='checkbox' name='off'><textarea name='n'>hi</textarea></form>");
    expect(C.formData(m.querySelector("form"))).toEqual({ a: "1", t: ["x", "y"], on: true, off: false, n: "hi" });
  });
});

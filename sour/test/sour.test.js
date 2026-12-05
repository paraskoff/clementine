/* Sour's own self-tests. They run with Sour itself, so a green run means the runner works. */

function fails(fn, pattern) {
  var err = null;
  try { fn(); } catch (e) { err = e; }
  if (!err) throw new Error("expected the assertion to fail, but it passed");
  if (pattern && String(err.message).indexOf(pattern) < 0)
    throw new Error("failure message " + JSON.stringify(err.message) + " does not contain " + JSON.stringify(pattern));
}

describe("matchers", function () {
  it("toBe uses Object.is semantics", function () {
    expect(1).toBe(1);
    expect(NaN).toBe(NaN);
    fails(function () { expect(1).toBe(2); }, "to be 2");
  });
  it("toEqual compares deeply and ignores undefined props", function () {
    expect({ a: [1, { b: 2 }], c: undefined }).toEqual({ a: [1, { b: 2 }] });
    fails(function () { expect({ a: 1 }).toEqual({ a: 2 }); }, "received");
    expect(new Date(5)).toEqual(new Date(5));
    expect([1, 2]).not.toEqual([2, 1]);
  });
  it("truthiness and nullish matchers", function () {
    expect(1).toBeTruthy(); expect(0).toBeFalsy(); expect(null).toBeNull();
    expect(undefined).toBeUndefined(); expect(0).toBeDefined();
    fails(function () { expect(undefined).toBeDefined(); });
  });
  it("toContain works on strings and arrays (deep for arrays)", function () {
    expect("hello").toContain("ell"); expect([{ a: 1 }]).toContain({ a: 1 });
    fails(function () { expect([1]).toContain(2); });
  });
  it("toMatch, toHaveLength, numeric comparisons", function () {
    expect("abc").toMatch(/b/); expect([1, 2]).toHaveLength(2);
    expect(3).toBeGreaterThan(2); expect(1).toBeLessThan(2); expect(0.1 + 0.2).toBeCloseTo(0.3, 5);
    fails(function () { expect([1]).toHaveLength(3); }, "length 3");
  });
  it("toThrow checks message, regexp and class", function () {
    function boom() { throw new TypeError("kaboom"); }
    expect(boom).toThrow(); expect(boom).toThrow("kab"); expect(boom).toThrow(/boom/); expect(boom).toThrow(TypeError);
    fails(function () { expect(function () {}).toThrow(); }, "did not throw");
    fails(function () { expect(boom).toThrow("nope"); });
  });
  it(".not inverts and keeps good messages", function () {
    expect(1).not.toBe(2);
    fails(function () { expect(1).not.toBe(1); }, " not ");
  });
  it("resolves / rejects", async function () {
    await expect(Promise.resolve(5)).resolves.toBe(5);
    await expect(Promise.reject("bad")).rejects.toBe("bad");
    var threw = false;
    try { await expect(Promise.resolve(1)).rejects.toBe(1); } catch (e) { threw = true; }
    expect(threw).toBe(true);
  });
});

describe("runner", function () {
  it("reports passing, failing and skipped tests", async function () {
    var res = await Sour.isolated(function () {
      it("passes", function () {});
      it("fails", function () { expect(1).toBe(2); });
      it.skip("skipped", function () {});
      it("pending (no body)");
    });
    expect(res.map(function (r) { return r.status; })).toEqual(["pass", "fail", "skip", "skip"]);
    expect(res[1].error.message).toContain("to be 2");
  });

  it("runs hooks in the right order, outer before inner", async function () {
    var log = [];
    await Sour.isolated(function () {
      beforeAll(function () { log.push("beforeAll"); });
      afterAll(function () { log.push("afterAll"); });
      beforeEach(function () { log.push("outer-before"); });
      afterEach(function () { log.push("outer-after"); });
      describe("inner", function () {
        beforeEach(function () { log.push("inner-before"); });
        afterEach(function () { log.push("inner-after"); });
        it("t", function () { log.push("test"); });
      });
    });
    expect(log).toEqual(["beforeAll", "outer-before", "inner-before", "test", "inner-after", "outer-after", "afterAll"]);
  });

  it("supports async tests and fails on rejected promises", async function () {
    var res = await Sour.isolated(function () {
      it("async ok", async function () { await Sour.sleep(5); });
      it("async fail", async function () { await Sour.sleep(1); throw new Error("late"); });
    });
    expect(res[0].status).toBe("pass");
    expect(res[1].status).toBe("fail");
  });

  it("times out hanging tests", async function () {
    var old = Sour.timeout; Sour.timeout = 40;
    try {
      var res = await Sour.isolated(function () { it("hangs", function () { return new Promise(function () {}); }); });
      expect(res[0].status).toBe("fail");
      expect(res[0].error.message).toContain("Timeout");
    } finally { Sour.timeout = old; }
  });

  it("honours it.only and describe.skip", async function () {
    var res = await Sour.isolated(function () {
      it("a", function () {});
      it.only("b", function () {}); // lint-allow-only
      describe.skip("skipped suite", function () { it("c", function () {}); });
    });
    var by = {}; res.forEach(function (r) { by[r.name] = r.status; });
    expect(by).toEqual({ a: "skip", b: "pass", c: "skip" });
  });

  it("still runs afterEach and cleanups when a test fails", async function () {
    var log = [];
    await Sour.isolated(function () {
      afterEach(function () { log.push("after"); });
      it("fails", function () { Sour.cleanup(function () { log.push("cleanup"); }); throw new Error("x"); });
    });
    expect(log).toEqual(["after", "cleanup"]);
  });

  it("turns uncaught errors in timers into test failures", async function () {
    var res = await Sour.isolated(function () {
      it("stray", function () { Sour.real.setTimeout(function () { throw new Error("stray error"); }, 0); return Sour.sleep(20); });
    });
    expect(res[0].status).toBe("fail");
    expect(res[0].error.message).toContain("stray error");
  });
});

describe("spy", function () {
  it("records calls and results", function () {
    var s = spy(function (a, b) { return a + b; });
    expect(s(1, 2)).toBe(3);
    expect(s).toHaveBeenCalled(); expect(s).toHaveBeenCalledTimes(1); expect(s).toHaveBeenCalledWith(1, 2);
    expect(s.results[0].value).toBe(3);
    fails(function () { expect(s).toHaveBeenCalledWith(9); }, "called with");
  });
  it("can be stubbed and reset", function () {
    var s = spy().returns(7);
    expect(s()).toBe(7); s.reset(); expect(s.calls).toHaveLength(0);
    s.impl(function () { throw new Error("no"); });
    expect(function () { s(); }).toThrow("no"); expect(s.results[0].error.message).toBe("no");
  });
});

describe("fakeTimers", function () {
  it("controls setTimeout, setInterval and Date", function () {
    var t = fakeTimers(1000), log = [];
    setTimeout(function () { log.push("a"); }, 100);
    var id = setInterval(function () { log.push("i"); }, 40);
    expect(Date.now()).toBe(1000);
    t.advance(100);
    expect(log).toEqual(["i", "i", "a"]); // i@40, i@80, a@100
    expect(Date.now()).toBe(1100);
    expect(new Date().getTime()).toBe(1100);
    clearInterval(id); t.advance(500);
    expect(log).toHaveLength(3);
  });
  it("fires requestAnimationFrame and restores real timers", function () {
    var t = fakeTimers(), hit = 0, fake = setTimeout;
    requestAnimationFrame(function () { hit++; });
    t.advance(20); expect(hit).toBe(1);
    t.restore(); expect(setTimeout).not.toBe(fake);
  });
  it("advanceAsync lets promise continuations run between timers", async function () {
    var t = fakeTimers(), log = [];
    setTimeout(function () { Promise.resolve().then(function () { log.push("then"); setTimeout(function () { log.push("second"); }, 10); }); }, 10);
    await t.advanceAsync(30);
    expect(log).toEqual(["then", "second"]);
  });
});

describe("fakeStorage", function () {
  it("replaces localStorage with an in-memory store", function () {
    var fs = fakeStorage();
    localStorage.setItem("k", "v");
    expect(localStorage.getItem("k")).toBe("v"); expect(fs.dump()).toEqual({ k: "v" });
    expect(localStorage.length).toBe(1); expect(localStorage.getItem("x")).toBeNull();
    localStorage.removeItem("k"); expect(localStorage.length).toBe(0);
  });
  it("simulates quota errors", function () {
    var fs = fakeStorage({ quota: 10 });
    expect(function () { localStorage.setItem("big", "0123456789"); }).toThrow();
    fs.failWrites(); expect(function () { localStorage.setItem("a", "b"); }).toThrow();
  });
  it("is restored after the test (see next test)", function () { fakeStorage().setItem("leak", "1"); });
  it("does not leak into later tests", function () { expect(localStorage.getItem("leak")).toBeNull(); });
});

describe("fakeFetch", function () {
  it("serves routes and records requests", async function () {
    var ff = fakeFetch({
      "GET https://x.test/a": { json: { ok: 1 } },
      "POST https://x.test/*": function (req) { return { status: 201, json: { echo: req.json() } }; }
    });
    var r1 = await fetch("https://x.test/a");
    expect(r1.status).toBe(200); expect(await r1.json()).toEqual({ ok: 1 });
    var r2 = await fetch("https://x.test/b", { method: "POST", headers: { "X-Test": "1" }, body: JSON.stringify({ n: 2 }) });
    expect(r2.status).toBe(201); expect(await r2.json()).toEqual({ echo: { n: 2 } });
    expect(ff.calls).toHaveLength(2); expect(ff.calls[1].headers["x-test"]).toBe("1");
  });
  it("rejects like a network error for unknown routes and when offline", async function () {
    var ff = fakeFetch({ "GET https://x.test/a": { text: "hi" } });
    await expect(fetch("https://x.test/unknown")).rejects.toBeInstanceOf(TypeError);
    ff.offline = true;
    await expect(fetch("https://x.test/a")).rejects.toBeInstanceOf(TypeError);
  });
  it("supports response sequences and thrown errors", async function () {
    fakeFetch({ "GET https://x.test/s": [{ status: 500 }, { status: 200 }, new Error("boom")] });
    expect((await fetch("https://x.test/s")).status).toBe(500);
    expect((await fetch("https://x.test/s")).status).toBe(200);
    await expect(fetch("https://x.test/s")).rejects.toThrow("boom");
  });
});

describe("fakeHub", function () {
  it("installs and removes window.AndroidHub", function () {
    var hub = fakeHub();
    expect(window.AndroidHub).toBe(hub);
    window.AndroidHub.saveFile("a", "b", "c"); expect(hub.saveFile).toHaveBeenCalledWith("a", "b", "c");
  });
  it("is gone afterwards", function () { expect(window.AndroidHub).toBeUndefined(); });
});

describe("DOM helpers", function () {
  it("mount renders into an isolated sandbox and cleans up", function () {
    var m = mount("<button id='b'>Go</button>");
    expect(Sour.$("#b", m).textContent).toBe("Go");
    expect(Sour.$$("button", m)).toHaveLength(1);
  });
  it("sandbox from the previous test is gone", function () { expect(Sour.$("#b")).toBeNull(); });
  it("click, type, change, submit and press dispatch real events", function () {
    var m = mount("<form><input id='i' required><input id='c' type='checkbox'><button id='b' type='button'>x</button></form>");
    var seen = [];
    m.addEventListener("click", function (e) { seen.push("click:" + e.target.id); });
    m.addEventListener("input", function (e) { seen.push("input:" + e.target.value); });
    m.addEventListener("change", function (e) { seen.push("change:" + e.target.id + ":" + e.target.checked); });
    m.addEventListener("keydown", function (e) { seen.push("key:" + e.key); });
    m.querySelector("form").addEventListener("submit", function (e) { e.preventDefault(); seen.push("submit"); });
    click(Sour.$("#b", m)); type(Sour.$("#i", m), "hey"); change(Sour.$("#c", m), true);
    press(Sour.$("#i", m), "Escape"); submit(m.querySelector("form"));
    expect(seen).toEqual(["click:b", "input:hey", "change:c:true", "key:Escape", "submit"]);
  });
  it("submit respects form validation", function () {
    var m = mount("<form><input required></form>"), hit = false;
    m.querySelector("form").addEventListener("submit", function (e) { e.preventDefault(); hit = true; });
    submit(m.querySelector("form")); expect(hit).toBe(false);
  });
  it("click ignores disabled buttons", function () {
    var m = mount("<button disabled>x</button>"), hit = false;
    m.addEventListener("click", function () { hit = true; }); click(m.querySelector("button"));
    expect(hit).toBe(false);
  });
  it("tick waits for a frame; waitFor polls until the condition holds", async function () {
    var flag = false;
    Sour.real.setTimeout(function () { flag = true; }, 30);
    await waitFor(function () { return flag; }, 500);
    await tick();
  });
  it("waitFor retries thrown assertions and fails with the last error", async function () {
    var n = 0;
    await waitFor(function () { n++; expect(n).toBeGreaterThan(2); });
    var failed = false;
    try { await waitFor(function () { expect(1).toBe(2); }, 60); } catch (e) { failed = /to be 2/.test(e.message); }
    expect(failed).toBe(true);
  });
  it("snapshotHTML normalises whitespace", function () {
    var m = mount("<ul>\n  <li>a</li>\n  <li>b</li>\n</ul>");
    expect(snapshotHTML(m)).toBe("<ul><li>a</li><li>b</li></ul>");
  });
});

describe("contrast helpers", function () {
  it("computes WCAG ratios", function () {
    expect(Sour.contrast("#000000", "#ffffff")).toBeCloseTo(21, 1);
    expect(Sour.contrast("#fff", "#fff")).toBeCloseTo(1, 2);
  });
  it("expectContrast throws below the threshold", function () {
    expectContrast("#000", "#fff", 7);
    fails(function () { expectContrast("#777", "#888", 4.5, "label"); }, "label: contrast");
  });
});

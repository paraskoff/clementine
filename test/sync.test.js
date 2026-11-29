var C = Clementine, S = C.sync;

/* ---------- a controllable adapter, used to test the engine without HTTP ---------- */
var fake;
function resetFake() { fake = { remote: null, rev: 1, pushes: [], pulls: 0, pullError: null, pushError: null, pushErrorOnce: null }; }
S.register("fake", function (config) {
  return {
    validate: function () { return config.token ? null : "need a token"; },
    test: function () { return Promise.resolve("fine"); },
    pull: function () {
      fake.pulls++;
      if (fake.pullError) return Promise.reject(fake.pullError);
      return Promise.resolve(fake.remote ? Object.assign({ rev: fake.rev }, fake.remote) : null);
    },
    push: function (payload, rev) {
      var err = fake.pushErrorOnce || fake.pushError;
      if (fake.pushErrorOnce) fake.pushErrorOnce = null;
      if (err) return Promise.reject(err);
      fake.pushes.push({ payload: payload, rev: rev });
      fake.remote = { state: payload.state, updatedAt: payload.updatedAt };
      fake.rev++;
      return Promise.resolve({ rev: fake.rev });
    }
  };
}, { label: "Fake", fields: [] });

function netErr() { return S.error("network", "Could not reach the server."); }

describe("sync engine", function () {
  var app, eng, timers, fs;
  beforeEach(function () {
    resetFake(); fs = fakeStorage(); timers = fakeTimers(1000000);
    app = fakeApp({ items: ["local"] }, 500);
    eng = S.create(app, {});
    Sour.cleanup(eng.destroy);
    eng.configure({ provider: "fake", config: { token: "secret-token-123" } });
  });

  it("does nothing until configured", async function () {
    var other = fakeApp(); other.id = "other"; other.persistence = { key: "other:data" };
    var e2 = S.create(other, {}); Sour.cleanup(e2.destroy);
    expect(e2.configured()).toBe(false);
    expect((await e2.pull()).ok).toBe(false);
    expect(e2.status().state).toBe("off");
  });

  it("uploads local data when the cloud is empty", async function () {
    var r = await eng.pull();
    expect(r.ok).toBe(true);
    expect(fake.pushes).toHaveLength(1);
    expect(fake.pushes[0].payload).toEqual({ state: { items: ["local"] }, updatedAt: 500 });
    expect(eng.status().state).toBe("synced");
    expect(eng.status().lastSyncAt).toBe(1000000);
  });

  it("applies newer cloud data, keeps the cloud timestamp and does not echo it back", async function () {
    fake.remote = { state: { items: ["cloud"] }, updatedAt: 900 };
    var r = await eng.pull();
    expect(r.pulled).toBe(true);
    expect(app.calls).toEqual([["remote", { items: ["cloud"] }, 900]]);
    expect(fake.pushes).toHaveLength(0);
  });

  it("keeps the replaced local data so it can be restored", async function () {
    fake.remote = { state: { items: ["cloud"] }, updatedAt: 900 };
    await eng.pull();
    expect(eng.hasPrevious()).toBe(true);
    expect(JSON.parse(fs.getItem("t:data:prev")).state).toEqual({ items: ["local"] });
    expect(eng.restorePrevious()).toBe(true);
    expect(app.state).toEqual({ items: ["local"] });
    expect(app.calls[1][0]).toBe("local");     // restored as a new local edit, so it syncs up again
  });

  it("pushes when local data is newer", async function () {
    fake.remote = { state: { items: ["old"] }, updatedAt: 100 };
    await eng.pull();
    expect(fake.pushes).toHaveLength(1);
    expect(app.calls).toHaveLength(0);
    expect(fake.pushes[0].rev).toBe(1);          // revision from the pull is sent with the push
  });

  it("does nothing when both sides are equal", async function () {
    fake.remote = { state: { items: ["local"] }, updatedAt: 500 };
    var r = await eng.pull();
    expect(r.ok).toBe(true);
    expect(fake.pushes).toHaveLength(0);
    expect(app.calls).toHaveLength(0);
    expect(eng.status().message).toBe("Up to date");
  });

  it("a fresh device (seed data, updatedAt 0) takes the cloud data instead of overwriting it", async function () {
    var fresh = fakeApp({ items: ["seed"] }, 0), e2 = S.create(fresh, {}); Sour.cleanup(e2.destroy);
    e2.configure({ provider: "fake", config: { token: "t" } });
    fake.remote = { state: { items: ["cloud"] }, updatedAt: 1 };
    await e2.pull();
    expect(fresh.state).toEqual({ items: ["cloud"] });
  });

  it("goes offline on network errors and retries with backoff until it works", async function () {
    fake.pullError = netErr();
    var r = await eng.pull();
    expect(r.ok).toBe(false);
    expect(eng.status().state).toBe("offline");
    var before = fake.pulls;
    await timers.advanceAsync(5000);          // first retry after 5 s ... still failing
    expect(fake.pulls).toBe(before + 1);
    fake.pullError = null;
    await timers.advanceAsync(15000);         // second retry after 15 s ... works
    expect(eng.status().state).toBe("synced");
    expect(fake.pushes).toHaveLength(1);
    var after = fake.pulls;
    await timers.advanceAsync(600000);
    expect(fake.pulls).toBe(after);           // no more retries once synced
  });

  it("does not retry auth or configuration errors", async function () {
    fake.pullError = S.error("auth", "Token rejected");
    var r = await eng.pull();
    expect(r.code).toBe("auth");
    expect(eng.status().state).toBe("error");
    expect(timers.pending()).toBe(0);
  });

  it("recovers from a push conflict by re-reading the cloud once", async function () {
    fake.remote = { state: { items: ["old"] }, updatedAt: 100 };
    fake.pushErrorOnce = S.error("conflict", "changed meanwhile");
    var r = await eng.pull();
    expect(r.ok).toBe(true);
    expect(fake.pulls).toBe(2);
    expect(fake.pushes).toHaveLength(1);
  });

  it("gives up cleanly when a conflict repeats", async function () {
    fake.remote = { state: { items: ["old"] }, updatedAt: 100 };
    fake.pushError = S.error("conflict", "changed meanwhile");
    var r = await eng.pull();
    expect(r.ok).toBe(false);
    expect(r.code).toBe("conflict");
  });

  it("uses the app's merge() when the cloud is newer and local has real edits", async function () {
    var merged = S.create(app, { merge: function (l, r) { return { items: l.items.concat(r.items) }; } });
    Sour.cleanup(merged.destroy);
    merged.configure({ provider: "fake", config: { token: "t" } });
    fake.remote = { state: { items: ["cloud"] }, updatedAt: 900 };
    var r = await merged.pull();
    expect(r.merged).toBe(true);
    expect(app.state).toEqual({ items: ["local", "cloud"] });
    expect(fake.pushes).toHaveLength(1);
    expect(fake.pushes[0].payload.state).toEqual({ items: ["local", "cloud"] });
  });

  it("debounces change notifications into one sync", async function () {
    fake.remote = { state: { items: ["local"] }, updatedAt: 500 };
    eng.notifyChange(); eng.notifyChange(); eng.notifyChange();
    expect(fake.pulls).toBe(0);
    await timers.advanceAsync(1000); expect(fake.pulls).toBe(0);
    await timers.advanceAsync(300); expect(fake.pulls).toBe(1);
  });

  it("stays quiet when auto-sync is off", async function () {
    eng.configure({ provider: "fake", config: { token: "t" }, auto: false });
    eng.notifyChange();
    await timers.advanceAsync(5000);
    expect(fake.pulls).toBe(0);
    expect(eng.status().dirty).toBe(true);
    await eng.syncNow();
    expect(fake.pulls).toBe(1);
  });

  it("while offline, changes wait and sync as soon as the connection is back", async function () {
    var online = Object.getOwnPropertyDescriptor(Navigator.prototype, "onLine");
    Object.defineProperty(navigator, "onLine", { configurable: true, get: function () { return false; } });
    Sour.cleanup(function () { delete navigator.onLine; });
    eng.notifyChange();
    await timers.advanceAsync(3000);
    expect(fake.pulls).toBe(0);
    expect(eng.status().state).toBe("offline");
    delete navigator.onLine;
    window.dispatchEvent(new Event("online"));
    await timers.advanceAsync(10);
    expect(fake.pulls).toBe(1);
    expect(online).toBeDefined();
  });

  it("pulls when the app returns to the foreground, but only if the last sync is stale", async function () {
    await eng.pull();
    var base = fake.pulls;
    document.dispatchEvent(new Event("visibilitychange"));
    await timers.advanceAsync(5);
    expect(fake.pulls).toBe(base);            // synced a moment ago
    await timers.advanceAsync(61000);
    document.dispatchEvent(new Event("visibilitychange"));
    await timers.advanceAsync(5);
    expect(fake.pulls).toBe(base + 1);
  });

  it("never leaks the token into status or error messages", async function () {
    fake.pullError = new Error("failed for secret-token-123 at /x");
    var r = await eng.pull();
    expect(r.error).not.toContain("secret-token-123");
    expect(eng.status().message).toContain("***");
    var t = await eng.test({ provider: "fake", config: { token: "abc12345" } });
    expect(t.ok).toBe(true);
  });

  it("test() reports validation problems without touching data or the cloud", async function () {
    var r = await eng.test({ provider: "fake", config: {} });
    expect(r).toEqual({ ok: false, error: "need a token" });
    expect(fake.pulls).toBe(0);
    expect(app.calls).toHaveLength(0);
  });

  it("persists its configuration and disconnect() wipes it", function () {
    expect(JSON.parse(fs.getItem("t:clementine:sync")).provider).toBe("fake");
    var again = S.create(app, {}); Sour.cleanup(again.destroy);
    expect(again.configured()).toBe(true);
    eng.disconnect();
    expect(fs.getItem("t:clementine:sync")).toBeNull();
    expect(eng.configured()).toBe(false);
  });

  it("runs one sync at a time", async function () {
    var a = eng.pull(), b = eng.pull();
    await Promise.all([a, b]);
    expect(fake.pulls).toBe(1);
  });
});

describe("sync.mergeById", function () {
  it("unites arrays by id and prefers the newer updatedAt", function () {
    var local = { items: [{ id: 1, v: "a", updatedAt: 5 }, { id: 2, v: "only-local" }] };
    var remote = { items: [{ id: 1, v: "b", updatedAt: 9 }, { id: 3, v: "only-remote" }] };
    var m = S.mergeById(local, remote);
    expect(m.items.map(function (x) { return x.id + ":" + x.v; })).toEqual(["1:b", "2:only-local", "3:only-remote"]);
  });
  it("keeps the local item when it is newer", function () {
    var m = S.mergeById({ items: [{ id: 1, v: "a", updatedAt: 9 }] }, { items: [{ id: 1, v: "b", updatedAt: 5 }] });
    expect(m.items[0].v).toBe("a");
  });
  it("on equal or missing timestamps the remote wins unless told otherwise", function () {
    var l = { items: [{ id: 1, v: "a" }] }, r = { items: [{ id: 1, v: "b" }] };
    expect(S.mergeById(l, r).items[0].v).toBe("b");
    expect(S.mergeById(l, r, { remoteNewer: false }).items[0].v).toBe("a");
  });
  it("understands ISO date strings in updatedAt", function () {
    var m = S.mergeById({ items: [{ id: 1, v: "a", updatedAt: "2025-02-01T00:00:00Z" }] }, { items: [{ id: 1, v: "b", updatedAt: "2025-01-01T00:00:00Z" }] });
    expect(m.items[0].v).toBe("a");
  });
  it("takes non-list keys from the newer side and keeps keys only one side has", function () {
    var m = S.mergeById({ title: "L", onlyL: 1 }, { title: "R", onlyR: 2 });
    expect(m).toEqual({ title: "R", onlyL: 1, onlyR: 2 });
    expect(S.mergeById({ title: "L" }, { title: "R" }, { remoteNewer: false }).title).toBe("L");
  });
  it("falls back to the newer side for arrays without ids", function () {
    expect(S.mergeById({ tags: ["a"] }, { tags: ["b"] }).tags).toEqual(["b"]);
  });
});

describe("adapter: gsheets", function () {
  var url = "https://script.google.com/macros/s/ABC/exec", cfg = { url: url, token: "sheet-secret" };
  function adapter(over) { return S.__adapter("gsheets", Object.assign({}, cfg, over)); }

  it("validates url and token", function () {
    expect(adapter({ url: "http://evil.example" }).validate()).toContain("Apps Script");
    expect(adapter({ token: "" }).validate()).toContain("token");
    expect(adapter().validate()).toBeNull();
  });

  it("pull() returns null for an empty sheet and the state otherwise", async function () {
    var ff = fakeFetch({ ["POST " + url]: [jsonRes({ ok: true }), jsonRes({ ok: true, state: { items: [1] }, updatedAt: 42 })] });
    expect(await adapter().pull()).toBeNull();
    expect(await adapter().pull()).toEqual({ state: { items: [1] }, updatedAt: 42, rev: 42 });
    var req = ff.calls[0];
    expect(req.headers["content-type"]).toContain("text/plain");     // no CORS preflight
    expect(req.json()).toEqual({ token: "sheet-secret", action: "pull" });
  });

  it("push() sends the state and timestamp", async function () {
    var ff = fakeFetch({ ["POST " + url]: jsonRes({ ok: true }) });
    var r = await adapter().push({ state: { a: 1 }, updatedAt: 7 });
    expect(r).toEqual({ rev: 7 });
    expect(ff.calls[0].json()).toEqual({ token: "sheet-secret", action: "push", updatedAt: 7, state: { a: 1 } });
  });

  it("explains a web-page response and a rejected token without echoing the token", async function () {
    fakeFetch({ ["POST " + url]: [{ text: "<html>sign in</html>" }, jsonRes({ ok: false, error: "Invalid token" })] });
    await expect(adapter().pull()).rejects.toThrow("web page instead of JSON");
    var err; try { await adapter().pull(); } catch (e) { err = e; }
    expect(err.code).toBe("auth");
    expect(err.message).not.toContain("sheet-secret");
  });

  it("maps network failures to code network", async function () {
    var ff = fakeFetch({}); ff.offline = true;
    var err; try { await adapter().pull(); } catch (e) { err = e; }
    expect(err.code).toBe("network");
  });

  it("test() succeeds when the script answers ok", async function () {
    fakeFetch({ ["POST " + url]: jsonRes({ ok: true }) });
    expect(await adapter().test()).toContain("Connected");
  });
});

describe("adapter: github", function () {
  var base = "https://api.github.com/repos/me/data/contents/data/app.json";
  var cfg = { owner: "me", repo: "data", path: "data/app.json", token: "ghp_SECRET" };
  function adapter(over) { return S.__adapter("github", Object.assign({}, cfg, over)); }
  function content(doc) { return C.base64.encode(JSON.stringify(doc)); }

  it("validates required fields", function () {
    expect(adapter({ token: "" }).validate()).toContain("token");
    expect(adapter({ owner: "" }).validate()).toContain("owner");
    expect(adapter().validate()).toBeNull();
  });

  it("pull() decodes the file (UTF-8 safe) and returns the blob sha as revision", async function () {
    var ff = fakeFetch({ ["GET " + base]: jsonRes({ sha: "abc", encoding: "base64", content: content({ updatedAt: 5, state: { t: "héllo ✓ 日本" } }) }) });
    var r = await adapter().pull();
    expect(r).toEqual({ state: { t: "héllo ✓ 日本" }, updatedAt: 5, rev: "abc" });
    expect(ff.calls[0].headers.authorization).toBe("Bearer ghp_SECRET");
    expect(ff.calls[0].headers["x-github-api-version"]).toBeDefined();
  });

  it("pull() sends the branch as ?ref=", async function () {
    var ff = fakeFetch({ "GET https://api.github.com/repos/me/data/contents/data/app.json?ref=dev": jsonRes({ sha: "s", encoding: "base64", content: content({ state: {} }) }) });
    await adapter({ branch: "dev" }).pull();
    expect(ff.calls[0].url).toContain("?ref=dev");
  });

  it("pull() returns null when the file does not exist yet but the repo is readable", async function () {
    fakeFetch({ ["GET " + base]: { status: 404 }, "GET https://api.github.com/repos/me/data": jsonRes({ id: 1 }) });
    expect(await adapter().pull()).toBeNull();
  });

  it("pull() reports a missing repository instead of pretending the file is just absent", async function () {
    fakeFetch({ ["GET " + base]: { status: 404 }, "GET https://api.github.com/repos/me/data": { status: 404 } });
    await expect(adapter().pull()).rejects.toThrow("Repository not found");
  });

  it("pull() falls back to the raw media type for big files", async function () {
    var ff = fakeFetch({ ["GET " + base]: function (req) {
      return req.headers.accept.indexOf("raw") >= 0 ? { text: JSON.stringify({ updatedAt: 3, state: { big: true } }) } : jsonRes({ sha: "bigsha", encoding: "none", content: "" });
    } });
    var r = await adapter().pull();
    expect(r).toEqual({ state: { big: true }, updatedAt: 3, rev: "bigsha" });
    expect(ff.calls).toHaveLength(2);
  });

  it("push() creates the file on the first sync (no sha) and returns the new sha", async function () {
    var ff = fakeFetch({ ["PUT " + base]: jsonRes({ content: { sha: "new1" } }, 201) });
    var r = await adapter().push({ state: { a: "é" }, updatedAt: 9 }, null);
    expect(r).toEqual({ rev: "new1" });
    var body = ff.calls[0].json();
    expect(body.sha).toBeUndefined();
    expect(JSON.parse(C.base64.decode(body.content))).toEqual({ clementine: C.version, app: "t", updatedAt: 9, state: { a: "é" } });
  });

  it("push() updates with the previous sha and branch", async function () {
    var ff = fakeFetch({ ["PUT " + base]: jsonRes({ content: { sha: "new2" } }) });
    await adapter({ branch: "dev" }).push({ state: {}, updatedAt: 1 }, "old");
    var body = ff.calls[0].json();
    expect(body.sha).toBe("old"); expect(body.branch).toBe("dev");
  });

  it("a stale sha (409/422) becomes code conflict", async function () {
    fakeFetch({ ["PUT " + base]: { status: 409 } });
    var err; try { await adapter().push({ state: {}, updatedAt: 1 }, "stale"); } catch (e) { err = e; }
    expect(err.code).toBe("conflict");
  });

  it("explains auth failures without echoing the token", async function () {
    fakeFetch({ ["GET " + base]: { status: 401 } });
    var err; try { await adapter().pull(); } catch (e) { err = e; }
    expect(err.code).toBe("auth");
    expect(err.message).toContain("token");
    expect(err.message).not.toContain("ghp_SECRET");
  });

  it("test() tells whether the file exists", async function () {
    fakeFetch({ ["GET " + base]: jsonRes({ sha: "s", encoding: "base64", content: content({ state: {} }) }) });
    expect(await adapter().test()).toContain("Found");
    fakeFetch({ ["GET " + base]: { status: 404 }, "GET https://api.github.com/repos/me/data": jsonRes({}) });
    expect(await adapter().test()).toContain("will be created");
  });

  it("defaults the path to clementine-<app>.json", async function () {
    var ff = fakeFetch({ "PUT https://api.github.com/repos/me/data/contents/clementine-t.json": jsonRes({ content: { sha: "x" } }) });
    await adapter({ path: "" }).push({ state: {}, updatedAt: 1 }, null);
    expect(ff.calls[0].url).toContain("clementine-t.json");
  });
});

describe("adapter: gist", function () {
  var cfg = { gistId: "g1", token: "ghp_SECRET" };
  var gistUrl = "https://api.github.com/gists/g1";
  function adapter(over, saved) { return S.__adapter("gist", Object.assign({}, cfg, over), saved); }
  function gist(doc, version) {
    return { id: "g1", history: [{ version: version }], files: { "clementine-t.json": { content: JSON.stringify(doc) } } };
  }

  it("pull() without a gist id has nothing to read", async function () {
    var ff = fakeFetch({});
    expect(await adapter({ gistId: "" }).pull()).toBeNull();
    expect(ff.calls).toHaveLength(0);
  });

  it("pull() reads the file and uses the newest history version as revision", async function () {
    fakeFetch({ ["GET " + gistUrl]: jsonRes(gist({ updatedAt: 4, state: { a: 1 } }, "v1")) });
    expect(await adapter().pull()).toEqual({ state: { a: 1 }, updatedAt: 4, rev: "v1" });
  });

  it("pull() follows raw_url for truncated files", async function () {
    var g = gist({}, "v1"); g.files["clementine-t.json"] = { truncated: true, raw_url: "https://gist.githubusercontent.com/raw/x" };
    fakeFetch({ ["GET " + gistUrl]: jsonRes(g), "GET https://gist.githubusercontent.com/raw/x": { text: JSON.stringify({ updatedAt: 2, state: { big: 1 } }) } });
    expect((await adapter().pull()).state).toEqual({ big: 1 });
  });

  it("pull() treats a gist without our file as empty", async function () {
    fakeFetch({ ["GET " + gistUrl]: jsonRes({ id: "g1", history: [{ version: "v9" }], files: {} }) });
    expect(await adapter().pull()).toEqual({ state: null, rev: "v9" });
  });

  it("push() without an id creates a secret gist and remembers its id", async function () {
    var saved = [];
    var ff = fakeFetch({ "POST https://api.github.com/gists": jsonRes({ id: "newid", history: [{ version: "v1" }] }, 201) });
    var r = await adapter({ gistId: "" }, function (patch) { saved.push(patch); }).push({ state: { a: 1 }, updatedAt: 3 }, null);
    expect(r).toEqual({ rev: "v1" });
    expect(saved).toEqual([{ gistId: "newid" }]);
    var body = ff.calls[0].json();
    expect(body.public).toBe(false);
    expect(JSON.parse(body.files["clementine-t.json"].content).state).toEqual({ a: 1 });
  });

  it("push() checks the version first and patches when unchanged", async function () {
    var ff = fakeFetch({ ["GET " + gistUrl]: jsonRes(gist({}, "v1")), ["PATCH " + gistUrl]: jsonRes({ history: [{ version: "v2" }] }) });
    var r = await adapter().push({ state: { n: 1 }, updatedAt: 8 }, "v1");
    expect(r).toEqual({ rev: "v2" });
    expect(ff.calls.map(function (c) { return c.method; })).toEqual(["GET", "PATCH"]);
  });

  it("push() refuses to overwrite a version it has not seen (conflict)", async function () {
    var ff = fakeFetch({ ["GET " + gistUrl]: jsonRes(gist({}, "v7")), ["PATCH " + gistUrl]: jsonRes({}) });
    var err; try { await adapter().push({ state: {}, updatedAt: 1 }, "v1"); } catch (e) { err = e; }
    expect(err.code).toBe("conflict");
    expect(ff.calls.filter(function (c) { return c.method === "PATCH"; })).toHaveLength(0);
  });

  it("validates the token, explains 404/401 and never echoes the token", async function () {
    expect(adapter({ token: "" }).validate()).toContain("token");
    fakeFetch({ ["GET " + gistUrl]: [{ status: 404 }, { status: 401 }] });
    var e1, e2;
    try { await adapter().pull(); } catch (e) { e1 = e; }
    try { await adapter().pull(); } catch (e) { e2 = e; }
    expect(e1.message).toContain("Gist not found");
    expect(e2.code).toBe("auth");
    expect(e1.message + e2.message).not.toContain("ghp_SECRET");
  });

  it("test() works with and without a gist id", async function () {
    fakeFetch({ ["GET " + gistUrl]: jsonRes(gist({}, "v1")), "GET https://api.github.com/gists?per_page=1": jsonRes([]) });
    expect(await adapter().test()).toContain("Found");
    expect(await adapter({ gistId: "" }).test()).toContain("will be created");
  });
});

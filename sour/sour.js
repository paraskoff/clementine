/*! Sour 0.1.0 - a tiny in-page test framework (no Node, no build step). */
(function (global) {
  "use strict";

  // Real timers/APIs captured before any test can fake them.
  var real = {
    setTimeout: global.setTimeout.bind(global),
    clearTimeout: global.clearTimeout.bind(global),
    setInterval: global.setInterval.bind(global),
    clearInterval: global.clearInterval.bind(global),
    raf: (global.requestAnimationFrame || function (f) { return global.setTimeout(f, 16); }).bind(global),
    caf: (global.cancelAnimationFrame || global.clearTimeout).bind(global),
    Date: global.Date,
    fetch: global.fetch ? global.fetch.bind(global) : null
  };
  var slice = Function.prototype.call.bind(Array.prototype.slice);
  var Sour = { version: "0.1.0", timeout: 2000, manual: false };

  /* ------------------------------------------------- errors while the files load
     A test file that does not parse (or throws at the top level) never reaches `it()`, and the browser
     reports it to window "error" while no test is running. Keep those errors, name the file, and fail
     the run: otherwise a broken file looks like a run with fewer tests. The build puts
     `Sour.file(name, offset)` in its own <script> before each test file; `offset` is the number of
     page lines above the file's first line, so the line we print is the line in the file. */
  var loadErrors = [], loading = true, loadingFile = "", loadingOffset = 0, registered = 0, fileStart = 0;
  function closeFile() {
    if (loadingFile && registered === fileStart && !loadErrors.some(function (e) { return e.file === loadingFile; })) {
      loadErrors.push({ file: loadingFile, line: 0, col: 0,
        message: "this file registered no tests (is everything in it commented out, or inside a function that never runs?)" });
    }
    loadingFile = "";
  }
  Sour.file = function (name, offset) { closeFile(); loadingFile = name; loadingOffset = offset || 0; fileStart = registered; };

  /* ---------------------------------------------------------------- errors */
  function SourError(message) {
    var e = new Error(message);
    e.name = "SourError";
    return e;
  }

  /* ------------------------------------------------------------ formatting */
  function fmt(v, max) {
    var s;
    try {
      if (v === undefined) s = "undefined";
      else if (typeof v === "function") s = "[Function" + (v.name ? " " + v.name : "") + "]";
      else if (v && v.nodeType === 1) s = "<" + v.tagName.toLowerCase() + (v.id ? "#" + v.id : "") + ">";
      else if (v instanceof Error) s = "[" + v.name + ": " + v.message + "]";
      else {
        var seen = [];
        s = JSON.stringify(v, function (k, x) {
          if (x === undefined) return "[undefined]";
          if (typeof x === "function") return "[Function]";
          if (typeof x === "number" && x !== x) return "[NaN]";
          if (x && typeof x === "object") {
            if (seen.indexOf(x) >= 0) return "[Circular]";
            seen.push(x);
          }
          return x;
        });
        if (s === undefined) s = String(v);
      }
    } catch (e) { s = String(v); }
    max = max || 400;
    return s.length > max ? s.slice(0, max) + "..." : s;
  }

  function equals(a, b) {
    if (a === b || (a !== a && b !== b)) return true;
    if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
    if (a instanceof real.Date && b instanceof real.Date) return a.getTime() === b.getTime();
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    if (Array.isArray(a)) {
      if (a.length !== b.length) return false;
      for (var i = 0; i < a.length; i++) if (!equals(a[i], b[i])) return false;
      return true;
    }
    var ka = Object.keys(a).filter(function (k) { return a[k] !== undefined; });
    var kb = Object.keys(b).filter(function (k) { return b[k] !== undefined; });
    if (ka.length !== kb.length) return false;
    for (var j = 0; j < ka.length; j++) {
      if (!Object.prototype.hasOwnProperty.call(b, ka[j]) || !equals(a[ka[j]], b[ka[j]])) return false;
    }
    return true;
  }

  /* ----------------------------------------------------------------- suites */
  var root, cur, onlyMode, cleanups = [], currentRun = null;
  function newSuite(name, parent) {
    return { name: name, parent: parent, items: [], before: [], after: [], beforeAll: [], afterAll: [],
             skip: !!(parent && parent.skip), only: false };
  }
  function reset() { root = cur = newSuite("", null); onlyMode = false; }
  reset();

  function describe(name, fn, flag) {
    var s = newSuite(name, cur);
    if (flag === "skip") s.skip = true;
    if (flag === "only") s.only = onlyMode = true;
    cur.items.push({ suite: s });
    var prev = cur; cur = s;
    try { fn(); } finally { cur = prev; }
  }
  describe.skip = function (n, f) { describe(n, f, "skip"); };
  describe.only = function (n, f) { describe(n, f, "only"); };

  function it(name, fn, flag, timeout) {
    registered++;
    if (flag === "only") onlyMode = true;
    cur.items.push({ test: { name: name, fn: fn, suite: cur, only: flag === "only",
                             skip: flag === "skip" || !fn || cur.skip, timeout: timeout } });
  }
  it.skip = function (n, f, t) { it(n, f, "skip", t); };
  it.only = function (n, f, t) { it(n, f, "only", t); };

  function hook(kind) { return function (fn) { cur[kind].push(fn); }; }

  function chain(s) { var c = []; for (; s; s = s.parent) c.unshift(s); return c; }
  function fullName(t) {
    return chain(t.suite).map(function (s) { return s.name; }).filter(Boolean).concat(t.name).join(" › ");
  }
  function inOnly(t) { return t.only || chain(t.suite).some(function (s) { return s.only; }); }

  /* ----------------------------------------------------------------- runner */
  function withTimeout(fn, ms) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var timer = real.setTimeout(function () {
        if (!done) { done = true; reject(SourError("Timeout: test did not finish within " + ms + "ms")); }
      }, ms);
      function finish(err) {
        if (done) return;
        done = true; real.clearTimeout(timer);
        err ? reject(err) : resolve();
      }
      try {
        var r = fn();
        if (r && typeof r.then === "function") r.then(function () { finish(); }, finish);
        else finish();
      } catch (e) { finish(e); }
    });
  }

  async function runTest(t, opts) {
    var res = { name: t.name, fullName: fullName(t), status: "pass", error: null, ms: 0 };
    var skip = t.skip || (onlyMode && !inOnly(t)) || (opts.filter && !opts.filter(res.fullName));
    if (skip) { res.status = "skip"; return res; }
    var started = real.Date.now(), saved = cleanups, run = { errors: [] };
    cleanups = [];
    var prevRun = currentRun; currentRun = run;
    var failure = null, suites = chain(t.suite), i, j;
    try {
      for (i = 0; i < suites.length; i++)
        for (j = 0; j < suites[i].before.length; j++) await withTimeout(suites[i].before[j], Sour.timeout);
      await withTimeout(t.fn, t.timeout || Sour.timeout);
      await new Promise(function (r) { real.setTimeout(r, 0); }); // let stray async errors surface
      if (run.errors.length) throw run.errors[0];
    } catch (e) { failure = e; }
    for (i = suites.length - 1; i >= 0; i--)
      for (j = 0; j < suites[i].after.length; j++) {
        try { await withTimeout(suites[i].after[j], Sour.timeout); } catch (e) { failure = failure || e; }
      }
    while (cleanups.length) { try { cleanups.pop()(); } catch (e2) { failure = failure || e2; } }
    cleanups = saved; currentRun = prevRun;
    res.ms = real.Date.now() - started;
    if (failure) { res.status = "fail"; res.error = failure; }
    return res;
  }

  function hasRunnable(s) {
    return s.items.some(function (it2) { return it2.suite ? hasRunnable(it2.suite) : !it2.test.skip; });
  }

  async function runSuite(s, opts, out) {
    var i, runnable = hasRunnable(s);
    if (runnable) for (i = 0; i < s.beforeAll.length; i++) await withTimeout(s.beforeAll[i], Sour.timeout);
    for (i = 0; i < s.items.length; i++) {
      var item = s.items[i];
      if (item.suite) await runSuite(item.suite, opts, out);
      else {
        var r = await runTest(item.test, opts);
        out.push(r);
        if (opts.onResult) opts.onResult(r);
      }
    }
    if (runnable) for (i = 0; i < s.afterAll.length; i++) await withTimeout(s.afterAll[i], Sour.timeout);
  }

  async function runAll(opts) {
    var out = [];
    await runSuite(root, opts || {}, out);
    return out;
  }

  // Run tests defined inside `define` in a throwaway registry (used by Sour's own self-tests).
  async function isolated(define) {
    var saved = { root: root, cur: cur, only: onlyMode };
    reset();
    try { define(); return await runAll({}); }
    finally { root = saved.root; cur = saved.cur; onlyMode = saved.only; }
  }

  global.addEventListener("error", function (e) {
    if (currentRun) { currentRun.errors.push(e.error || SourError(e.message)); return; }
    if (!loading) return;
    var line = e.lineno || 0;
    if (loadingFile && loadingOffset && line > loadingOffset) line -= loadingOffset;
    loadErrors.push({ file: loadingFile || String(e.filename || "").split("/").pop() || "(a script)", line: line, col: e.colno || 0,
                      message: String(e.message || (e.error && e.error.message) || "error").replace(/^Uncaught /, "") });
  });
  global.addEventListener("unhandledrejection", function (e) {
    if (currentRun) currentRun.errors.push(e.reason instanceof Error ? e.reason : SourError("Unhandled rejection: " + fmt(e.reason)));
  });

  function cleanup(fn) { cleanups.push(fn); }

  /* ----------------------------------------------------------------- expect */
  var M = {
    toBe: function (a, e) { return [Object.is(a, e) || a === e, "to be " + fmt(e), e]; },
    toEqual: function (a, e) { return [equals(a, e), "to equal " + fmt(e), e]; },
    toBeTruthy: function (a) { return [!!a, "to be truthy"]; },
    toBeFalsy: function (a) { return [!a, "to be falsy"]; },
    toBeNull: function (a) { return [a === null, "to be null"]; },
    toBeUndefined: function (a) { return [a === undefined, "to be undefined"]; },
    toBeDefined: function (a) { return [a !== undefined, "to be defined"]; },
    toContain: function (a, e) {
      var ok = typeof a === "string" ? a.indexOf(e) >= 0 : Array.isArray(a) && a.some(function (x) { return equals(x, e); });
      return [ok, "to contain " + fmt(e)];
    },
    toMatch: function (a, re) { return [typeof a === "string" && (re instanceof RegExp ? re.test(a) : a.indexOf(re) >= 0), "to match " + String(re)]; },
    toHaveLength: function (a, n) { return [a != null && a.length === n, "to have length " + n + " (got " + (a == null ? a : a.length) + ")"]; },
    toBeGreaterThan: function (a, n) { return [a > n, "to be greater than " + n]; },
    toBeLessThan: function (a, n) { return [a < n, "to be less than " + n]; },
    toBeCloseTo: function (a, n, d) { return [Math.abs(a - n) < Math.pow(10, -(d == null ? 2 : d)) / 2, "to be close to " + n]; },
    toBeInstanceOf: function (a, C) { return [a instanceof C, "to be an instance of " + (C && C.name)]; },
    toThrow: function (fn, exp) {
      var thrown = null, did = false;
      try { fn(); } catch (e) { did = true; thrown = e; }
      var ok = did;
      if (did && exp !== undefined) {
        var msg = thrown && thrown.message != null ? String(thrown.message) : String(thrown);
        ok = exp instanceof RegExp ? exp.test(msg) : typeof exp === "function" ? thrown instanceof exp : msg.indexOf(exp) >= 0;
      }
      return [ok, "to throw" + (exp !== undefined ? " " + String(exp) : "") + (did ? " (threw " + fmt(thrown) + ")" : " (did not throw)")];
    },
    toHaveBeenCalled: function (s) { return [s.calls.length > 0, "to have been called"]; },
    toHaveBeenCalledTimes: function (s, n) { return [s.calls.length === n, "to have been called " + n + " time(s) (called " + s.calls.length + ")"]; },
    toHaveBeenCalledWith: function (s) {
      var want = slice(arguments, 1);
      return [s.calls.some(function (c) { return equals(c, want); }), "to have been called with " + fmt(want) + " (calls: " + fmt(s.calls) + ")"];
    }
  };

  function apply(name, actual, args, negate) {
    var r = M[name].apply(null, [actual].concat(args));
    if (r[0] === negate) {
      var e = SourError("Expected " + fmt(actual) + (negate ? " not " : " ") + r[1]);
      if (!negate && r.length > 2) { e.message += "\n  expected: " + fmt(r[2], 2000) + "\n  received: " + fmt(actual, 2000); }
      throw e;
    }
  }

  function matchers(get, negate, mode) {
    var o = {};
    Object.keys(M).forEach(function (name) {
      o[name] = function () {
        var args = slice(arguments);
        if (!mode) return apply(name, get(), args, negate);
        return Promise.resolve(get()).then(function (v) {
          if (mode === "rejects") throw SourError("Expected promise to reject, but it resolved with " + fmt(v));
          return apply(name, v, args, negate);
        }, function (err) {
          if (mode === "resolves") throw SourError("Expected promise to resolve, but it rejected with " + fmt(err));
          return apply(name, name === "toThrow" ? function () { throw err; } : err, args, negate);
        });
      };
    });
    return o;
  }

  function expect(actual) {
    var get = function () { return actual; };
    var o = matchers(get, false, null);
    o.not = matchers(get, true, null);
    o.resolves = matchers(get, false, "resolves");
    o.rejects = matchers(get, false, "rejects");
    return o;
  }

  /* ---------------------------------------------------------------- doubles */
  function spy(impl) {
    var f = function () {
      var args = slice(arguments);
      f.calls.push(args);
      try { var r = f._impl ? f._impl.apply(this, args) : undefined; f.results.push({ value: r }); return r; }
      catch (e) { f.results.push({ error: e }); throw e; }
    };
    f.calls = []; f.results = []; f._impl = impl;
    f.returns = function (v) { f._impl = function () { return v; }; return f; };
    f.impl = function (fn) { f._impl = fn; return f; };
    f.reset = function () { f.calls = []; f.results = []; return f; };
    return f;
  }

  function fakeTimers(start) {
    var now = start != null ? start : real.Date.now(), timers = [], seq = 0;
    var saved = { st: global.setTimeout, si: global.setInterval, ct: global.clearTimeout, ci: global.clearInterval,
                  raf: global.requestAnimationFrame, caf: global.cancelAnimationFrame, D: global.Date };
    function add(fn, delay, repeat, args) {
      var d = Math.max(0, +delay || 0), id = ++seq;
      timers.push({ id: id, at: now + d, fn: fn, args: args || [], repeat: repeat ? Math.max(1, d) : 0 });
      return id;
    }
    function clear(id) { timers = timers.filter(function (t) { return t.id !== id; }); }
    function FakeDate() {
      if (!(this instanceof FakeDate)) return new real.Date(now).toString();
      if (arguments.length === 0) return new real.Date(now);
      return new (Function.prototype.bind.apply(real.Date, [null].concat(slice(arguments))))();
    }
    FakeDate.prototype = real.Date.prototype;
    FakeDate.now = function () { return now; };
    FakeDate.parse = real.Date.parse; FakeDate.UTC = real.Date.UTC;
    global.setTimeout = function (fn, d) { return add(fn, d, false, slice(arguments, 2)); };
    global.setInterval = function (fn, d) { return add(fn, d, true, slice(arguments, 2)); };
    global.clearTimeout = global.clearInterval = global.cancelAnimationFrame = clear;
    global.requestAnimationFrame = function (fn) { return add(function () { fn(now); }, 16 - (now % 16), false); };
    global.Date = FakeDate;

    function next(limit) {
      var best = null;
      timers.forEach(function (t) { if (t.at <= limit && (!best || t.at < best.at || (t.at === best.at && t.id < best.id))) best = t; });
      return best;
    }
    function fire(t) {
      now = Math.max(now, t.at);
      if (t.repeat) t.at += t.repeat; else clear(t.id);
      t.fn.apply(global, t.args);
    }
    var ft = {
      now: function () { return now; },
      pending: function () { return timers.length; },
      advance: function (ms) {
        var limit = now + ms, n = 0, t;
        while ((t = next(limit)) && n++ < 10000) fire(t);
        now = limit;
      },
      advanceAsync: async function (ms) {
        var limit = now + ms, n = 0, t;
        await ft.flush();
        while ((t = next(limit)) && n++ < 10000) { fire(t); await ft.flush(); }
        now = limit;
      },
      flush: async function () { for (var i = 0; i < 8; i++) await Promise.resolve(); },
      runAll: function () { var n = 0, t; while ((t = next(Infinity)) && n++ < 10000) fire(t); },
      restore: function () {
        global.setTimeout = saved.st; global.setInterval = saved.si; global.clearTimeout = saved.ct;
        global.clearInterval = saved.ci; global.requestAnimationFrame = saved.raf;
        global.cancelAnimationFrame = saved.caf; global.Date = saved.D;
      }
    };
    cleanup(ft.restore);
    return ft;
  }

  function fakeStorage(opts) {
    opts = opts || {};
    var name = opts.name || "localStorage", data = {}, failWrites = false;
    var desc = Object.getOwnPropertyDescriptor(global, name);
    var fs = {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
      setItem: function (k, v) {
        if (failWrites) throw failWrites instanceof Error ? failWrites : new DOMException("Quota exceeded", "QuotaExceededError");
        var next = Object.assign({}, data); next[k] = String(v);
        if (opts.quota != null && Object.keys(next).reduce(function (n, x) { return n + x.length + next[x].length; }, 0) > opts.quota)
          throw new DOMException("Quota exceeded", "QuotaExceededError");
        data[k] = String(v);
      },
      removeItem: function (k) { delete data[k]; },
      clear: function () { data = {}; },
      key: function (i) { return Object.keys(data)[i] || null; },
      failWrites: function (v) { failWrites = v === undefined ? true : v; },
      dump: function () { return Object.assign({}, data); },
      restore: function () { if (desc) Object.defineProperty(global, name, desc); }
    };
    Object.defineProperty(fs, "length", { get: function () { return Object.keys(data).length; } });
    Object.defineProperty(global, name, { configurable: true, enumerable: true, get: function () { return fs; } });
    cleanup(fs.restore);
    return fs;
  }

  function fakeFetch(routes) {
    var saved = global.fetch, calls = [], table = [];
    var ff = { calls: calls, offline: false };
    ff.on = function (method, url, handler) {
      var re = url instanceof RegExp ? url : new RegExp("^" + String(url).replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$");
      table.push({ method: method.toUpperCase(), re: re, handler: handler });
      return ff;
    };
    Object.keys(routes || {}).forEach(function (key) {
      var m = /^(\S+)\s+(.+)$/.exec(key);
      ff.on(m ? m[1] : "*", m ? m[2] : key, routes[key]);
    });
    function toResponse(spec) {
      if (typeof Response !== "undefined" && spec instanceof Response) return spec;
      spec = spec || {};
      var status = spec.status || 200, headers = Object.assign({}, spec.headers);
      var body = spec.text !== undefined ? spec.text : spec.json !== undefined ? JSON.stringify(spec.json) : "";
      if (spec.json !== undefined && !headers["Content-Type"]) headers["Content-Type"] = "application/json";
      var empty = status === 204 || status === 205 || status === 304;
      return new Response(empty ? null : body, { status: status, headers: headers });
    }
    global.fetch = function (input, init) {
      init = init || {};
      var hdrs = {};
      if (init.headers) {
        if (typeof init.headers.forEach === "function" && !Array.isArray(init.headers)) init.headers.forEach(function (v, k) { hdrs[k.toLowerCase()] = v; });
        else Object.keys(init.headers).forEach(function (k) { hdrs[k.toLowerCase()] = init.headers[k]; });
      }
      var req = { url: String(input && input.url ? input.url : input), method: String(init.method || "GET").toUpperCase(),
                  headers: hdrs, body: init.body };
      req.json = function () { return JSON.parse(req.body); };
      calls.push(req);
      if (ff.offline) return Promise.reject(new TypeError("Failed to fetch"));
      var route = null;
      for (var i = 0; i < table.length; i++)
        if ((table[i].method === "*" || table[i].method === req.method) && table[i].re.test(req.url)) { route = table[i]; break; }
      if (!route) return Promise.reject(new TypeError("Failed to fetch (no fake route for " + req.method + " " + req.url + ")"));
      var h = route.handler;
      if (Array.isArray(h)) h = h.length > 1 ? h.shift() : h[0];
      return Promise.resolve(typeof h === "function" ? h(req) : h).then(function (spec) {
        if (spec instanceof Error) throw spec;
        return toResponse(spec);
      });
    };
    ff.reset = function () { calls.length = 0; };
    ff.restore = function () { global.fetch = saved; };
    cleanup(ff.restore);
    return ff;
  }

  function fakeHub(methods) {
    var saved = global.AndroidHub, hub = Object.assign({ saveFile: spy() }, methods);
    global.AndroidHub = hub;
    cleanup(function () { if (saved === undefined) delete global.AndroidHub; else global.AndroidHub = saved; });
    return hub;
  }

  /* ------------------------------------------------------------ DOM helpers */
  var sandbox = null;
  function mount(content) {
    if (!sandbox || !sandbox.parentNode) {
      sandbox = document.createElement("div");
      sandbox.id = "sour-sandbox";
      sandbox.style.cssText = "position:absolute;left:-10000px;top:0;width:390px;";
      document.body.appendChild(sandbox);
    }
    var el = document.createElement("div");
    if (typeof content === "string") el.innerHTML = content; else if (content) el.appendChild(content);
    sandbox.appendChild(el);
    cleanup(function () { if (el.parentNode) el.parentNode.removeChild(el); });
    return el;
  }
  function $(sel, rootEl) { return (rootEl || document).querySelector(sel); }
  function $$(sel, rootEl) { return slice((rootEl || document).querySelectorAll(sel)); }
  function click(el) { if (!el) throw SourError("click(): element not found"); if (!el.disabled) el.click(); }
  function type(el, text) {
    if (!el) throw SourError("type(): element not found");
    el.focus(); el.value = text; el.dispatchEvent(new Event("input", { bubbles: true }));
  }
  function change(el, value) {
    if (!el) throw SourError("change(): element not found");
    if (el.type === "checkbox" || el.type === "radio") el.checked = !!value; else el.value = value;
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function submit(form) {
    if (!form) throw SourError("submit(): form not found");
    if (form.requestSubmit) form.requestSubmit(); else form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  }
  function press(el, key) {
    (el || document.activeElement || document.body).dispatchEvent(new KeyboardEvent("keydown", { key: key, bubbles: true, cancelable: true }));
  }
  function tick() {
    return new Promise(function (resolve) {
      var done = false;
      function go() { if (!done) { done = true; real.setTimeout(resolve, 8); } } // margin: earlier 0ms timers fire first
      real.raf(go); real.setTimeout(go, 40); // rAF may never fire (hidden tab, headless virtual time)
    });
  }
  function sleep(ms) { return new Promise(function (r) { real.setTimeout(r, ms); }); }
  async function waitFor(fn, ms) {
    var end = real.Date.now() + (ms || 1500), last;
    for (;;) {
      try { var v = fn(); if (v !== false && v !== null) return v; last = SourError("waitFor(): condition not met"); }
      catch (e) { last = e; }
      if (real.Date.now() > end) throw last;
      await sleep(10);
    }
  }
  function snapshotHTML(el) { return el.innerHTML.replace(/>\s+</g, "><").replace(/\s+/g, " ").trim(); }

  /* --------------------------------------------------------------- contrast */
  function parseColor(c) {
    c = String(c).trim();
    var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c);
    if (m) {
      var h = m[1].length === 3 ? m[1].replace(/./g, "$&$&") : m[1];
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    }
    m = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i.exec(c);
    if (m) return [+m[1], +m[2], +m[3]];
    throw SourError("Cannot parse color: " + c);
  }
  function luminance(rgb) {
    var v = rgb.map(function (x) { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  }
  function contrast(fg, bg) {
    var a = luminance(parseColor(fg)), b = luminance(parseColor(bg));
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }
  function expectContrast(fg, bg, min, label) {
    var r = contrast(fg, bg);
    if (r < min) throw SourError((label ? label + ": " : "") + "contrast " + fg + " on " + bg + " is " + r.toFixed(2) + ", needs >= " + min);
    return r;
  }

  /* --------------------------------------------------------------- reporter */
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function errText(e) {
    var s = (e && e.message) || String(e);
    if (e && e.name && e.name !== "SourError") s = e.name + ": " + s;
    return s;
  }

  async function autorun() {
    closeFile(); loading = false;
    var params = new URLSearchParams(global.location.search), grep = (params.get("grep") || "").toLowerCase();
    var failedOnly = params.get("failed") === "1", prevFailed = [];
    try { prevFailed = JSON.parse(global.sessionStorage.getItem("sour:failed") || "[]"); } catch (e) { /* ignore */ }
    var box = el("div", "sour-report"); box.id = "sour-report";
    var head = el("div", "sour-head"), title = el("h1", "sour-title", "Sour"), sum = el("div", "sour-sum", "running...");
    var bar = el("div", "sour-actions"), tree = el("div", "sour-tree");
    var again = el("button", "sour-btn", "Run again"), failBtn = el("button", "sour-btn", "Re-run failed");
    again.onclick = function () { global.location.search = grep ? "?grep=" + encodeURIComponent(grep) : ""; };
    failBtn.onclick = function () { global.location.search = "?failed=1"; };
    bar.append(again, failBtn); head.append(title, sum, bar);
    box.append(head, tree);
    document.body.insertBefore(box, document.body.firstChild);

    var lastSuite = null, started = real.Date.now(), counts = { pass: 0, fail: 0, skip: 0 }, results = [];
    function show(r) {
        counts[r.status]++; results.push(r);
        var parts = r.fullName.split(" › "), suiteName = parts.slice(0, -1).join(" › ");
        if (suiteName !== lastSuite) { tree.appendChild(el("div", "sour-suite", suiteName || "(top level)")); lastSuite = suiteName; }
        var row = el("div", "sour-row sour-" + r.status);
        row.append(el("span", "sour-mark", r.status === "pass" ? "✓" : r.status === "fail" ? "✗" : "–"),
                   el("span", "sour-name", r.name), el("span", "sour-ms", r.status === "skip" ? "" : r.ms + "ms"));
        tree.appendChild(row);
        if (r.error) tree.appendChild(el("pre", "sour-err", errText(r.error) + (r.error.stack && r.error.name !== "SourError" ? "\n" + r.error.stack : "")));
        sum.textContent = counts.pass + " passed, " + counts.fail + " failed, " + counts.skip + " skipped";
        box.className = "sour-report" + (counts.fail ? " sour-bad" : "");
    }
    loadErrors.forEach(function (le) {
      var where = le.file + (le.line ? ":" + le.line + (le.col ? ":" + le.col : "") : "");
      var label = "LOAD ERROR " + where;
      show({ name: label, fullName: label, status: "fail", error: SourError(le.message), ms: 0 });
    });
    var res = await runAll({
      filter: function (name) {
        if (failedOnly) return prevFailed.indexOf(name) >= 0;
        return !grep || name.toLowerCase().indexOf(grep) >= 0;
      },
      onResult: show
    });
    var ms = real.Date.now() - started, total = res.length;
    try {
      global.sessionStorage.setItem("sour:failed", JSON.stringify(res.filter(function (r) { return r.status === "fail"; }).map(function (r) { return r.fullName; })));
    } catch (e) { /* ignore */ }
    var line = "passed=" + counts.pass + " failed=" + counts.fail + " skipped=" + counts.skip + " total=" + total + " ms=" + ms + " loaderrors=" + loadErrors.length;
    sum.textContent = counts.pass + " passed, " + counts.fail + " failed, " + counts.skip + " skipped (" + ms + "ms)";
    box.className = "sour-report sour-done" + (counts.fail ? " sour-bad" : " sour-good");
    var text = [];
    results.forEach(function (r) {
      text.push("SOUR| " + (r.status === "pass" ? "ok   " : r.status === "fail" ? "FAIL " : "skip ") + r.fullName);
      if (r.error) errText(r.error).split("\n").forEach(function (l) { text.push("SOUR|        " + l); });
    });
    text.push("SOUR| RESULT " + line);
    var out = document.createElement("script");
    out.type = "text/plain"; out.id = "sour-text";
    out.textContent = "\n" + text.join("\n").replace(/<\/(script)/gi, "<\\/$1") + "\n";
    document.body.appendChild(out);
    document.body.setAttribute("data-sour-result", line);
    document.title = (counts.fail ? "FAIL " : "OK ") + document.title;
    console.log("[sour] " + line);
  }

  Sour.start = autorun;
  global.addEventListener("load", function () { if (!Sour.manual) real.setTimeout(autorun, 0); });

  Object.assign(Sour, {
    describe: describe, it: it, test: it, expect: expect, spy: spy, cleanup: cleanup, isolated: isolated,
    beforeEach: hook("before"), afterEach: hook("after"), beforeAll: hook("beforeAll"), afterAll: hook("afterAll"),
    fakeTimers: fakeTimers, fakeStorage: fakeStorage, fakeFetch: fakeFetch, fakeHub: fakeHub,
    mount: mount, $: $, $$: $$, click: click, type: type, change: change, submit: submit, press: press,
    tick: tick, sleep: sleep, waitFor: waitFor, snapshotHTML: snapshotHTML,
    contrast: contrast, expectContrast: expectContrast, equals: equals, fmt: fmt, real: real
  });
  global.Sour = Sour;
  ["describe", "it", "test", "expect", "spy", "beforeEach", "afterEach", "beforeAll", "afterAll", "fakeTimers", "fakeStorage",
   "fakeFetch", "fakeHub", "mount", "click", "type", "change", "submit", "press", "tick", "sleep", "waitFor", "snapshotHTML",
   "expectContrast"].forEach(function (k) { global[k] = Sour[k]; });
  // `$`/`$$` collide with page libraries; expose them under Sour only when free.
  if (!global.$) global.$ = $;
  if (!global.$$) global.$$ = $$;
})(window);

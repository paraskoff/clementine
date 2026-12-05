/* Clementine 1.0.0 (build 1582153370) */
/* Clementine core: namespace + small utilities shared by every module. */
(function (global) {
  "use strict";
  var C = global.Clementine = global.Clementine || {};

  C.$ = function (sel, root) { return (root || document).querySelector(sel); };
  C.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  // Short, sortable-ish unique id: prefix_time_random
  C.uid = function (prefix) {
    return (prefix || "id") + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
  };

  // Deep copy of plain JSON-like data (also unwraps state proxies).
  C.clone = function (v) { return v === undefined ? v : JSON.parse(JSON.stringify(v)); };

  C.debounce = function (fn, ms) {
    var t = null;
    var d = function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { t = null; fn.apply(self, args); }, ms);
    };
    d.cancel = function () { clearTimeout(t); t = null; };
    d.flush = function () { if (t !== null) { clearTimeout(t); t = null; fn(); } };
    return d;
  };

  C.isPlainObject = function (v) { return !!v && typeof v === "object" && !Array.isArray(v); };

  // Dev-time diagnostics. Never throws; silent unless something is wrong.
  C.warn = function () {
    if (global.console && console.warn) console.warn.apply(console, ["[clementine]"].concat([].slice.call(arguments)));
  };
})(window);

/* Clementine core: build info and the (optional) Crate hub bridge. */
(function (global) {
  "use strict";
  var C = global.Clementine;
  var build = global.__CLEMENTINE_BUILD__ || {};

  C.version = build.version || "dev";
  C.build = build.build || "dev";
  C.testMode = !!build.test; // test pages create apps but do not auto-start them

  C.env = {};
  // Evaluated lazily so tests can install/remove a fake hub at any time.
  Object.defineProperty(C.env, "isHub", {
    get: function () { return !!(global.AndroidHub && typeof global.AndroidHub.saveFile === "function"); }
  });

  // Calls a method on the Crate bridge if it exists; returns undefined otherwise.
  C.hub = {
    has: function (method) { return !!(global.AndroidHub && typeof global.AndroidHub[method] === "function"); },
    call: function (method) {
      if (!C.hub.has(method)) return undefined;
      try { return global.AndroidHub[method].apply(global.AndroidHub, [].slice.call(arguments, 1)); }
      catch (e) { C.warn("hub." + method + " failed:", e); return undefined; }
    }
  };
})(window);

/* Clementine core: reactive state store.
   - state is a Proxy tree; any write notifies subscribers once per microtask (writes are coalesced)
   - proxies are cached per object, so state.items[0] === state.items[0]
   - "ephemeral" top-level keys are device-local UI state: writes to them are reported as
     { data: false } so persistence/sync can tell them apart from real data changes. */
(function (global) {
  "use strict";
  var C = global.Clementine;

  function isTrackable(v) {
    if (!v || typeof v !== "object") return false;
    if (Array.isArray(v)) return true;
    var proto = Object.getPrototypeOf(v);
    return proto === Object.prototype || proto === null;
  }

  C.store = function createStore(initial, options) {
    options = options || {};
    var ephemeral = options.ephemeral || [];
    var raw = isTrackable(initial) ? initial : {};
    var proxies = new WeakMap();   // target -> proxy (stable identity)
    var rawOf = new WeakMap();     // proxy  -> target
    var owner = new WeakMap();     // target -> top-level key it was first reached through
    var listeners = [];
    var depth = 0, scheduled = false, dirty = false, dirtyData = false, rendering = false;

    function unwrap(v) { return v && typeof v === "object" && rawOf.has(v) ? rawOf.get(v) : v; }

    function schedule(isData) {
      dirty = true;
      if (isData) dirtyData = true;
      if (depth > 0 || scheduled) return;
      scheduled = true;
      Promise.resolve().then(flush);
    }

    function flush() {
      scheduled = false;
      if (depth > 0 || !dirty) return;
      var info = { data: dirtyData };
      dirty = false; dirtyData = false;
      listeners.slice().forEach(function (fn) {
        try { fn(info); } catch (e) { C.warn("store subscriber failed:", e); }
      });
    }

    function noteWrite(target, prop) {
      if (rendering) C.warn("state was modified during render (key \"" + String(prop) + "\"). Render must be pure; move this into an action.");
      var key = target === raw ? prop : owner.get(target);
      schedule(ephemeral.indexOf(key) < 0);
    }

    function wrap(target, topKey) {
      if (proxies.has(target)) return proxies.get(target);
      if (!owner.has(target)) owner.set(target, topKey);
      var proxy = new Proxy(target, {
        get: function (t, prop, receiver) {
          var v = Reflect.get(t, prop, receiver);
          if (typeof prop === "symbol" || !isTrackable(v)) return v;
          return wrap(v, t === raw ? prop : owner.get(t));
        },
        set: function (t, prop, value, receiver) {
          value = unwrap(value);
          var had = Object.prototype.hasOwnProperty.call(t, prop), old = t[prop];
          var ok = Reflect.set(t, prop, value, receiver === proxy ? t : receiver);
          if (ok && (!had || !Object.is(old, value))) noteWrite(t, prop);
          return ok;
        },
        deleteProperty: function (t, prop) {
          var had = Object.prototype.hasOwnProperty.call(t, prop);
          var ok = Reflect.deleteProperty(t, prop);
          if (ok && had) noteWrite(t, prop);
          return ok;
        }
      });
      proxies.set(target, proxy);
      rawOf.set(proxy, target);
      return proxy;
    }

    var state = wrap(raw, null);

    var store = {
      state: state,
      // Plain (unproxied) root object. Treat as read-only; use it for serialisation.
      raw: function () { return raw; },
      subscribe: function (fn) {
        listeners.push(fn);
        return function () { var i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); };
      },
      // Group several writes; subscribers still run once (after the current task).
      batch: function (fn) { depth++; try { fn(state); } finally { depth--; if (depth === 0 && dirty) schedule(false); } },
      // Run pending notifications now (handy in tests and before unload).
      flush: function () { if (dirty && depth === 0) flush(); },
      // Replace the contents of the root object (same root proxy). Counts as a data change.
      replace: function (next, opts) {
        opts = opts || {};
        var keep = opts.keepEphemeral !== false;
        store.batch(function () {
          Object.keys(raw).forEach(function (k) { if (!(keep && ephemeral.indexOf(k) >= 0)) delete state[k]; });
          Object.keys(next || {}).forEach(function (k) { if (!(keep && ephemeral.indexOf(k) >= 0)) state[k] = next[k]; });
        });
      },
      isEphemeral: function (key) { return ephemeral.indexOf(key) >= 0; },
      // State without device-local keys: what persistence, sync and backups should carry.
      snapshot: function () {
        var out = {};
        Object.keys(raw).forEach(function (k) { if (ephemeral.indexOf(k) < 0) out[k] = C.clone(raw[k]); });
        return out;
      },
      // While true, writes log a warning (used around render()).
      setRendering: function (v) { rendering = !!v; }
    };
    return store;
  };
})(window);

/* Clementine core: html`...` tagged template with automatic escaping.
     html`<li>${task.name}</li>`            -> name is escaped
     html`<ul>${tasks.map(t => html`<li>${t.name}</li>`)}</ul>`   -> arrays join, nested html stays raw
     html.raw("<b>trusted</b>")             -> opt out of escaping (only for markup you control) */
(function (global) {
  "use strict";
  var C = global.Clementine;

  function SafeHTML(s) { this.s = s; }
  SafeHTML.prototype.toString = function () { return this.s; };
  SafeHTML.prototype.valueOf = function () { return this.s; };

  var ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  function escape(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return ESC[c]; }); }

  function toHTML(v) {
    if (v == null || v === false || v === true) return "";
    if (v instanceof SafeHTML) return v.s;
    if (Array.isArray(v)) return v.map(toHTML).join("");
    return escape(v);
  }

  function html(strings) {
    var out = strings[0];
    for (var i = 1; i < arguments.length; i++) out += toHTML(arguments[i]) + strings[i];
    return new SafeHTML(out);
  }
  html.raw = function (s) { return new SafeHTML(String(s == null ? "" : s)); };
  html.escape = escape;
  html.isSafe = function (v) { return v instanceof SafeHTML; };

  C.html = html;
  C.esc = escape;
})(window);

/* Clementine core: patch(el, html) - write markup into an element, but only when it changed,
   and keep the user's place when it did:
     - focus + caret/selection of the focused control (matched by id, then data-key, then position)
     - scroll offsets of elements marked data-keep (or data-keep="name") inside el, and of el itself
   Rule of thumb: do not patch regions that contain a form the user is typing in; put such forms
   in a modal (outside the patched region) or bind their inputs to state. */
(function (global) {
  "use strict";
  var C = global.Clementine;
  var last = new WeakMap();

  function pathOf(node, root) {
    var p = [];
    while (node && node !== root) {
      var i = 0, s = node;
      while ((s = s.previousElementSibling)) i++;
      p.unshift(i);
      node = node.parentElement;
    }
    return p;
  }
  function byPath(root, p, tag) {
    var n = root;
    for (var i = 0; i < p.length; i++) { n = n && n.children[p[i]]; if (!n) return null; }
    return n && n.tagName === tag ? n : null;
  }
  function keepList(el) {
    var list = el.hasAttribute && el.hasAttribute("data-keep") ? [el] : [];
    return list.concat(Array.prototype.slice.call(el.querySelectorAll("[data-keep]")));
  }
  function keepKey(node, i) { var v = node.getAttribute("data-keep"); return v ? "k:" + v : "i:" + i; }

  function cssEscape(s) { return global.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/[^\w-]/g, "\\$&"); }

  C.patch = function patch(el, content) {
    var next = String(content == null ? "" : content);
    if (last.get(el) === next && (next === "" || el.firstChild)) return false;

    var active = document.activeElement, focus = null;
    if (active && active !== el && el.contains(active)) {
      focus = { id: active.id, key: active.getAttribute("data-key"), tag: active.tagName, path: pathOf(active, el) };
      try { focus.start = active.selectionStart; focus.end = active.selectionEnd; focus.dir = active.selectionDirection; } catch (e) { /* not a text control */ }
    }
    var scrolls = {};
    keepList(el).forEach(function (n, i) { scrolls[keepKey(n, i)] = [n.scrollTop, n.scrollLeft]; });

    el.innerHTML = next;
    last.set(el, next);

    keepList(el).forEach(function (n, i) {
      var s = scrolls[keepKey(n, i)];
      if (s) { n.scrollTop = s[0]; n.scrollLeft = s[1]; }
    });
    if (focus) {
      var t = null;
      if (focus.id) t = el.querySelector("#" + cssEscape(focus.id));
      if (!t && focus.key) t = el.querySelector('[data-key="' + String(focus.key).replace(/"/g, '\\"') + '"]');
      if (!t) t = byPath(el, focus.path, focus.tag);
      if (t && typeof t.focus === "function") {
        try { t.focus({ preventScroll: true }); } catch (e) { t.focus(); }
        if (focus.start != null) { try { t.setSelectionRange(focus.start, focus.end, focus.dir || "none"); } catch (e) { /* ignore */ } }
      }
    }
    return true;
  };
})(window);

/* Clementine core: guarded persistence.
   An app's data lives in ONE localStorage key as an envelope:
     { __clementine: 1, version, updatedAt, state }
   - load() never throws: corrupt JSON is kept under "<key>:corrupt" (so nothing is silently lost) and
     the app falls back to its seed data
   - save() never throws: quota/private-mode errors are reported through onStatus and returned as false
   - an older/foreign shape (no envelope) or an older version goes through migrate(old, fromVersion)
   The backend is a tiny adapter { read(key), write(key, value), remove(key) } so another store
   (e.g. IndexedDB) can be swapped in later; the default one uses window.localStorage (looked up
   on every call, so tests can fake it). */
(function (global) {
  "use strict";
  var C = global.Clementine;

  C.localAdapter = function () {
    return {
      read: function (key) { var s = global.localStorage.getItem(key); return s === null ? undefined : JSON.parse(s); },
      write: function (key, value) { global.localStorage.setItem(key, JSON.stringify(value)); },
      remove: function (key) { global.localStorage.removeItem(key); },
      readText: function (key) { return global.localStorage.getItem(key); },
      writeText: function (key, text) { global.localStorage.setItem(key, text); }
    };
  };

  C.persistence = function (opts) {
    var key = opts.key, version = opts.version || 1, adapter = opts.adapter || C.localAdapter();
    var status = { ok: true, message: "" };

    function setStatus(ok, message) {
      var changed = status.ok !== ok || status.message !== message;
      status = { ok: ok, message: message };
      if (changed && opts.onStatus) { try { opts.onStatus(status); } catch (e) { C.warn(e); } }
    }

    return {
      key: key,
      status: function () { return status; },
      // -> { state, updatedAt, source: "storage" | "empty" | "corrupt" | "migrated" }
      load: function () {
        var stored;
        try { stored = adapter.read(key); }
        catch (e) {
          try { if (adapter.readText) adapter.writeText(key + ":corrupt", adapter.readText(key)); } catch (e2) { /* nothing more we can do */ }
          setStatus(false, "Saved data could not be read (a copy was kept)");
          return { state: undefined, updatedAt: 0, source: "corrupt", error: e };
        }
        if (stored === undefined || stored === null) return { state: undefined, updatedAt: 0, source: "empty" };
        var isEnvelope = C.isPlainObject(stored) && stored.__clementine === 1;
        var from = isEnvelope ? stored.version : 0, state = isEnvelope ? stored.state : stored;
        var updatedAt = Number(isEnvelope ? stored.updatedAt : stored && stored.updatedAt) || 0;
        var source = "storage";
        if (!isEnvelope || from !== version) {
          if (typeof opts.migrate === "function") {
            try { state = opts.migrate(state, from); source = "migrated"; }
            catch (e3) { setStatus(false, "Saved data could not be migrated"); return { state: undefined, updatedAt: 0, source: "corrupt", error: e3 }; }
          } else if (!isEnvelope) { /* legacy shape without a migrate hook: use as-is */ }
        }
        if (!C.isPlainObject(state)) return { state: undefined, updatedAt: 0, source: "empty" };
        return { state: state, updatedAt: updatedAt, source: source };
      },
      save: function (state, updatedAt) {
        try {
          adapter.write(key, { __clementine: 1, version: version, updatedAt: updatedAt || 0, state: state });
          setStatus(true, "");
          return true;
        } catch (e) {
          setStatus(false, "Could not save on this device (storage full or blocked)");
          return false;
        }
      },
      remove: function () { try { adapter.remove(key); } catch (e) { /* ignore */ } }
    };
  };

  // Small keyed JSON helper for framework settings (theme, sync config). Never throws.
  C.settingsStore = function (key, adapter) {
    adapter = adapter || C.localAdapter();
    return {
      get: function (fallback) {
        try { var v = adapter.read(key); return v === undefined ? fallback : v; } catch (e) { return fallback; }
      },
      set: function (value) { try { adapter.write(key, value); return true; } catch (e) { return false; } },
      remove: function () { try { adapter.remove(key); } catch (e) { /* ignore */ } }
    };
  };
})(window);

/* Clementine core: i18n - translations, the active language and its persistence.

     app.i18n.t("task.add")                 -> "Add task"            (also passed to render/actions/settings as t)
     app.i18n.t("task.left", { n: 3 })      -> "3 tasks left"        ("{n}" in the message)
     app.i18n.t("votes", { count: 3 })      -> "3 votes"             (a message with plural forms, see below)
     app.i18n.locale()                      -> "bg"                  (the language in use)
     app.i18n.choice()                      -> "system" | "bg" ...   (what the user picked; "system" follows the browser)
     app.i18n.available()                   -> [{ id: "en", label: "English" }, ...]
     app.i18n.setLocale("bg")               switch language (or "system"); returns false for an unknown one
     app.i18n.subscribe(fn)                 fn(locale) after every change; returns an unsubscribe function
     app.i18n.formatNumber(1234.5)          -> "1,234.5" / "1 234,5"  (Intl.NumberFormat in the language in use)
     app.i18n.formatCurrency(9.5, "EUR")    -> "€9.50" / "9,50 €"
     app.i18n.formatDate("2026-12-03")      -> "Dec 3, 2026" / "3.12.2026 г."  (an ISO date, a Date or a timestamp)

   Plural forms: a message may be an object instead of text, one entry per plural category the language needs
   (zero, one, two, few, many, other; "other" is required) and, if you like, exact numbers written "=0":
     "votes": { "=0": "No votes", "one": "{count} vote", "other": "{count} votes" }
   t("votes", { count }) picks the entry with Intl.PluralRules for the language in use.

   Messages come from two places, both put in the page by build.py:
     window.Clementine.frameworkMessages    Clementine's own English text ("cl.*" keys), always present
     window.__CLEMENTINE_LOCALES__          { default, meta, app: { en: {...}, bg: {...} }, framework: { bg: {...} } }
                                            the app's translations and the framework's other languages
   The page has no __CLEMENTINE_LOCALES__ unless the app's manifest.json has an "i18n" block.

   Lookup (first hit wins). "cl.*" keys:  app in the chosen language, framework in the chosen language, app in
   the default language, framework English.  Other keys:  app in the chosen language, app in the default
   language.  Nothing found: the key itself, with one console warning. An app can therefore override any "cl.*"
   text and only has to translate it once for each language it wants to be different.

   The choice is saved in localStorage ("<app id>:clementine:lang"), apart from the app's data: it is not
   backed up and not synced. */
(function (global) {
  "use strict";
  var C = global.Clementine;

  function base(tag) { return String(tag).split("-")[0].toLowerCase(); }

  // Best supported language for a list of browser preferences ("bg-BG" -> "bg", "en" -> "en-US"), or "".
  function match(prefs, ids) {
    var lower = ids.map(function (i) { return i.toLowerCase(); });
    for (var i = 0; i < prefs.length; i++) {
      var p = String(prefs[i] || "").toLowerCase(), k = lower.indexOf(p);
      if (k >= 0) return ids[k];
      for (var j = 0; j < ids.length; j++) if (base(ids[j]) === base(p)) return ids[j];
    }
    return "";
  }

  var rules = {};
  function pluralCategory(loc, n) {
    try { return (rules[loc] || (rules[loc] = new Intl.PluralRules(loc))).select(n); }
    catch (e) { return n === 1 ? "one" : "other"; }
  }

  // A message is text or an object of plural forms; give back the text to fill in.
  function pick(value, vars, loc) {
    if (typeof value === "string") return value;
    var n = vars && vars.count;
    if (n === undefined || n === null || isNaN(Number(n))) return value.other === undefined ? "" : value.other;
    n = Number(n);
    var exact = "=" + n;
    if (Object.prototype.hasOwnProperty.call(value, exact)) return value[exact];
    var form = pluralCategory(loc, n);
    return value[form] !== undefined ? value[form] : value.other === undefined ? "" : value.other;
  }

  function fill(msg, vars) {
    if (!vars) return msg;
    return msg.replace(/\{(\w+)\}/g, function (all, name) { return vars[name] === undefined || vars[name] === null ? all : String(vars[name]); });
  }

  C.createI18n = function (appId, payload) {
    payload = payload || global.__CLEMENTINE_LOCALES__ || null;
    var english = C.frameworkMessages || {};
    var def = payload && payload.default || "en";
    var meta = payload && payload.meta || {};
    var appMsgs = payload && payload.app || {};
    var fwMsgs = payload && payload.framework || {};
    var ids = payload && payload.available && payload.available.length ? payload.available.slice() : [def];
    var store = C.settingsStore(appId + ":clementine:lang");
    var d = document.documentElement;
    var original = { lang: d.getAttribute("lang"), dir: d.getAttribute("dir") };
    var listeners = [], warned = {}, cur, chosen;

    function resolve(choice) {
      if (choice !== "system" && ids.indexOf(choice) >= 0) return choice;
      var prefs = (global.navigator && (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language])) || [];
      return match(prefs, ids) || def;
    }

    function lookup(table, loc, key) { var m = table[loc]; return m && Object.prototype.hasOwnProperty.call(m, key) ? m[key] : undefined; }

    function find(key) {
      var v;
      if (key.indexOf("cl.") === 0) {
        if ((v = lookup(appMsgs, cur, key)) !== undefined) return v;
        if ((v = lookup(fwMsgs, cur, key)) !== undefined) return v;
        if ((v = lookup(appMsgs, def, key)) !== undefined) return v;
        if (Object.prototype.hasOwnProperty.call(english, key)) return english[key];
        return undefined;
      }
      if ((v = lookup(appMsgs, cur, key)) !== undefined) return v;
      return lookup(appMsgs, def, key);
    }

    function apply() {
      d.setAttribute("lang", cur);
      d.setAttribute("dir", meta[cur] && meta[cur].direction === "rtl" ? "rtl" : "ltr");
    }

    var saved = store.get(null);
    chosen = typeof saved === "string" && (saved === "system" || ids.indexOf(saved) >= 0) ? saved : "system";
    cur = resolve(chosen);
    if (payload) apply();

    var api = {
      t: function (key, vars) {
        key = String(key);
        var v = find(key);
        if (v === undefined) {
          if (!warned[key]) { warned[key] = 1; C.warn("i18n: missing translation for \"" + key + "\" (" + cur + ")"); }
          return key;
        }
        return fill(pick(v, vars, cur), vars);
      },
      locale: function () { return cur; },
      choice: function () { return chosen; },
      defaultLocale: function () { return def; },
      // The language to give Intl: the one in use, or undefined (the browser's own) when the app has no translations.
      intlLocale: function () { return payload ? cur : undefined; },
      formatNumber: function (n, opts) { return new Intl.NumberFormat(api.intlLocale(), opts).format(n); },
      formatCurrency: function (n, currency, opts) {
        try { return new Intl.NumberFormat(api.intlLocale(), Object.assign({ style: "currency", currency: currency }, opts)).format(n); }
        catch (e) { return String(n) + " " + currency; }   // not a currency code
      },
      // d: "YYYY-MM-DD" (a calendar date, no timezone surprises), another date string, a Date or a timestamp.
      formatDate: function (d, opts) {
        var date = d instanceof Date ? d : typeof d === "number" ? new Date(d) : (C.dates && C.dates.parse(d)) || new Date(d);
        if (isNaN(date.getTime())) return d === undefined || d === null ? "" : String(d);
        return new Intl.DateTimeFormat(api.intlLocale(), opts || { year: "numeric", month: "short", day: "numeric" }).format(date);
      },
      available: function () { return ids.map(function (id) { return { id: id, label: meta[id] && meta[id].label || id }; }); },
      // "system" or a bundled language id. An unknown one is refused and nothing is saved.
      setLocale: function (next) {
        if (next !== "system" && ids.indexOf(next) < 0) return false;
        chosen = next;
        store.set(next);
        cur = resolve(next);
        if (payload) apply();
        // always notify: even when the language stays the same, the selector must show the new choice
        listeners.slice().forEach(function (fn) { try { fn(cur); } catch (e) { C.warn(e); } });
        return true;
      },
      subscribe: function (fn) { listeners.push(fn); return function () { var i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; },
      destroy: function () {
        listeners = [];
        if (!payload) return;
        if (original.lang === null) d.removeAttribute("lang"); else d.setAttribute("lang", original.lang);
        if (original.dir === null) d.removeAttribute("dir"); else d.setAttribute("dir", original.dir);
      }
    };
    return api;
  };

  C.__matchLocale = match;

  // Framework text outside an app object (dialogs, alerts): uses the app that is running, or plain English.
  C.t = function (key, vars) {
    if (C.activeI18n) return C.activeI18n.t(key, vars);
    var m = C.frameworkMessages || {};
    return Object.prototype.hasOwnProperty.call(m, key) ? fill(pick(m[key], vars, "en"), vars) : String(key);
  };
})(window);

/* Clementine core: calendar-date helpers on ISO "YYYY-MM-DD" strings (local time, no timezone surprises). */
(function (global) {
  "use strict";
  var C = global.Clementine;
  var DAY = 86400000;

  function pad(n) { return String(n).padStart(2, "0"); }
  function fmt(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function today() { return fmt(new Date()); }

  // Strict parse: returns a local Date at midnight, or null for anything that is not a real date.
  function parse(iso) {
    var m = typeof iso === "string" && /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!m) return null;
    var y = +m[1], mo = +m[2] - 1, d = +m[3], dt = new Date(y, mo, d);
    return dt.getFullYear() === y && dt.getMonth() === mo && dt.getDate() === d ? dt : null;
  }

  function addDays(iso, n) {
    var d = parse(iso) || parse(today());
    d.setDate(d.getDate() + n);
    return fmt(d);
  }

  // Add months/years keeping the day of month when possible (31 Jan + 1 month -> 28/29 Feb).
  function addMonths(iso, n) {
    var d = parse(iso) || parse(today()), day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + n);
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    return fmt(d);
  }

  // add(iso, 2, "weeks"); units: days, weeks, months, years
  function add(iso, n, unit) {
    n = Number(n) || 0;
    switch (unit) {
      case "weeks": return addDays(iso, n * 7);
      case "months": return addMonths(iso, n);
      case "years": return addMonths(iso, n * 12);
      default: return addDays(iso, n);
    }
  }

  // Whole days from a to b (b - a). Both ISO strings; invalid input gives NaN.
  function diffDays(a, b) {
    var da = parse(a), db = parse(b);
    return da && db ? Math.round((db - da) / DAY) : NaN;
  }

  function relative(iso, now) {
    var n = diffDays(now || today(), iso);
    if (isNaN(n)) return "";
    if (n === 0) return C.t("cl.date.today");
    if (n === 1) return C.t("cl.date.tomorrow");
    if (n === -1) return C.t("cl.date.yesterday");
    return n > 0 ? C.t("cl.date.inDays", { count: n }) : C.t("cl.date.daysAgo", { count: Math.abs(n) });
  }

  // Date in the language in use (the browser's own when the app has no translations); the raw string when it is not a valid date.
  function human(iso, opts) {
    var d = parse(iso), loc = C.activeI18n ? C.activeI18n.intlLocale() : undefined;
    return d ? d.toLocaleDateString(loc, opts || { month: "short", day: "numeric", year: "numeric" }) : (iso || "");
  }

  C.dates = { fmt: fmt, today: today, parse: parse, addDays: addDays, addMonths: addMonths, add: add, diffDays: diffDays, relative: relative, human: human };
})(window);

/* Clementine core: mergeById, the default way to merge two states (used by backup "Merge" and, optionally, sync). */
(function (global) {
  "use strict";
  var C = global.Clementine;


  // Merge two states: arrays of {id} objects are united by id (newer updatedAt wins, otherwise the
  // remote copy wins when remoteNewer). Other keys come from the newer side. Deletions do not propagate.
  function time(v) { return typeof v === "number" ? v : v ? Date.parse(v) || 0 : 0; }
  function mergeById(local, remote, opts) {
    var remoteNewer = !opts || opts.remoteNewer !== false, out = {};
    var keys = Object.keys(local || {});
    Object.keys(remote || {}).forEach(function (k) { if (keys.indexOf(k) < 0) keys.push(k); });
    keys.forEach(function (k) {
      var a = local && local[k], b = remote && remote[k];
      if (a === undefined) { out[k] = b; return; }
      if (b === undefined) { out[k] = a; return; }
      var idArrays = Array.isArray(a) && Array.isArray(b) && a.concat(b).every(function (x) { return C.isPlainObject(x) && x.id !== undefined; });
      if (!idArrays) { out[k] = remoteNewer ? b : a; return; }
      var byId = {}, order = [];
      a.forEach(function (x) { byId[x.id] = x; order.push(x.id); });
      b.forEach(function (x) {
        if (!Object.prototype.hasOwnProperty.call(byId, x.id)) { byId[x.id] = x; order.push(x.id); return; }
        var la = time(byId[x.id].updatedAt), lb = time(x.updatedAt);
        if (lb > la || (lb === la && remoteNewer)) byId[x.id] = x;
      });
      out[k] = order.map(function (id) { return byId[id]; });
    });
    return out;
  }

  C.mergeById = mergeById;
})(window);

/* Clementine core: declarative events.
     <button data-action="task.toggle" data-id="42">      handler: actions["task.toggle"](ctx)
   One delegated listener per event type is attached to the app root, so markup that is re-rendered
   keeps working and nothing needs inline onclick="" handlers.

   Which DOM event triggers an element (override with data-on="click|change|input|submit|keydown"):
     <form> -> submit   |  <select>, checkbox, radio, file, date/time/range/color inputs -> change
     text-like <input> and <textarea> -> input   |  everything else -> click
   Optional data-confirm="Question?" asks before running the handler.

   An unknown action name is a bug and fails loudly (console + toast + thrown error). */
(function (global) {
  "use strict";
  var C = global.Clementine;
  var EVENTS = ["click", "change", "input", "submit", "keydown"];
  var CHANGE_TYPES = /^(checkbox|radio|file|range|color|date|time|datetime-local|month|week|select-one|select-multiple)$/;

  // Plain object from a form: repeated names become arrays, checkboxes give true/false when single.
  C.formData = function formData(form) {
    var out = {}, fd = new FormData(form);
    fd.forEach(function (v, k) {
      if (Object.prototype.hasOwnProperty.call(out, k)) out[k] = [].concat(out[k], v);
      else out[k] = v;
    });
    Array.prototype.forEach.call(form.elements, function (el) {
      if (el.type === "checkbox" && el.name && !Object.prototype.hasOwnProperty.call(out, el.name)) out[el.name] = false;
      else if (el.type === "checkbox" && el.name && out[el.name] === "on") out[el.name] = true;
    });
    return out;
  };

  function defaultEvent(el) {
    var tag = el.tagName;
    if (tag === "FORM") return "submit";
    if (tag === "SELECT") return "change";
    if (tag === "TEXTAREA") return "input";
    if (tag === "INPUT") return CHANGE_TYPES.test(el.type) ? "change" : "input";
    return "click";
  }

  C.reportError = function (err) {
    if (global.console && console.error) console.error("[clementine]", err);
    if (C.toast) { try { C.toast(String(err && err.message || err), { tone: "danger", ms: 5000 }); } catch (e) { /* ignore */ } }
  };

  // makeCtx(el, event) builds the object handlers receive; registry maps name -> fn(ctx).
  C.actions = function (root, registry, makeCtx) {
    var listeners = [];

    function run(name, el, event) {
      var fn = registry[name];
      if (typeof fn !== "function") {
        var err = new Error('Unknown action "' + name + '" (data-action on <' + el.tagName.toLowerCase() + '>). Register it in createApp({ actions }).');
        C.reportError(err);
        throw err;
      }
      var ctx = makeCtx(el, event);
      var go = function () {
        var r;
        try { r = fn(ctx); } catch (e) { C.reportError(e); throw e; }
        if (r && typeof r.then === "function") r.then(null, function (e) { C.reportError(e); });
      };
      if (el.hasAttribute("data-confirm") && C.confirm) {
        C.confirm(el.getAttribute("data-confirm"), { danger: el.hasAttribute("data-danger") }).then(function (ok) { if (ok) go(); });
      } else go();
    }

    EVENTS.forEach(function (type) {
      var l = function (event) {
        var node = event.target instanceof Element ? event.target : null;
        while (node && node !== root.parentNode) {
          if (node.hasAttribute && node.hasAttribute("data-action")) {
            var on = node.getAttribute("data-on") || defaultEvent(node);
            if (on === type) {
              if (type === "submit" || (type === "click" && node.tagName === "A" && !node.hasAttribute("data-native"))) event.preventDefault();
              run(node.getAttribute("data-action"), node, event);
              return; // innermost matching element wins
            }
          }
          if (node === root) break;
          node = node.parentElement;
        }
      };
      root.addEventListener(type, l);
      listeners.push([type, l]);
    });

    return {
      destroy: function () { listeners.forEach(function (p) { root.removeEventListener(p[0], p[1]); }); listeners = []; },
      run: run
    };
  };
})(window);

/* Clementine UI: toast(message, { tone: "danger", ms }) - short, non-blocking messages. */
(function (global) {
  "use strict";
  var C = global.Clementine;

  function container() {
    var box = document.querySelector(".cl-toasts");
    if (!box) {
      box = document.createElement("div");
      box.className = "cl-toasts";
      box.setAttribute("role", "status");
      box.setAttribute("aria-live", "polite");
      document.body.appendChild(box);
    }
    return box;
  }

  C.toast = function toast(message, opts) {
    opts = opts || {};
    message = String(message == null ? "" : message);
    var box = container(), el = document.createElement("div");
    el.className = "cl-toast" + (opts.tone === "danger" ? " is-danger" : "");
    el.textContent = message;
    box.appendChild(el);
    while (box.children.length > 4) box.removeChild(box.firstChild);
    var ms = opts.ms || Math.max(2400, Math.min(7000, message.length * 60));
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, ms);
    return el;
  };
  C.toast.clear = function () { var box = document.querySelector(".cl-toasts"); if (box && box.parentNode) box.parentNode.removeChild(box); };
})(window);

/* Clementine UI: modals and dialogs. No <dialog>/showModal (flaky in some WebViews): a fixed backdrop
   that scrolls by itself, a flex column modal, focus handling, Escape, backdrop tap, scroll lock.

   Static modal (markup lives in body.html):
     <div class="cl-backdrop" id="task-modal"><section class="cl-modal">...</section></div>
     app.modal.open("task-modal")  /  data-action="modal.open" data-modal="task-modal"
   Dynamic dialog (promise based):
     const choice = await Clementine.dialog({ title, body, buttons: [{ label, value, variant }] }) */
(function (global) {
  "use strict";
  var C = global.Clementine;
  var stack = [], installed = false;
  var FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function el(ref) { return typeof ref === "string" ? document.getElementById(ref) : ref; }
  function lock() { document.documentElement.classList.toggle("cl-lock", stack.length > 0); }
  function visible(n) { return !n.hidden && (n.offsetWidth || n.offsetHeight || n.getClientRects().length); }

  function install() {
    if (installed) return;
    installed = true;
    document.addEventListener("keydown", function (e) {
      var top = stack[stack.length - 1];
      if (!top) return;
      if (e.key === "Escape" && !top.el.hasAttribute("data-static")) { e.preventDefault(); C.modal.close(top.el); return; }
      if (e.key === "Tab") {
        var items = Array.prototype.filter.call(top.el.querySelectorAll(FOCUSABLE), visible);
        if (!items.length) { e.preventDefault(); return; }
        var first = items[0], last = items[items.length - 1], active = document.activeElement;
        if (e.shiftKey && (active === first || !top.el.contains(active))) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && (active === last || !top.el.contains(active))) { e.preventDefault(); first.focus(); }
      }
    });
    document.addEventListener("click", function (e) {
      var top = stack[stack.length - 1];
      if (top && e.target === top.el && !top.el.hasAttribute("data-static")) C.modal.close(top.el);
    });
    // The on-screen keyboard animates in and the page is resized a moment later. Once it has settled, make sure the
    // field being typed in is visible (the backdrop scrolls, so this works for tall dialogs too).
    document.addEventListener("focusin", function (e) {
      var top = stack[stack.length - 1], t = e.target;
      if (!top || !t || !top.el.contains(t) || !/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      setTimeout(function () {
        if (document.activeElement === t && t.scrollIntoView) { try { t.scrollIntoView({ block: "center" }); } catch (err) { t.scrollIntoView(); } }
      }, 250);
    });
  }

  C.modal = {
    open: function (ref) {
      var node = el(ref);
      if (!node) throw new Error("modal.open: no element " + (typeof ref === "string" ? "#" + ref : ""));
      if (stack.some(function (s) { return s.el === node; })) return node;
      install();
      stack.push({ el: node, prev: document.activeElement });
      node.classList.add("open");
      node.setAttribute("aria-hidden", "false");
      lock();
      setTimeout(function () {
        if (!node.classList.contains("open") || node.contains(document.activeElement)) return;
        var target = node.querySelector("[autofocus]") ||
          Array.prototype.filter.call(node.querySelectorAll('input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled])'), visible)[0] ||
          Array.prototype.filter.call(node.querySelectorAll(FOCUSABLE), visible)[0] || node.querySelector(".cl-modal");
        if (target) { if (!target.hasAttribute("tabindex") && target.tagName === "SECTION") target.setAttribute("tabindex", "-1"); try { target.focus({ preventScroll: true }); } catch (err) { target.focus(); } }
      }, 0);
      node.dispatchEvent(new CustomEvent("cl:modal-open", { bubbles: true }));
      return node;
    },
    close: function (ref) {
      var node = el(ref), i, rec = null;
      for (i = stack.length - 1; i >= 0; i--) if (stack[i].el === node) { rec = stack.splice(i, 1)[0]; break; }
      if (!rec) return;
      node.classList.remove("open");
      node.setAttribute("aria-hidden", "true");
      lock();
      if (!node.hasAttribute("data-keep-form")) Array.prototype.forEach.call(node.querySelectorAll("form"), function (f) { f.reset(); });
      if (rec.prev && document.body.contains(rec.prev) && typeof rec.prev.focus === "function") { try { rec.prev.focus({ preventScroll: true }); } catch (err) { /* ignore */ } }
      node.dispatchEvent(new CustomEvent("cl:modal-close", { bubbles: true }));
      if (node.hasAttribute("data-dispose") && node.parentNode) node.parentNode.removeChild(node);
    },
    closeAll: function () { stack.slice().reverse().forEach(function (s) { C.modal.close(s.el); }); },
    isOpen: function (ref) { var node = el(ref); return stack.some(function (s) { return s.el === node; }); },
    count: function () { return stack.length; }
  };

  var seq = 0;
  // Promise-based dialog. Resolves with the clicked button's value, or undefined when dismissed.
  C.dialog = function dialog(opts) {
    var html = C.html, id = "cl-dialog-" + (++seq), resolve, done = false;
    var buttons = opts.buttons || [{ label: C.t("cl.ok"), value: true, variant: "primary" }];
    var node = document.createElement("div");
    node.className = "cl-backdrop";
    node.setAttribute("data-dispose", "");
    if (opts.dismissible === false) node.setAttribute("data-static", "");
    node.setAttribute("aria-hidden", "true");
    node.innerHTML = String(html`<section class="cl-modal${opts.size === "lg" ? " cl-modal-lg" : ""}" role="dialog" aria-modal="true" aria-labelledby="${id}-t">
      <header class="cl-modal-head"><h2 id="${id}-t">${opts.title || ""}</h2>${opts.dismissible === false ? "" : html`<button type="button" class="cl-btn cl-btn-ghost cl-btn-icon cl-btn-sm" data-dialog-index="-1" aria-label="${C.t("cl.close")}">×</button>`}</header>
      <div class="cl-modal-body"></div>
      ${buttons.length ? html`<footer class="cl-modal-foot">${buttons.map(function (b, i) {
        return html`<button type="button" class="cl-btn${b.variant ? " cl-btn-" + b.variant : ""}" data-dialog-index="${i}"${b.autofocus ? " autofocus" : ""}>${b.label}</button>`;
      })}</footer>` : ""}
    </section>`);
    var body = node.querySelector(".cl-modal-body");
    if (opts.body && opts.body.nodeType) body.appendChild(opts.body); else body.innerHTML = String(opts.body == null ? "" : opts.body);
    var parent = opts.parent || C.activeRoot || document.body;
    parent.appendChild(node);

    var promise = new Promise(function (r) { resolve = r; });
    function finish(value) { if (done) return; done = true; resolve(value); }
    node.addEventListener("click", function (e) {
      var b = e.target instanceof Element ? e.target.closest("[data-dialog-index]") : null;
      if (!b || !node.contains(b)) return;
      var i = +b.getAttribute("data-dialog-index");
      finish(i >= 0 ? buttons[i].value : undefined);
      C.modal.close(node);
    });
    node.addEventListener("cl:modal-close", function () { finish(undefined); });
    promise.el = node; promise.body = body;
    promise.close = function (value) { finish(value); C.modal.close(node); };
    C.modal.open(node);
    if (opts.onOpen) opts.onOpen(node);
    return promise;
  };
})(window);

/* Clementine UI: confirm() and alert() as Promise-based dialogs (native confirm()/alert() are
   unreliable inside embedded WebViews).
     if (await Clementine.confirm("Delete this?", { danger: true })) ... */
(function (global) {
  "use strict";
  var C = global.Clementine;

  C.confirm = function confirm(message, opts) {
    opts = opts || {};
    return C.dialog({
      title: opts.title || C.t(opts.danger ? "cl.confirm.danger" : "cl.confirm.title"),
      body: C.html`<p class="cl-wrap">${message}</p>`,
      buttons: [
        { label: opts.cancelLabel || C.t("cl.cancel"), value: false, autofocus: !!opts.danger },
        { label: opts.okLabel || C.t(opts.danger ? "cl.delete" : "cl.ok"), value: true, variant: opts.danger ? "danger" : "primary", autofocus: !opts.danger }
      ]
    }).then(function (v) { return v === true; });
  };

  C.alert = function alert(message, opts) {
    opts = opts || {};
    return C.dialog({
      title: opts.title || C.t("cl.alert.title"),
      body: C.html`<p class="cl-wrap">${message}</p>`,
      buttons: [{ label: opts.okLabel || C.t("cl.ok"), value: true, variant: "primary", autofocus: true }]
    }).then(function () { return undefined; });
  };
})(window);

/* Clementine UI: form helpers.
     Clementine.forms.field({ label: "Title", name: "title", required: true, hint: "Shown in the list" })
     Clementine.forms.fill(form, { title: "x", done: true })      set controls by name
     Clementine.forms.validate(form)                              -> { ok, errors } and marks fields */
(function (global) {
  "use strict";
  var C = global.Clementine, html = C.html;

  function attrs(map) {
    return html.raw(Object.keys(map || {}).map(function (k) {
      var v = map[k];
      if (v === false || v == null) return "";
      return " " + k + (v === true ? "" : '="' + C.esc(v) + '"');
    }).join(""));
  }

  function field(o) {
    var id = o.id || "f-" + o.name, type = o.type || "text", hintId = id + "-hint", errId = id + "-err";
    var common = { id: id, name: o.name, required: !!o.required, placeholder: o.placeholder, maxlength: o.maxlength, autofocus: !!o.autofocus,
                   autocomplete: o.autocomplete, inputmode: o.inputmode, "data-action": o.action, "data-on": o.on,
                   "aria-describedby": (o.hint ? hintId + " " : "") + (o.error ? errId : "") || false, "aria-invalid": o.error ? "true" : false };
    var extra = Object.assign({}, common, o.attrs);
    var control;
    if (type === "textarea") control = html`<textarea${attrs(Object.assign({ rows: o.rows || 4 }, extra))}>${o.value == null ? "" : o.value}</textarea>`;
    else if (type === "select") {
      control = html`<select${attrs(extra)}>${(o.options || []).map(function (op) {
        op = typeof op === "object" ? op : { value: op, label: op };
        return html`<option value="${op.value}"${String(op.value) === String(o.value) ? " selected" : ""}>${op.label}</option>`;
      })}</select>`;
    } else if (type === "checkbox") {
      return html`<label class="cl-check"><input type="checkbox"${attrs(Object.assign({ checked: !!o.value }, extra))}> <span>${o.label}</span></label>`;
    } else control = html`<input type="${type}"${attrs(Object.assign({ value: o.value }, extra))}>`;
    return html`<div class="cl-field${o.error ? " has-error" : ""}"><label for="${id}">${o.label}${o.required ? html` <span aria-hidden="true">*</span>` : ""}</label>${control}${o.hint ? html`<div class="cl-field-hint" id="${hintId}">${o.hint}</div>` : ""}${o.error ? html`<div class="cl-field-error" id="${errId}" role="alert">${o.error}</div>` : ""}</div>`;
  }

  function fill(form, values) {
    values = values || {};
    Array.prototype.forEach.call(form.elements, function (c) {
      if (!c.name || !Object.prototype.hasOwnProperty.call(values, c.name)) return;
      var v = values[c.name];
      if (c.type === "checkbox") c.checked = Array.isArray(v) ? v.indexOf(c.value) >= 0 : !!v;
      else if (c.type === "radio") c.checked = String(c.value) === String(v);
      else c.value = v == null ? "" : v;
    });
  }

  // Uses the browser's own validation (required, pattern, min/max, type=email ...) and shows the messages.
  function validate(form) {
    var errors = {};
    Array.prototype.forEach.call(form.elements, function (c) {
      if (!c.name || !c.willValidate) return;
      var wrap = c.closest(".cl-field"), msg = c.checkValidity() ? "" : c.validationMessage || "Invalid value";
      if (msg) errors[c.name] = msg;
      if (wrap) {
        wrap.classList.toggle("has-error", !!msg);
        var e = wrap.querySelector(".cl-field-error");
        if (msg) { if (!e) { e = document.createElement("div"); e.className = "cl-field-error"; e.setAttribute("role", "alert"); wrap.appendChild(e); } e.textContent = msg; }
        else if (e) e.parentNode.removeChild(e);
      }
    });
    var first = Object.keys(errors)[0];
    if (first && form.elements[first] && form.elements[first].focus) form.elements[first].focus();
    return { ok: !first, errors: errors };
  }

  C.forms = { field: field, fill: fill, validate: validate, data: C.formData };
})(window);

/* Clementine UI: light/dark mode + colour palette, persisted per app.
     app.theme.get()                         -> { mode: "auto"|"light"|"dark", palette }
     app.theme.set({ mode: "dark" })         app.theme.set({ palette: "mint" })
     app.theme.toggle()                      flips light <-> dark (leaves "auto")
   The attributes data-theme (resolved: light|dark) and data-palette go on <html>; the CSS reads them.
   The inline boot script in the page head applies the saved choice before first paint. */
(function (global) {
  "use strict";
  var C = global.Clementine;
  var MODES = ["auto", "light", "dark"];

  C.createTheme = function (appId, defaults) {
    defaults = defaults || {};
    var build = global.__CLEMENTINE_BUILD__ || {};
    var palettes = C.paletteNames || ["clementine"];
    var store = C.settingsStore(appId + ":clementine:theme");
    var d = document.documentElement;
    var original = { theme: d.getAttribute("data-theme"), palette: d.getAttribute("data-palette") };
    var listeners = [];
    var mq = global.matchMedia ? global.matchMedia("(prefers-color-scheme: dark)") : null;

    var saved = store.get(null) || {};
    var cur = {
      mode: MODES.indexOf(saved.mode) >= 0 ? saved.mode : (MODES.indexOf(defaults.mode) >= 0 ? defaults.mode : "auto"),
      palette: palettes.indexOf(saved.palette) >= 0 ? saved.palette : (palettes.indexOf(defaults.palette) >= 0 ? defaults.palette : (palettes.indexOf(build.palette) >= 0 ? build.palette : palettes[0]))
    };

    function resolved() { return cur.mode === "auto" ? (mq && mq.matches ? "dark" : "light") : cur.mode; }

    function apply() {
      var r = resolved();
      d.setAttribute("data-theme", r);
      d.setAttribute("data-palette", cur.palette);
      var bg = global.getComputedStyle(d).getPropertyValue("--bg").trim();
      var meta = document.querySelector('meta[name="theme-color"]');
      if (meta && bg) meta.setAttribute("content", bg);
      // Crate (the hub app) can tint the system bars; a no-op anywhere else.
      if (bg) C.hub.call("setSystemBars", bg, r === "dark");
      listeners.slice().forEach(function (fn) { try { fn(api.get()); } catch (e) { C.warn(e); } });
    }

    function onSystemChange() { if (cur.mode === "auto") apply(); }
    if (mq) { if (mq.addEventListener) mq.addEventListener("change", onSystemChange); else if (mq.addListener) mq.addListener(onSystemChange); }

    var api = {
      get: function () { return { mode: cur.mode, palette: cur.palette, resolved: resolved() }; },
      palettes: function () { return palettes.slice(); },
      resolved: resolved,
      set: function (next) {
        next = next || {};
        if (next.mode && MODES.indexOf(next.mode) >= 0) cur.mode = next.mode;
        if (next.palette && palettes.indexOf(next.palette) >= 0) cur.palette = next.palette;
        store.set({ mode: cur.mode, palette: cur.palette });
        apply();
      },
      toggle: function () { api.set({ mode: resolved() === "dark" ? "light" : "dark" }); },
      subscribe: function (fn) { listeners.push(fn); return function () { var i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; },
      // Colour swatch for a palette in the current mode, read from the real CSS.
      swatch: function (palette) {
        var probe = document.createElement("div");
        probe.setAttribute("data-palette", palette); probe.setAttribute("data-theme", resolved());
        probe.style.cssText = "position:absolute;visibility:hidden";
        document.body.appendChild(probe);
        var c = global.getComputedStyle(probe).getPropertyValue("--primary").trim();
        document.body.removeChild(probe);
        return c;
      },
      apply: apply,
      destroy: function () {
        if (mq) { if (mq.removeEventListener) mq.removeEventListener("change", onSystemChange); else if (mq.removeListener) mq.removeListener(onSystemChange); }
        listeners = [];
        if (original.theme === null) d.removeAttribute("data-theme"); else d.setAttribute("data-theme", original.theme);
        if (original.palette === null) d.removeAttribute("data-palette"); else d.setAttribute("data-palette", original.palette);
      }
    };
    apply();
    return api;
  };
})(window);

/* Clementine UI: a tiny inline-SVG icon set. Glyph characters (◐ ⚙ ✓) change shape between fonts and
   Android may render some as colour emoji; inline SVG looks the same everywhere and follows currentColor.
     html`<button>${Clementine.icon("plus")} Add</button>`            decorative icon (aria-hidden)
   Names: theme, settings, close, plus, check, circle, circle-half, circle-full. */
(function (global) {
  "use strict";
  var C = global.Clementine;

  var PATHS = {
    "theme": '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/>',
    "settings": '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>',
    "close": '<path d="M6 6l12 12M18 6L6 18"/>',
    "plus": '<path d="M12 5v14M5 12h14"/>',
    "check": '<path d="M5 12.5l4.5 4.5L19 7"/>',
    "circle": '<circle cx="12" cy="12" r="8"/>',
    "circle-half": '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>',
    "circle-full": '<circle cx="12" cy="12" r="8" fill="currentColor"/>'
  };

  C.icons = PATHS;
  C.icon = function (name, size) {
    var body = PATHS[name];
    if (!body) { C.warn('icon: unknown icon "' + name + '"'); return C.html.raw(""); }
    var s = size ? ' style="width:' + (+size) + 'px;height:' + (+size) + 'px"' : "";
    return C.html.raw('<svg class="cl-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"' + s + '>' + body + "</svg>");
  };
})(window);

/* Clementine data: backup and restore as a plain JSON file.
   File format: { clementine, format: 1, app, version, exportedAt, state }
   - device-local (ephemeral) keys and sync credentials are never included
   - restore either replaces local data or merges it (by id) with the file's data */
(function (global) {
  "use strict";
  var C = global.Clementine;

  function b64(text) {
    if (global.TextEncoder) {
      var bytes = new TextEncoder().encode(text), bin = "", step = 0x8000;
      for (var i = 0; i < bytes.length; i += step) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
      return btoa(bin);
    }
    return btoa(unescape(encodeURIComponent(text)));
  }
  C.base64 = {
    encode: b64,
    decode: function (b) {
      var bin = atob(String(b).replace(/\s/g, ""));
      if (global.TextDecoder) {
        var bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return new TextDecoder().decode(bytes);
      }
      return decodeURIComponent(escape(bin));
    }
  };

  function stamp() { return new Date().toISOString().slice(0, 10); }

  var backup = C.backup = {
    snapshot: function (app) {
      return { clementine: C.version, format: 1, app: app.id, version: app.version, exportedAt: new Date().toISOString(), state: app.snapshot() };
    },
    filename: function (app) { return app.id + "-backup-" + stamp() + ".json"; },

    // Save the backup. Inside Crate this goes through the native "save file" picker;
    // in a normal browser it is a regular download.
    download: function (app) {
      var text = JSON.stringify(backup.snapshot(app), null, 2), name = backup.filename(app);
      if (C.hub.has("saveFile")) {
        C.hub.call("saveFile", name, "application/json", b64(text));
        return { via: "hub", name: name };
      }
      var url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
      var a = document.createElement("a");
      a.href = url; a.download = name; a.style.display = "none";
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1500); // some WebViews read the blob lazily
      return { via: "download", name: name };
    },

    // Copy the backup JSON to the clipboard (with a fallback for restricted contexts).
    copy: function (app) {
      var text = JSON.stringify(backup.snapshot(app), null, 2);
      if (global.navigator && navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacyCopy(text); });
      }
      return Promise.resolve(legacyCopy(text));
    },

    // Validate a backup (text) for this app and return its state, migrated if needed. Throws friendly errors.
    parse: function (text, app) {
      var data;
      try { data = JSON.parse(text); } catch (e) { throw new Error(C.t("cl.backup.errJson")); }
      if (!C.isPlainObject(data)) throw new Error(C.t("cl.backup.errNotBackup"));
      var state = data.state;
      if (state === undefined) {
        var keys = Object.keys(app.snapshot());
        if (keys.some(function (k) { return Object.prototype.hasOwnProperty.call(data, k); })) state = data; // bare state object
      }
      if (!C.isPlainObject(state)) throw new Error(C.t("cl.backup.errOtherApp"));
      if (data.app && data.app !== app.id) throw new Error(C.t("cl.backup.errBelongs", { from: data.app, to: app.id }));
      if (data.version !== undefined && data.version !== app.version && app.def.persist && typeof app.def.persist.migrate === "function") state = app.def.persist.migrate(state, data.version);
      if (!C.isPlainObject(state)) throw new Error(C.t("cl.backup.errUpgrade"));
      return state;
    },

    // mode: "replace" | "merge"
    restore: function (app, text, mode) {
      var incoming = backup.parse(text, app);
      if (mode === "merge") {
        var merge = typeof app.def.merge === "function" ? app.def.merge : C.mergeById;
        app.applyLocal(merge(app.snapshot(), incoming, { remoteNewer: true }));
      } else app.applyLocal(incoming);
      return incoming;
    }
  };

  function legacyCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;top:0;left:0;opacity:0";
    document.body.appendChild(ta); ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }
})(window);

/* Clementine data: background sync engine.
   Local state is always the source of truth: the UI never waits for the network. The engine
   compares timestamps (last write wins), pushes after edits (debounced), pulls when the app comes
   back to the foreground, and retries after failures. Before it overwrites local data with remote
   data it keeps the previous local state ("restore previous" in Settings).

   An adapter talks to one backend:
     factory(config, ctx) -> { pull(), push(payload, rev), test(), validate() }
       pull()  -> null | { state, updatedAt, rev }
       push()  -> { rev }      throws an Error with code "conflict" if rev is stale
     Errors carry a code: "network" | "auth" | "conflict" | "config" | "server".
   Register with Clementine.sync.register(name, factory, meta) (see sync-gsheets.js). */
(function (global) {
  "use strict";
  var C = global.Clementine;
  var DEBOUNCE = 1200, STALE = 60000, BACKOFF = [5000, 15000, 60000, 300000];

  var registry = {};

  function syncError(code, message) { var e = new Error(message); e.code = code; return e; }

  // Shared HTTP helper for adapters: turns failures into coded errors, never includes secrets.
  function http(url, init, explain) {
    return fetch(url, init).then(function (res) { return res; }, function () {
      throw syncError("network", "Could not reach the server. Check your connection.");
    }).then(function (res) {
      if (res.ok) return res;
      var code = res.status === 401 || res.status === 403 ? "auth" : res.status === 409 || res.status === 412 || res.status === 422 ? "conflict" : res.status >= 500 ? "server" : "config";
      var msg = explain && explain(res.status);
      throw syncError(code, msg || "The server answered with HTTP " + res.status + ".");
    });
  }
  C.sync = {
    register: function (name, factory, meta) { registry[name] = { factory: factory, meta: meta || {} }; },
    providers: function () { return Object.keys(registry); },
    meta: function (name) { return registry[name] ? registry[name].meta : null; },
    _registry: function () { return registry; }, // for tests
    mergeById: C.mergeById,
    error: syncError,
    http: http,

    create: function (app, opts) {
      opts = opts || {};
      var store = C.settingsStore(app.id + ":clementine:sync");
      var prevStore = C.settingsStore(app.persistence.key + ":prev");
      var cfg = Object.assign({ provider: "", config: {}, auto: opts.auto !== false, lastSyncAt: 0, rev: null, dirty: false }, store.get({}));
      var status = { state: cfg.provider ? "idle" : "off", message: cfg.provider ? "Connected" : "Not set up" };
      var listeners = [], pushTimer = null, retryTimer = null, retryIdx = 0, busy = null, destroyed = false;

      function save() { store.set(cfg); }
      function redact(msg) {
        var t = cfg.config && cfg.config.token;
        msg = String(msg || "");
        return t && String(t).length > 3 ? msg.split(String(t)).join("***") : msg;
      }
      function setStatus(state, message) {
        status = { state: state, message: redact(message) };
        listeners.slice().forEach(function (fn) { try { fn(engine.status()); } catch (e) { C.warn(e); } });
      }
      function adapter(overrideCfg) {
        var useCfg = overrideCfg || cfg;
        var entry = registry[useCfg.provider];
        if (!entry) return null;
        return entry.factory(useCfg.config || {}, {
          appId: app.id,
          saveConfig: function (patch) { cfg.config = Object.assign({}, cfg.config, patch); save(); }
        });
      }
      function local() { return { state: app.snapshot(), updatedAt: app.updatedAt }; }

      function keepPrevious() {
        var l = local();
        prevStore.set({ state: l.state, updatedAt: l.updatedAt, savedAt: Date.now() });
      }
      function succeeded(message) {
        cfg.lastSyncAt = Date.now(); cfg.dirty = false; save();
        retryIdx = 0; clearTimeout(retryTimer);
        setStatus("synced", message || "Up to date");
      }
      function failed(err) {
        var code = err && err.code, msg = (err && err.message) || "Sync failed";
        if (code === "network") { setStatus("offline", "Offline - will sync when you are back online"); scheduleRetry(); }
        else if (code === "server") { setStatus("error", msg); scheduleRetry(); }
        else setStatus("error", msg);
        return { ok: false, error: redact(msg), code: code };
      }
      function scheduleRetry() {
        if (destroyed) return;
        clearTimeout(retryTimer);
        var wait = BACKOFF[Math.min(retryIdx++, BACKOFF.length - 1)];
        retryTimer = setTimeout(function () { engine.pull({ silent: true }); }, wait);
      }

      async function doPush(ad, rev, allowRetry) {
        var l = local();
        try {
          var res = await ad.push({ state: l.state, updatedAt: l.updatedAt }, rev);
          cfg.rev = res && res.rev !== undefined ? res.rev : cfg.rev;
          succeeded("Saved to the cloud");
          return { ok: true, pushed: true };
        } catch (err) {
          if (err.code === "conflict" && allowRetry) return reconcile(ad, false);
          throw err;
        }
      }

      // pull -> compare -> (apply remote | push local | nothing)
      async function reconcile(ad, allowRetry) {
        var remote = await ad.pull();
        var l = local();
        if (!remote || !remote.state) { cfg.rev = remote ? remote.rev : null; return doPush(ad, cfg.rev, allowRetry); }
        cfg.rev = remote.rev !== undefined ? remote.rev : null;
        var remoteAt = Number(remote.updatedAt) || 0;
        if (remoteAt > l.updatedAt) {
          keepPrevious();
          if (typeof opts.merge === "function" && l.updatedAt > 0) {
            var merged = opts.merge(l.state, remote.state, { remoteNewer: true });
            app.applyLocal(merged);               // merged result is new local data ...
            await doPush(ad, cfg.rev, false);     // ... and goes back to the cloud
            return { ok: true, merged: true };
          }
          app.applyRemote(remote.state, remoteAt);
          succeeded("Updated from the cloud");
          return { ok: true, pulled: true };
        }
        if (l.updatedAt > remoteAt) return doPush(ad, cfg.rev, allowRetry);
        succeeded("Up to date");
        return { ok: true };
      }

      function run(fn) { // one sync at a time; callers during a run share its result
        if (busy) return busy;
        busy = (async function () { try { return await fn(); } finally { busy = null; } })();
        return busy;
      }

      var engine = {
        configured: function () { return !!(cfg.provider && registry[cfg.provider]); },
        provider: function () { return cfg.provider; },
        auto: function () { return !!cfg.auto; },
        config: function () { return Object.assign({}, cfg.config); },
        status: function () { return { state: status.state, message: status.message, lastSyncAt: cfg.lastSyncAt, dirty: cfg.dirty, provider: cfg.provider, configured: engine.configured() }; },
        onStatus: function (fn) { listeners.push(fn); return function () { var i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; },

        configure: function (next) {
          cfg.provider = next.provider; cfg.config = Object.assign({}, next.config); cfg.auto = next.auto !== false;
          cfg.rev = null; cfg.dirty = false; save();
          setStatus("idle", "Connected");
        },
        disconnect: function () {
          clearTimeout(pushTimer); clearTimeout(retryTimer);
          cfg = { provider: "", config: {}, auto: cfg.auto, lastSyncAt: 0, rev: null, dirty: false };
          store.remove();
          setStatus("off", "Not set up");
        },
        validate: function (candidate) { var ad = adapter(candidate); return ad ? ad.validate() : "Pick a provider"; },
        // Checks credentials without touching local or remote data.
        test: async function (candidate) {
          var ad = adapter(candidate);
          if (!ad) return { ok: false, error: "Pick a provider" };
          var problem = ad.validate();
          if (problem) return { ok: false, error: problem };
          try { return { ok: true, message: await ad.test() }; }
          catch (err) {
            var t = candidate && candidate.config && candidate.config.token, msg = String(err.message || err);
            if (t) msg = msg.split(String(t)).join("***");
            return { ok: false, error: msg, code: err.code };
          }
        },

        // Called by the app after a data change (not for device-local UI state).
        notifyChange: function () {
          if (!engine.configured()) return;
          cfg.dirty = true; save();
          if (!cfg.auto) return;
          if (global.navigator && navigator.onLine === false) { setStatus("offline", "Offline - will sync when you are back online"); return; }
          clearTimeout(pushTimer);
          pushTimer = setTimeout(function () { engine.pull({ silent: true }); }, DEBOUNCE);
        },

        // Reconcile with the cloud now: applies newer remote data or pushes newer local data.
        pull: function (o) {
          if (!engine.configured()) return Promise.resolve({ ok: false, error: "Sync is not set up" });
          return run(async function () {
            var ad = adapter();
            var problem = ad.validate();
            if (problem) { setStatus("error", problem); return { ok: false, error: problem }; }
            setStatus("syncing", "Syncing...");
            try { return await reconcile(ad, true); } catch (err) { return failed(err); }
          });
        },
        syncNow: function () { return engine.pull({ silent: false }); },

        hasPrevious: function () { var p = prevStore.get(null); return !!(p && p.state); },
        previousInfo: function () { var p = prevStore.get(null); return p ? { savedAt: p.savedAt, updatedAt: p.updatedAt } : null; },
        // Put back the local data that was replaced by the last pull. It becomes the newest data (and syncs up).
        restorePrevious: function () {
          var p = prevStore.get(null);
          if (!p || !p.state) return false;
          keepPrevious();
          app.applyLocal(p.state);
          return true;
        },
        destroy: function () {
          destroyed = true; clearTimeout(pushTimer); clearTimeout(retryTimer);
          global.removeEventListener("online", onOnline);
          document.removeEventListener("visibilitychange", onVisible);
          listeners = [];
        }
      };

      function onOnline() { if (engine.configured() && cfg.auto && (cfg.dirty || status.state === "offline" || status.state === "error")) engine.pull({ silent: true }); }
      function onVisible() {
        if (document.visibilityState !== "visible" || !engine.configured() || !cfg.auto) return;
        if (Date.now() - (cfg.lastSyncAt || 0) >= STALE) engine.pull({ silent: true });
      }
      global.addEventListener("online", onOnline);
      document.addEventListener("visibilitychange", onVisible);
      return engine;
    }
  };
})(window);

/* Clementine sync adapter: Google Sheets through a Google Apps Script web app.
   Wire format (kept simple so the script in docs/sync-gsheets-Code.gs stays tiny):
     POST text/plain  { token, action: "pull" }                              -> { ok, state, updatedAt }
     POST text/plain  { token, action: "push", updatedAt, state }            -> { ok }
   text/plain avoids a CORS preflight, which Apps Script cannot answer. */
(function (global) {
  "use strict";
  var C = global.Clementine, S = C.sync;

  S.register("gsheets", function (config) {
    function call(body) {
      return S.http(config.url, { method: "POST", redirect: "follow", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(Object.assign({ token: config.token }, body)) },
        function (status) { return status === 401 || status === 403 ? "Apps Script refused the request. Deploy it with access set to \"Anyone\"." : null; })
        .then(function (res) { return res.text(); })
        .then(function (text) {
          var data;
          try { data = JSON.parse(text); }
          catch (e) { throw S.error("config", "Apps Script returned a web page instead of JSON. Re-deploy it as a Web app with access \"Anyone\" and use the /exec URL."); }
          if (!data.ok) throw S.error(/token/i.test(data.error || "") ? "auth" : "config", data.error || "The script reported an error.");
          return data;
        });
    }
    return {
      validate: function () {
        if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(config.url || "")) return "Enter the Apps Script web app URL (it starts with https://script.google.com/).";
        if (!config.token) return "Enter the secret token you set in the script.";
        return null;
      },
      test: function () { return call({ action: "pull" }).then(function () { return "Connected to Google Sheets."; }); },
      pull: function () {
        return call({ action: "pull" }).then(function (d) {
          return d.state && typeof d.state === "object" ? { state: d.state, updatedAt: Number(d.updatedAt) || 0, rev: Number(d.updatedAt) || 0 } : null;
        });
      },
      push: function (payload) {
        return call({ action: "push", updatedAt: payload.updatedAt, state: payload.state }).then(function () { return { rev: payload.updatedAt }; });
      }
    };
  }, {
    label: "Google Sheets",
    help: "Paste the Apps Script web app URL and the token you chose in the script (see docs/sync-gsheets-Code.gs).",
    fields: [
      { name: "url", label: "Web app URL", type: "url", placeholder: "https://script.google.com/macros/s/.../exec", required: true },
      { name: "token", label: "Secret token", type: "password", required: true, hint: "Stored only on this device." }
    ]
  });
})(window);

/* Clementine sync adapter: one JSON file in a GitHub repository (Contents API).
   Conflict detection uses the file's blob sha: a PUT with a stale sha is rejected (409/422). */
(function (global) {
  "use strict";
  var C = global.Clementine, S = C.sync;
  var API = "https://api.github.com";

  S.register("github", function (config, ctx) {
    var path = String(config.path || "clementine-" + ctx.appId + ".json").replace(/^\/+/, "");
    function url() {
      return API + "/repos/" + encodeURIComponent(config.owner) + "/" + encodeURIComponent(config.repo) + "/contents/" + path.split("/").map(encodeURIComponent).join("/");
    }
    function headers(accept) {
      return { Authorization: "Bearer " + config.token, Accept: accept || "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };
    }
    function explain(status) {
      if (status === 401) return "GitHub rejected the token. Check that it is valid and has not expired.";
      if (status === 403) return "GitHub refused access (token lacks Contents read/write on this repository, or rate limit).";
      if (status === 404) return "Repository not found. Check owner and repository name, and that the token can see it.";
      if (status === 409 || status === 422) return "The file changed on GitHub meanwhile.";
      return null;
    }
    function read() { // -> null (no file yet) | { sha, doc }
      var q = config.branch ? "?ref=" + encodeURIComponent(config.branch) : "";
      return fetch(url() + q, { headers: headers() }).then(function (res) { return res; }, function () { throw S.error("network", "Could not reach GitHub. Check your connection."); })
        .then(function (res) {
          if (res.status === 404) {
            // 404 means "no such file" only when the repo itself is readable; GitHub also uses it for a bad repo/token.
            return fetch(API + "/repos/" + encodeURIComponent(config.owner) + "/" + encodeURIComponent(config.repo), { headers: headers() })
              .then(function (r2) { if (!r2.ok) throw S.error(r2.status === 404 ? "config" : "auth", explain(r2.status === 404 ? 404 : r2.status) || "Cannot read the repository."); return null; });
          }
          if (!res.ok) throw S.error(res.status === 401 || res.status === 403 ? "auth" : res.status >= 500 ? "server" : "config", explain(res.status) || "GitHub answered with HTTP " + res.status + ".");
          return res.json().then(function (meta) {
            if (meta.content && meta.encoding === "base64") return { sha: meta.sha, doc: JSON.parse(C.base64.decode(meta.content)) };
            return S.http(url() + q, { headers: headers("application/vnd.github.raw+json") }, explain).then(function (r) { return r.text(); })
              .then(function (text) { return { sha: meta.sha, doc: JSON.parse(text) }; });
          });
        });
    }
    return {
      validate: function () {
        if (!config.token) return "Enter a GitHub token.";
        if (!config.owner || !config.repo) return "Enter the repository owner and name.";
        return null;
      },
      test: function () {
        return read().then(function (r) { return r ? "Connected. Found " + path + "." : "Connected. " + path + " will be created on the first sync."; });
      },
      pull: function () {
        return read().then(function (r) {
          if (!r || !r.doc || !r.doc.state) return r ? { state: null, rev: r.sha } : null;
          return { state: r.doc.state, updatedAt: Number(r.doc.updatedAt) || 0, rev: r.sha };
        });
      },
      push: function (payload, rev) {
        var doc = { clementine: C.version, app: ctx.appId, updatedAt: payload.updatedAt, state: payload.state };
        var body = { message: "Clementine sync: " + ctx.appId, content: C.base64.encode(JSON.stringify(doc, null, 2)) };
        if (rev) body.sha = rev;
        if (config.branch) body.branch = config.branch;
        return S.http(url(), { method: "PUT", headers: Object.assign({ "Content-Type": "application/json" }, headers()), body: JSON.stringify(body) }, explain)
          .then(function (res) { return res.json(); })
          .then(function (data) { return { rev: data && data.content && data.content.sha }; });
      }
    };
  }, {
    label: "GitHub repository file",
    help: "Stores one JSON file in a repository you own. Use a fine-grained token limited to that repository with Contents: read and write.",
    fields: [
      { name: "owner", label: "Owner", placeholder: "your-github-name", required: true },
      { name: "repo", label: "Repository", placeholder: "my-app-data", required: true },
      { name: "path", label: "File path", placeholder: "data/app.json", hint: "Created on first sync. Defaults to clementine-<app>.json." },
      { name: "branch", label: "Branch", placeholder: "main", hint: "Leave empty for the default branch." },
      { name: "token", label: "Token", type: "password", required: true, hint: "Stored only on this device. Prefer a private repository." }
    ]
  });
})(window);

/* Clementine sync adapter: one file in a (secret) GitHub Gist.
   Gists have no conditional update, so push() re-reads the gist first and refuses to overwrite a
   version it has not seen (error code "conflict"). Without a gist id the first push creates a secret gist. */
(function (global) {
  "use strict";
  var C = global.Clementine, S = C.sync;
  var API = "https://api.github.com";

  S.register("gist", function (config, ctx) {
    var filename = config.filename || "clementine-" + ctx.appId + ".json";
    function headers() {
      return { Authorization: "Bearer " + config.token, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "Content-Type": "application/json" };
    }
    function explain(status) {
      if (status === 401) return "GitHub rejected the token. Check that it is valid and is a classic token with the gist scope.";
      if (status === 403) return "GitHub refused access (the token needs the gist scope, or a rate limit applies).";
      if (status === 404) return "Gist not found. Check the id, and that the token belongs to the gist's owner.";
      return null;
    }
    function version(g) { return g.history && g.history[0] && g.history[0].version; }
    function readGist() {
      return S.http(API + "/gists/" + encodeURIComponent(config.gistId), { headers: headers() }, explain).then(function (r) { return r.json(); });
    }
    function readFile(g) { // -> text or null
      var f = g.files && g.files[filename];
      if (!f) return Promise.resolve(null);
      if (!f.truncated) return Promise.resolve(f.content);
      return S.http(f.raw_url, { headers: { Authorization: "Bearer " + config.token } }, explain).then(function (r) { return r.text(); });
    }
    return {
      validate: function () { return config.token ? null : "Enter a classic GitHub token with the gist scope."; },
      test: function () {
        if (!config.gistId) {
          return S.http(API + "/gists?per_page=1", { headers: headers() }, explain).then(function () { return "Connected. A secret gist will be created on the first sync."; });
        }
        return readGist().then(function (g) { return g.files && g.files[filename] ? "Connected. Found " + filename + "." : "Connected. " + filename + " will be added on the first sync."; });
      },
      pull: function () {
        if (!config.gistId) return Promise.resolve(null);
        return readGist().then(function (g) {
          return readFile(g).then(function (text) {
            if (!text) return { state: null, rev: version(g) };
            var doc = JSON.parse(text);
            return { state: doc.state || null, updatedAt: Number(doc.updatedAt) || 0, rev: version(g) };
          });
        });
      },
      push: function (payload, rev) {
        var doc = { clementine: C.version, app: ctx.appId, updatedAt: payload.updatedAt, state: payload.state };
        var files = {}; files[filename] = { content: JSON.stringify(doc, null, 2) };
        if (!config.gistId) {
          return S.http(API + "/gists", { method: "POST", headers: headers(), body: JSON.stringify({ description: "Clementine data for " + ctx.appId, public: false, files: files }) }, explain)
            .then(function (r) { return r.json(); })
            .then(function (g) { config.gistId = g.id; ctx.saveConfig({ gistId: g.id }); return { rev: version(g) }; });
        }
        return readGist().then(function (g) {
          if (rev && version(g) !== rev) throw S.error("conflict", "The gist changed meanwhile.");
          return S.http(API + "/gists/" + encodeURIComponent(config.gistId), { method: "PATCH", headers: headers(), body: JSON.stringify({ files: files }) }, explain)
            .then(function (r) { return r.json(); })
            .then(function (g2) { return { rev: version(g2) }; });
        });
      }
    };
  }, {
    label: "GitHub Gist",
    help: "Stores one file in a secret gist. Create a classic personal access token with only the \"gist\" scope (GitHub, Settings, Developer settings, Tokens (classic)). Leave the gist id empty to create a new gist.",
    fields: [
      { name: "gistId", label: "Gist id", placeholder: "(created automatically)", hint: "Fill this on your other devices to share the same gist." },
      { name: "token", label: "Token", type: "password", required: true, hint: "Stored only on this device. Secret gists are unlisted, not encrypted." }
    ]
  });
})(window);

/* Clementine UI: the built-in Settings dialog: Appearance, Backup, Sync and About, plus optional
   app-specific content (createApp({ settings: ctx => html`...` })).
   Form values live in a small draft object, so refreshing the dialog (status changes, theme changes)
   never wipes what the user is typing. */
(function (global) {
  "use strict";
  var C = global.Clementine, html = C.html;

  function ui(app) { return app._ui || (app._ui = { dialog: null, editing: false, draft: null, test: null, busy: false }); }

  function draftFromEngine(app) {
    var s = app.sync;
    return { provider: s.provider() || (C.sync.providers()[0] || ""), config: s.configured() ? s.config() : {}, auto: s.configured() ? s.auto() : true };
  }

  function syncSection(app) {
    var s = app.sync, st = s.status(), u = ui(app), t = app.t;
    var showForm = !s.configured() || u.editing;
    if (!showForm) {
      var dot = st.state === "synced" ? "is-ok" : st.state === "syncing" ? "is-busy" : st.state === "error" || st.state === "offline" ? "is-error" : "";
      var last = st.lastSyncAt ? " · " + t("cl.sync.lastSync", { when: new Date(st.lastSyncAt).toLocaleString(app.i18n.intlLocale(), { dateStyle: "medium", timeStyle: "short" }) }) : "";
      var meta = C.sync.meta(s.provider());
      return html`<div class="cl-stack">
        <div class="cl-row"><span class="cl-dot ${dot}"></span><span class="cl-grow cl-wrap"><strong>${meta ? meta.label : s.provider()}</strong> · ${st.message}${last}</span></div>
        <div class="cl-row">
          <button type="button" class="cl-btn cl-btn-primary" data-action="sync.now"${u.busy ? " disabled" : ""}>${t("cl.sync.now")}</button>
          <button type="button" class="cl-btn" data-action="sync.edit">${t("cl.edit")}</button>
          <button type="button" class="cl-btn cl-btn-danger" data-action="sync.disconnect">${t("cl.disconnect")}</button>
        </div>
        ${s.hasPrevious() ? html`<div class="cl-notice">${t("cl.sync.replacedNotice")} <button type="button" class="cl-btn cl-btn-sm" data-action="sync.restorePrev">${t("cl.sync.restorePrev")}</button></div>` : ""}
      </div>`;
    }
    var d = u.draft || (u.draft = draftFromEngine(app)), meta2 = C.sync.meta(d.provider) || { fields: [] };
    return html`<form class="cl-stack" data-action="sync.save" novalidate>
      <div class="cl-field"><label for="sync-provider">${t("cl.sync.where")}</label>
        <select id="sync-provider" data-action="sync.provider">${C.sync.providers().map(function (p) { return html`<option value="${p}"${p === d.provider ? " selected" : ""}>${C.sync.meta(p).label}</option>`; })}</select></div>
      ${meta2.help ? html`<p class="cl-muted cl-wrap">${meta2.help}</p>` : ""}
      ${(meta2.fields || []).map(function (f) {
        return C.forms.field({ label: f.label, name: "sync-" + f.name, id: "sync-f-" + f.name, type: f.type || "text", value: d.config[f.name], placeholder: f.placeholder, hint: f.hint,
          required: f.required, action: "sync.field", on: "input", autocomplete: "off", attrs: { "data-field": f.name, autocapitalize: "off", spellcheck: "false" } });
      })}
      ${C.forms.field({ label: t("cl.sync.auto"), name: "sync-auto", id: "sync-f-auto", type: "checkbox", value: d.auto, action: "sync.auto" })}
      ${u.test ? html`<div class="cl-notice ${u.test.ok ? "is-ok" : "is-danger"}" role="status">${u.test.ok ? u.test.message : u.test.error}</div>` : ""}
      <div class="cl-row">
        <button type="submit" class="cl-btn cl-btn-primary"${u.busy ? " disabled" : ""}>${s.configured() ? t("cl.save") : t("cl.sync.connect")}</button>
        <button type="button" class="cl-btn" data-action="sync.test"${u.busy ? " disabled" : ""}>${t("cl.sync.test")}</button>
        ${s.configured() ? html`<button type="button" class="cl-btn cl-btn-ghost" data-action="sync.cancel">${t("cl.cancel")}</button>` : ""}
      </div>
    </form>`;
  }

  function render(app) {
    var th = app.theme.get(), pal = app.theme.palettes(), t = app.t, langs = app.i18n.available();
    var extra = typeof app.def.settings === "function" ? app.def.settings({ app: app, state: app.state, html: html, t: app.t, i18n: app.i18n, locale: app.i18n.locale() }) : null;
    var persistStatus = app.persistence.status();
    return html`<div class="cl-stack cl-stack-lg">
      ${persistStatus.ok ? "" : html`<div class="cl-notice is-danger" role="alert">${t("cl.settings.storage", { message: persistStatus.message })}</div>`}
      ${extra ? html`<section><h3 class="cl-section-title">${app.title}</h3>${extra}</section>` : ""}
      ${langs.length > 1 ? html`<section><h3 class="cl-section-title">${t("cl.language")}</h3>
        <div class="cl-field"><label for="lang-select">${t("cl.language.label")}</label>
          <select id="lang-select" data-action="lang.set"><option value="system"${app.i18n.choice() === "system" ? " selected" : ""}>${t("cl.language.system")}</option>${langs.map(function (l) { return html`<option value="${l.id}"${app.i18n.choice() === l.id ? " selected" : ""}>${l.label}</option>`; })}</select></div>
      </section>` : ""}
      <section><h3 class="cl-section-title">${t("cl.appearance")}</h3>
        <div class="cl-seg" role="group" aria-label="${t("cl.mode.label")}">${["auto", "light", "dark"].map(function (m) {
          return html`<button type="button" data-action="theme.mode" data-mode="${m}" aria-pressed="${String(th.mode === m)}">${t("cl.mode." + m)}</button>`;
        })}</div>
        ${pal.length > 1 ? html`<div class="cl-row cl-mt" role="group" aria-label="${t("cl.palette.label")}">${pal.map(function (p) {
          return html`<button type="button" class="cl-swatch" data-action="theme.palette" data-palette="${p}" aria-label="${p}" title="${p}" aria-pressed="${String(th.palette === p)}" style="background:${app.theme.swatch(p)}"></button>`;
        })}</div>` : ""}
      </section>
      <section><h3 class="cl-section-title">${t("cl.backup")}</h3>
        <p class="cl-muted">${t("cl.backup.info")}</p>
        <div class="cl-row cl-mt">
          <button type="button" class="cl-btn" data-action="backup.download">${t("cl.backup.download")}</button>
          <button type="button" class="cl-btn" data-action="backup.copy">${t("cl.backup.copy")}</button>
          <button type="button" class="cl-btn" data-action="backup.pick">${t("cl.backup.pick")}</button>
          <input type="file" class="cl-sr-only" accept="application/json,.json" data-action="backup.file" tabindex="-1" aria-label="${t("cl.backup.fileLabel")}">
        </div>
      </section>
      ${app.def.sync === false ? "" : html`<section><h3 class="cl-section-title">${t("cl.sync")}</h3>${syncSection(app)}</section>`}
      <section><h3 class="cl-section-title">${t("cl.about")}</h3>
        <p class="cl-muted cl-wrap">${app.title} · Clementine ${C.version} <span title="${t("cl.about.build")}">(build ${C.build})</span><br>${t("cl.about.offline")}</p>
      </section>
    </div>`;
  }

  function refresh(app) {
    var u = ui(app);
    if (u.dialog && u.dialog.body && document.body.contains(u.dialog.body)) {
      C.patch(u.dialog.body, render(app));
      var head = u.dialog.el.querySelector(".cl-modal-head h2"), done = u.dialog.el.querySelector(".cl-modal-foot button");
      if (head) head.textContent = app.t("cl.settings");
      if (done) done.textContent = app.t("cl.done");
    }
  }

  function open(app) {
    var u = ui(app);
    if (u.dialog) return u.dialog;
    u.editing = false; u.draft = null; u.test = null;
    var d = C.dialog({ title: app.t("cl.settings"), body: render(app), size: "lg", parent: app.root, buttons: [{ label: app.t("cl.done"), value: true, variant: "primary" }] });
    u.dialog = d;
    d.then(function () { if (u.dialog === d) u.dialog = null; });
    return d;
  }

  function busy(app, on) { ui(app).busy = on; refresh(app); }

  function actions(app) {
    var u = function () { return ui(app); }, t = app.t;
    return {
      "settings.open": function () { open(app); },
      "modal.open": function (ctx) { app.modal.open(ctx.data.modal); },
      "modal.close": function (ctx) {
        var m = ctx.data.modal ? app.root.querySelector("#" + ctx.data.modal) : ctx.el.closest(".cl-backdrop");
        if (m) C.modal.close(m);
      },
      "lang.set": function (ctx) { app.i18n.setLocale(ctx.value); },
      "theme.toggle": function () { app.theme.toggle(); },
      "theme.mode": function (ctx) { app.theme.set({ mode: ctx.data.mode }); },
      "theme.palette": function (ctx) { app.theme.set({ palette: ctx.data.palette }); },

      "backup.download": function () { var r = C.backup.download(app); C.toast(r.via === "hub" ? t("cl.backup.chooseWhere") : t("cl.backup.downloaded")); },
      "backup.copy": function () { return C.backup.copy(app).then(function (ok) { C.toast(ok ? t("cl.backup.copied") : t("cl.backup.copyFailed"), ok ? {} : { tone: "danger" }); }); },
      "backup.pick": function (ctx) { var f = ctx.el.parentNode.querySelector('input[type="file"]'); if (f) f.click(); },
      "backup.file": function (ctx) {
        var input = ctx.el, file = input.files && input.files[0];
        if (!file) return;
        return file.text().then(function (text) {
          try { C.backup.parse(text, app); } catch (err) { return C.alert(err.message, { title: t("cl.backup.cannotRestore") }); }
          var parts = t("cl.backup.apply", { name: "\u0000" }).split("\u0000");   // keeps the file name in <strong>
          return C.dialog({ title: t("cl.backup.restoreTitle"), parent: app.root,
            body: html`<p>${parts[0]}<strong class="cl-wrap">${file.name}</strong>${parts[1] || ""}</p><p class="cl-muted">${t("cl.backup.applyHelp")}</p>`,
            buttons: [{ label: t("cl.cancel"), value: undefined }, { label: t("cl.merge"), value: "merge", variant: "primary" }, { label: t("cl.replace"), value: "replace", variant: "danger" }] })
            .then(function (mode) {
              if (!mode) return;
              C.backup.restore(app, text, mode);
              C.toast(mode === "merge" ? t("cl.backup.merged") : t("cl.backup.restored"));
            });
        }).then(function () { input.value = ""; }, function (err) { input.value = ""; throw err; });
      },

      "sync.provider": function (ctx) { var d = u().draft = u().draft || draftFromEngine(app); d.provider = ctx.value; d.config = d.provider === app.sync.provider() ? app.sync.config() : {}; u().test = null; refresh(app); },
      "sync.field": function (ctx) { var d = u().draft = u().draft || draftFromEngine(app); d.config[ctx.el.getAttribute("data-field")] = ctx.value; },
      "sync.auto": function (ctx) { var d = u().draft = u().draft || draftFromEngine(app); d.auto = !!ctx.value; },
      "sync.edit": function () { u().editing = true; u().draft = draftFromEngine(app); u().test = null; refresh(app); },
      "sync.cancel": function () { u().editing = false; u().draft = null; u().test = null; refresh(app); },
      "sync.test": function () {
        var d = u().draft || draftFromEngine(app);
        busy(app, true);
        return app.sync.test({ provider: d.provider, config: d.config }).then(function (r) { u().test = r; busy(app, false); });
      },
      "sync.save": function () {
        var d = u().draft || draftFromEngine(app), problem = app.sync.validate({ provider: d.provider, config: d.config });
        if (problem) { u().test = { ok: false, error: problem }; refresh(app); return; }
        app.sync.configure({ provider: d.provider, config: d.config, auto: d.auto });
        u().editing = false; u().draft = null; u().test = null;
        busy(app, true);
        return app.sync.syncNow().then(function (r) {
          busy(app, false);
          C.toast(r.ok ? t("cl.sync.on") : t("cl.sync.savedBut", { error: r.error }), r.ok ? {} : { tone: "danger", ms: 6000 });
        });
      },
      "sync.now": function () {
        busy(app, true);
        return app.sync.syncNow().then(function (r) { busy(app, false); C.toast(r.ok ? t("cl.sync.synced") : r.error, r.ok ? {} : { tone: "danger", ms: 6000 }); });
      },
      "sync.disconnect": function () {
        return C.confirm(t("cl.sync.disconnectConfirm"), { okLabel: t("cl.disconnect") }).then(function (ok) {
          if (!ok) return;
          app.sync.disconnect(); u().draft = null; u().editing = false; u().test = null; refresh(app);
          C.toast(t("cl.sync.disconnected"));
        });
      },
      "sync.restorePrev": function () {
        return C.confirm(t("cl.sync.restoreConfirm"), { okLabel: t("cl.restore") }).then(function (ok) {
          if (ok && app.sync.restorePrevious()) { refresh(app); C.toast(t("cl.sync.restored")); }
        });
      }
    };
  }

  C.settings = { open: open, refresh: refresh, render: render, actions: actions };
})(window);

/* Clementine UI: the app shell: a header (logo, title, version, sync dot, theme toggle, settings)
   and an optional footer. Configure with createApp({ shell: { title, logo, version, actions, footer } })
   or turn it off with shell: false. title may be a function, ({ t }) => t("app.title"), to follow the language. */
(function (global) {
  "use strict";
  var C = global.Clementine, html = C.html;

  function header(app) {
    var o = app.shellOptions, st = app.sync.status(), t = app.t;
    var dot = st.state === "synced" ? "is-ok" : st.state === "syncing" ? "is-busy" : st.state === "error" || st.state === "offline" ? "is-error" : "";
    var custom = typeof o.actions === "function" ? o.actions({ app: app, state: app.state, html: html }) : "";
    return html`<div class="cl-brand">
        <div class="cl-logo" aria-hidden="true">${o.logo || app.title.charAt(0).toUpperCase()}</div>
        <div class="cl-row" style="gap:8px"><h1 class="cl-title">${typeof o.title === "function" ? o.title({ app: app, t: t }) : o.title || app.title}</h1>${o.version ? html`<span class="cl-ver">${o.version}</span>` : ""}</div>
      </div>
      <div class="cl-actions">
        ${custom}
        ${app.sync.configured() ? html`<button type="button" class="cl-btn cl-btn-ghost cl-btn-icon" data-action="settings.open" aria-label="${t("cl.shell.syncStatus", { message: st.message })}" title="${st.message}"><span class="cl-dot ${dot}"></span></button>` : ""}
        <button type="button" class="cl-btn cl-btn-icon" data-action="theme.toggle" aria-label="${t("cl.shell.theme")}" title="${t("cl.shell.themeTitle")}">${C.icon("theme")}</button>
        <button type="button" class="cl-btn cl-btn-icon" data-action="settings.open" aria-label="${t("cl.settings")}" title="${t("cl.settings")}">${C.icon("settings")}</button>
      </div>`;
  }

  C.shell = {
    mount: function (app) {
      var o = app.shellOptions;
      if (!o) return;
      var head = document.createElement("header");
      head.className = "cl-topbar"; head.setAttribute("data-shell", "");
      app.root.insertBefore(head, app.root.firstChild);
      app._shellHead = head;
      if (o.footer !== false) {
        var foot = document.createElement("footer");
        foot.className = "cl-footer"; foot.setAttribute("data-shell-footer", "");
        app.root.appendChild(foot);
        app._shellFoot = foot;
      }
      C.shell.refresh(app);
    },
    refresh: function (app) {
      if (app._shellHead) C.patch(app._shellHead, header(app));
      if (app._shellFoot) {
        var o = app.shellOptions;
        C.patch(app._shellFoot, typeof o.footer === "string" ? C.html`${o.footer}` : C.html`${app.title} · Clementine ${C.version}`);
      }
    },
    unmount: function (app) {
      [app._shellHead, app._shellFoot].forEach(function (n) { if (n && n.parentNode) n.parentNode.removeChild(n); });
      app._shellHead = app._shellFoot = null;
    }
  };
})(window);

/* Clementine core: createApp() wires everything together.

   const app = Clementine.createApp({
     id: "my-app",                         // lowercase letters, digits, "-"; must match manifest.json
     name: "My app",                       // shown in the header (default: the build name)
     state: { items: [], ui: {} },         // defaults; saved data is merged over them
     persist: { key, version, migrate(old, fromVersion), ephemeral: ["ui"] },
     seed() { return { items: [...] }; },  // first run only
     render({ state, html, t, app, $ }) { return html`...`; },  // or { regionName: fn } for several regions; t() translates (see core/i18n.js)
     actions: { "item.add"({ state, form, data, id, app }) { ... } },
     settings({ app, html }) { return html`...`; },             // extra block in Settings
     sync: { merge }, shell: { version: "1.0" },
     theme: "mint"                         // default palette
   });

   render() is a pure function of state. Every state write re-renders (coalesced into one pass),
   saves to localStorage and, if sync is set up, schedules a sync. */
(function (global) {
  "use strict";
  var C = global.Clementine;

  C.createApp = function createApp(def) {
    if (!def || !/^[a-z0-9-]+$/.test(def.id || "")) throw new Error('createApp: "id" is required and may only contain a-z, 0-9 and "-".');
    var build = global.__CLEMENTINE_BUILD__ || {};
    var persistOpts = Object.assign({ version: 1, ephemeral: [] }, def.persist);
    persistOpts.key = persistOpts.key || def.id + ":clementine:data";

    var app = { def: def, id: def.id, title: def.name || build.name || def.id, version: persistOpts.version, updatedAt: 0, started: false,
                shellOptions: def.shell === false ? null : (typeof def.shell === "object" ? def.shell : {}) };
    var store, persistence, actionsCtl, unsubscribe, ownedRoot = false, remoteStamp = null, prevActiveRoot = null, prevI18n = null, unsubscribeI18n, warnedRegion = {};

    app.persistence = persistence = C.persistence({ key: persistOpts.key, version: persistOpts.version, migrate: persistOpts.migrate, adapter: persistOpts.adapter,
      onStatus: function () { if (app.started) { C.settings.refresh(app); } } });

    // translate: app text and Clementine's own text alike (the i18n object exists once the app has started)
    app.t = function (key, vars) { return app.i18n ? app.i18n.t(key, vars) : C.t(key, vars); };

    app.$ = function (sel) { return C.$(sel, app.root); };
    app.$$ = function (sel) { return C.$$(sel, app.root); };
    app.toast = C.toast; app.confirm = C.confirm; app.dialog = C.dialog;
    app.modal = {
      open: function (id) { var el = app.root.querySelector("#" + id) || document.getElementById(id); return C.modal.open(el || id); },
      close: function (id) { var el = app.root.querySelector("#" + id) || document.getElementById(id); C.modal.close(el || id); }
    };

    /* ------------------------------------------------------------ data */
    app.snapshot = function () { return store.snapshot(); };
    // Replace data as a local edit: bumps updatedAt and syncs.
    app.applyLocal = function (snapshot) { store.replace(snapshot); store.flush(); };
    // Replace data with what the cloud has: keeps the cloud's timestamp, does not echo back.
    app.applyRemote = function (snapshot, updatedAt) { remoteStamp = updatedAt || Date.now(); store.replace(snapshot); store.flush(); };
    app.flush = function () { store.flush(); };

    function onChange(info) {
      var fromRemote = remoteStamp !== null;
      if (fromRemote) { app.updatedAt = remoteStamp; remoteStamp = null; }
      else if (info.data) app.updatedAt = Date.now();
      persistence.save(store.raw(), app.updatedAt);
      app.render();
      C.settings.refresh(app);                   // keeps an open Settings dialog (and its app block) current
      if (info.data && !fromRemote && app.sync) app.sync.notifyChange();
    }

    /* ---------------------------------------------------------- render */
    app.render = function () {
      if (!app.started || !def.render) return;
      var regions = typeof def.render === "function" ? { main: def.render } : def.render;
      Object.keys(regions).forEach(function (name) {
        var target = app.root.querySelector('[data-region="' + name + '"]');
        if (!target) { if (!warnedRegion[name]) { warnedRegion[name] = 1; C.warn('render: no element with data-region="' + name + '" in body.html'); } return; }
        store.setRendering(true);
        try {
          var out = regions[name]({ state: app.state, html: C.html, esc: C.esc, app: app, $: app.$, t: app.t, i18n: app.i18n, locale: app.i18n.locale() });
          if (out !== undefined) C.patch(target, out);
        } catch (e) { C.reportError(e); }
        finally { store.setRendering(false); }
      });
    };

    /* ----------------------------------------------------------- start */
    app.start = function (rootEl) {
      if (app.started) return app;
      // validate first, so a mistake in createApp() leaves no global state behind
      var builtin = C.settings.actions(app), user = def.actions || {};
      Object.keys(user).forEach(function (k) { if (builtin[k]) throw new Error('createApp: action name "' + k + '" is reserved by Clementine.'); });
      try { return boot(rootEl, builtin, user); }
      catch (e) {
        if (app.theme) app.theme.destroy();
        if (app.i18n) { app.i18n.destroy(); app.i18n = null; }
        if (unsubscribeI18n) unsubscribeI18n();
        C.activeI18n = prevI18n;
        if (app.sync) app.sync.destroy();
        if (unsubscribe) unsubscribe();
        if (actionsCtl) actionsCtl.destroy();
        C.activeRoot = prevActiveRoot;
        app.started = false;
        throw e;
      }
    };

    function boot(rootEl, builtin, user) {
      var root = app.root = rootEl || document.getElementById("clementine-root") || document.body;
      root.classList.add("cl-app");
      var markup = def.body !== undefined ? String(def.body) : null;
      if (!root.hasChildNodes()) {
        var tpl = document.getElementById("clementine-body");
        if (markup !== null) { root.innerHTML = markup; ownedRoot = true; }
        else if (tpl && tpl.content) { root.appendChild(tpl.content.cloneNode(true)); ownedRoot = true; }
      }
      prevActiveRoot = C.activeRoot; C.activeRoot = root;
      prevI18n = C.activeI18n; app.i18n = C.activeI18n = C.createI18n(def.id);   // before anything is drawn: the saved language is used from the first paint

      var loaded = persistence.load();
      var initial = loaded.state;
      app.updatedAt = loaded.updatedAt || 0;
      if (!initial) { initial = typeof def.seed === "function" ? def.seed() : {}; app.updatedAt = 0; } // seed data never beats real cloud data
      initial = Object.assign({}, C.clone(def.state || {}), initial);
      app.store = store = C.store(initial, { ephemeral: persistOpts.ephemeral });
      app.state = store.state;

      app.theme = C.createTheme(def.id, { palette: typeof def.theme === "string" ? def.theme : def.theme && def.theme.palette, mode: def.theme && def.theme.mode });
      app.sync = def.sync === false ? C.noSync() : C.sync.create(app, typeof def.sync === "object" ? def.sync : {});
      app.sync.onStatus(function () { if (app.started) { C.shell.refresh(app); C.settings.refresh(app); } });
      app.theme.subscribe(function () { if (app.started) { C.shell.refresh(app); C.settings.refresh(app); } });
      unsubscribeI18n = app.i18n.subscribe(function () { if (app.started) { app.render(); C.shell.refresh(app); C.settings.refresh(app); } });   // a language change is not a data change: nothing is saved or synced

      if (def.render && typeof def.render === "function" && !root.querySelector('[data-region="main"]')) {
        var main = document.createElement("main"); main.setAttribute("data-region", "main");
        var foot = root.querySelector("[data-shell-footer]");
        root.insertBefore(main, foot);
      }

      var registry = Object.assign({}, builtin, user);
      actionsCtl = C.actions(root, registry, function (el, event) {
        var ctx = { app: app, state: app.state, el: el, event: event, data: Object.assign({}, el.dataset), id: el.dataset.id, html: C.html, $: app.$,
                    t: app.t, i18n: app.i18n, locale: app.i18n.locale(), toast: C.toast, confirm: C.confirm, value: el.type === "checkbox" ? el.checked : el.value };
        if (el.tagName === "FORM") { ctx.form = C.formData(el); ctx.formEl = el; } else ctx.formEl = el.form || null;
        return ctx;
      });

      app.started = true;
      C.shell.mount(app);
      unsubscribe = store.subscribe(onChange);
      app.render();
      if (typeof def.onStart === "function") def.onStart(app);
      if (app.sync.configured() && app.sync.auto()) app.sync.pull({ silent: true });
      return app;
    }

    app.destroy = function () {
      if (!app.started) return;
      app.started = false;
      if (unsubscribe) unsubscribe();
      if (actionsCtl) actionsCtl.destroy();
      app.sync.destroy(); app.theme.destroy();
      if (unsubscribeI18n) unsubscribeI18n();
      app.i18n.destroy(); C.activeI18n = prevI18n;
      C.modal.closeAll();
      C.shell.unmount(app);
      if (ownedRoot) app.root.innerHTML = "";
      app.root.classList.remove("cl-app");
      C.activeRoot = prevActiveRoot;
    };

    C.lastApp = app;
    if (!C.testMode && def.autoStart !== false) {
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { app.start(); });
      else app.start();
    }
    return app;
  };

  // Stand-in used when sync is disabled (sync: false), so callers never need to check.
  C.noSync = function () {
    var noop = function () {}, status = { state: "off", message: "Sync is off", lastSyncAt: 0, dirty: false, provider: "", configured: false };
    return { configured: function () { return false; }, provider: function () { return ""; }, auto: function () { return false; }, config: function () { return {}; },
             status: function () { return status; }, onStatus: function () { return noop; }, notifyChange: noop, pull: function () { return Promise.resolve({ ok: false, error: "Sync is off" }); },
             syncNow: function () { return Promise.resolve({ ok: false, error: "Sync is off" }); }, hasPrevious: function () { return false; }, destroy: noop,
             configure: noop, disconnect: noop, validate: function () { return "Sync is off"; }, test: function () { return Promise.resolve({ ok: false, error: "Sync is off" }); }, restorePrevious: function () { return false; } };
  };
})(window);

/* generated by build.sh: palettes bundled in this build */
window.Clementine.paletteNames = ["clementine","peach","butter","sage","mint","sky","lavender","rose"];
/* generated by build.sh: Clementine's own text in English (core/locales/en.json); other languages come with the app */
window.Clementine.frameworkMessages = {"cl.ok":"OK","cl.cancel":"Cancel","cl.close":"Close","cl.done":"Done","cl.edit":"Edit","cl.save":"Save","cl.delete":"Delete","cl.restore":"Restore","cl.merge":"Merge","cl.replace":"Replace","cl.disconnect":"Disconnect","cl.confirm.title":"Please confirm","cl.confirm.danger":"Are you sure?","cl.alert.title":"Notice","cl.shell.theme":"Switch between light and dark","cl.shell.themeTitle":"Light / dark","cl.shell.syncStatus":"Sync: {message}","cl.settings":"Settings","cl.settings.storage":"{message}. Export a backup so you do not lose your data.","cl.language":"Language","cl.language.label":"Application language","cl.language.system":"System default","cl.appearance":"Appearance","cl.mode.label":"Colour mode","cl.mode.auto":"Auto","cl.mode.light":"Light","cl.mode.dark":"Dark","cl.palette.label":"Colour palette","cl.backup":"Backup","cl.backup.info":"Your data lives on this device. A backup file lets you move or restore it.","cl.backup.download":"Download backup","cl.backup.copy":"Copy to clipboard","cl.backup.pick":"Restore from file","cl.backup.fileLabel":"Backup file","cl.backup.downloaded":"Backup downloaded","cl.backup.chooseWhere":"Choose where to save the backup","cl.backup.copied":"Backup copied to the clipboard","cl.backup.copyFailed":"Could not copy. Use Download instead.","cl.backup.cannotRestore":"Cannot restore","cl.backup.restoreTitle":"Restore backup","cl.backup.apply":"How should the backup {name} be applied?","cl.backup.applyHelp":"Merge keeps what is here and adds or updates items from the file. Replace discards the current data.","cl.backup.merged":"Backup merged","cl.backup.restored":"Backup restored","cl.backup.errJson":"This file is not valid JSON.","cl.backup.errNotBackup":"This file does not look like a backup.","cl.backup.errOtherApp":"This file does not look like a backup of this app.","cl.backup.errBelongs":"This backup belongs to \"{from}\", not \"{to}\".","cl.backup.errUpgrade":"The backup could not be upgraded to this app version.","cl.sync":"Sync","cl.sync.lastSync":"last sync {when}","cl.sync.now":"Sync now","cl.sync.replacedNotice":"The last sync replaced the data on this device.","cl.sync.restorePrev":"Restore previous data","cl.sync.where":"Where should data be kept?","cl.sync.auto":"Sync automatically after changes","cl.sync.connect":"Connect and sync","cl.sync.test":"Test connection","cl.sync.on":"Sync is on","cl.sync.savedBut":"Sync saved, but: {error}","cl.sync.synced":"Synced","cl.sync.disconnectConfirm":"Stop syncing this app? Data stays on this device and in the cloud.","cl.sync.disconnected":"Sync disconnected","cl.sync.restoreConfirm":"Replace the data on this device with what it was before the last sync?","cl.sync.restored":"Previous data restored","cl.date.today":"Today","cl.date.tomorrow":"Tomorrow","cl.date.yesterday":"Yesterday","cl.date.inDays":{"one":"In {count} day","other":"In {count} days"},"cl.date.daysAgo":{"one":"{count} day ago","other":"{count} days ago"},"cl.about":"About","cl.about.build":"Build id: a checksum of the Clementine code inside this file. It changes when the framework changes, not when your app does.","cl.about.offline":"Works offline. Data is kept in this app's local storage."};

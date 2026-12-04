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

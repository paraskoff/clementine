/* i18n: translations, language choice, persistence, fallback and the Settings selector. */
var C = Clementine;

var PAYLOAD = {
  default: "en",
  available: ["en", "bg", "de"],
  meta: { en: { label: "English", direction: "ltr" }, bg: { label: "Български", direction: "ltr" }, de: { label: "Deutsch", direction: "ltr" } },
  app: {
    en: { "task.add": "Add task", "task.only": "English only", "task.left": "{n} left of {total}", "cl.about": "About this app" },
    bg: { "task.add": "Добави задача", "task.left": "{n} от {total}" },
    de: { "task.add": "Aufgabe hinzufügen", "task.left": "{n} von {total}" }
  },
  framework: { bg: { "cl.settings": "Настройки", "cl.about": "Относно", "cl.done": "Готово",
    "cl.date.today": "Днес", "cl.date.inDays": { one: "След {count} ден", other: "След {count} дни" } } }
};

function withPayload(p) {
  window.__CLEMENTINE_LOCALES__ = p;
  Sour.cleanup(function () { delete window.__CLEMENTINE_LOCALES__; });
}

function browserLanguages(list) {
  Object.defineProperty(navigator, "languages", { value: list, configurable: true });
  Sour.cleanup(function () { delete navigator.languages; });
}

function make() {
  fakeStorage();
  var i = C.createI18n("t-i18n", PAYLOAD);
  Sour.cleanup(i.destroy);
  return i;
}

describe("i18n: without translations", function () {
  it("an app with no i18n block still gets Clementine's own English text", function () {
    fakeStorage();
    var i = C.createI18n("plain");
    expect(i.locale()).toBe("en");
    expect(i.available()).toHaveLength(1);
    expect(i.t("cl.settings")).toBe("Settings");
    expect(C.t("cl.done")).toBe("Done");
  });
  it("leaves the page language alone", function () {
    fakeStorage();
    var before = document.documentElement.getAttribute("lang");
    var i = C.createI18n("plain");
    i.destroy();
    expect(document.documentElement.getAttribute("lang")).toBe(before);
  });
});

describe("i18n: choosing the language", function () {
  it("uses the default language when the browser asks for nothing we have", function () {
    browserLanguages(["fr-FR"]);
    expect(make().locale()).toBe("en");
  });
  it("follows the browser (\"system\") when it asks for a bundled language", function () {
    browserLanguages(["bg-BG", "en"]);
    var i = make();
    expect(i.locale()).toBe("bg");
    expect(i.choice()).toBe("system");
  });
  it("matches regional variants on the language part", function () {
    browserLanguages(["de-AT"]);
    expect(make().locale()).toBe("de");
  });
  it("an explicit choice beats the browser and is reported as the choice", function () {
    browserLanguages(["bg"]);
    var i = make();
    expect(i.setLocale("de")).toBe(true);
    expect(i.locale()).toBe("de");
    expect(i.choice()).toBe("de");
    i.setLocale("system");
    expect(i.locale()).toBe("bg");
  });
  it("refuses an unknown language and keeps (and saves) nothing", function () {
    browserLanguages(["en"]);
    var i = make();
    i.setLocale("bg");
    expect(i.setLocale("xx")).toBe(false);
    expect(i.setLocale("")).toBe(false);
    expect(i.locale()).toBe("bg");
    expect(JSON.parse(localStorage.getItem("t-i18n:clementine:lang"))).toBe("bg");
  });
  it("sets lang and dir on the page, and puts them back", function () {
    var before = document.documentElement.getAttribute("lang");
    var i = make();
    i.setLocale("bg");
    expect(document.documentElement.lang).toBe("bg");
    expect(document.documentElement.dir).toBe("ltr");
    i.destroy();
    expect(document.documentElement.getAttribute("lang")).toBe(before);
  });
});

describe("i18n: persistence", function () {
  it("remembers the choice for the next start", function () {
    browserLanguages(["en"]);
    var a = make();
    a.setLocale("de");
    a.destroy();
    var b = C.createI18n("t-i18n", PAYLOAD);
    Sour.cleanup(b.destroy);
    expect(b.locale()).toBe("de");
  });
  it("remembers \"system\" as such, so a changed browser language is followed", function () {
    browserLanguages(["en"]);
    var a = make();
    a.setLocale("system");
    a.destroy();
    browserLanguages(["bg"]);
    var b = C.createI18n("t-i18n", PAYLOAD);
    Sour.cleanup(b.destroy);
    expect(b.locale()).toBe("bg");
  });
  it("ignores a saved language that is no longer in the build", function () {
    browserLanguages(["en"]);
    fakeStorage();
    localStorage.setItem("t-i18n:clementine:lang", JSON.stringify("fr"));
    var i = C.createI18n("t-i18n", PAYLOAD);
    Sour.cleanup(i.destroy);
    expect(i.locale()).toBe("en");
    expect(i.choice()).toBe("system");
  });
  it("keeps a separate choice for every app", function () {
    browserLanguages(["en"]);
    var a = make();
    a.setLocale("bg");
    var other = C.createI18n("other-app", PAYLOAD);
    Sour.cleanup(other.destroy);
    expect(other.locale()).toBe("en");
  });
});

describe("i18n: finding the text", function () {
  it("translates, and falls back to the default language for a missing key", function () {
    browserLanguages(["en"]);
    var i = make();
    i.setLocale("bg");
    expect(i.t("task.add")).toBe("Добави задача");
    expect(i.t("task.only")).toBe("English only");
  });
  it("returns the key itself for an unknown key, and warns only once", function () {
    var seen = [], warn = console.warn;
    console.warn = function () { seen.push([].slice.call(arguments).join(" ")); };
    Sour.cleanup(function () { console.warn = warn; });
    var i = make();
    expect(i.t("no.such.key")).toBe("no.such.key");
    i.t("no.such.key");
    expect(seen.filter(function (m) { return m.indexOf("no.such.key") >= 0; })).toHaveLength(1);
  });
  it("fills {name} placeholders and leaves unknown ones visible", function () {
    browserLanguages(["en"]);
    var i = make();
    expect(i.t("task.left", { n: 2, total: 5 })).toBe("2 left of 5");
    expect(i.t("task.left", { n: 0 })).toBe("0 left of {total}");
    i.setLocale("de");
    expect(i.t("task.left", { n: 2, total: 5 })).toBe("2 von 5");
  });
  it("Clementine's own text comes in the chosen language, with English for what is not translated", function () {
    browserLanguages(["en"]);
    var i = make();
    i.setLocale("bg");
    expect(i.t("cl.settings")).toBe("Настройки");
    i.setLocale("de");                         // the framework has no German in this payload
    expect(i.t("cl.settings")).toBe("Settings");
  });
  it("an app can override Clementine's text in its default language, a translation still wins elsewhere", function () {
    browserLanguages(["en"]);
    var i = make();
    expect(i.t("cl.about")).toBe("About this app");   // the app's English override
    i.setLocale("bg");
    expect(i.t("cl.about")).toBe("Относно");           // Clementine's Bulgarian, not the English override
  });
});

describe("i18n: telling the app", function () {
  it("calls subscribers on every change and stops after unsubscribe", function () {
    browserLanguages(["en"]);
    var i = make(), seen = [];
    var off = i.subscribe(function (l) { seen.push(l); });
    i.setLocale("bg");
    i.setLocale("de");
    off();
    i.setLocale("bg");
    expect(seen).toEqual(["bg", "de"]);
  });
  it("does not notify for a refused language", function () {
    var i = make(), n = 0;
    i.subscribe(function () { n++; });
    i.setLocale("xx");
    expect(n).toBe(0);
  });
});

describe("i18n: in a running app", function () {
  function run(extra) {
    fakeStorage();
    browserLanguages(["en"]);
    return startApp(Object.assign({
      id: "t-app",
      state: { n: 0 },
      render: function (c) { return c.html`<p id="out">${c.t("task.add")} (${c.locale})</p>`; }
    }, extra || {}));
  }

  it("hands t, i18n and locale to render, actions and the settings block", async function () {
    withPayload(PAYLOAD);
    var seen = {};
    var app = run({
      actions: { "x.do": function (c) { seen.action = c.t("task.add") + "/" + c.locale + "/" + (typeof c.i18n.setLocale); } },
      settings: function (c) { return c.html`<p id="mine">${c.t("task.add")}</p>`; }
    });
    expect(app.$("#out").textContent).toBe("Add task (en)");
    app.i18n.setLocale("bg");
    await tick();
    expect(app.$("#out").textContent).toBe("Добави задача (bg)");
    app.root.insertAdjacentHTML("beforeend", '<button id="go" data-action="x.do"></button>');
    click(app.$("#go"));
    expect(seen.action).toBe("Добави задача/bg/function");
  });

  it("redraws on a language change without changing, saving or syncing the data", async function () {
    withPayload(PAYLOAD);
    var app = run();
    await tick();
    var dataKey = app.persistence.key, before = localStorage.getItem(dataKey), stamp = app.updatedAt;
    app.i18n.setLocale("de");
    await tick();
    expect(app.$("#out").textContent).toBe("Aufgabe hinzufügen (de)");
    expect(localStorage.getItem(dataKey)).toBe(before);
    expect(app.updatedAt).toBe(stamp);
  });

  it("shows the language selector in Settings when there are 2+ languages, and it switches live", async function () {
    withPayload(PAYLOAD);
    var app = run();
    C.settings.open(app);
    var sel = document.querySelector("#lang-select");
    expect(sel.options).toHaveLength(4);                    // System default + 3
    expect(sel.value).toBe("system");
    expect(sel.options[2].textContent).toBe("Български");
    sel.value = "bg";
    sel.dispatchEvent(new Event("change", { bubbles: true }));
    await tick();
    expect(document.querySelector(".cl-modal-head h2").textContent).toBe("Настройки");
    expect(document.querySelector(".cl-modal-foot button").textContent).toBe("Готово");
    expect(document.querySelector("#lang-select").value).toBe("bg");
    expect(app.$("#out").textContent).toBe("Добави задача (bg)");
  });

  it("has no selector when only one language is bundled", function () {
    withPayload({ default: "en", available: ["en"], meta: { en: { label: "English" } }, app: { en: { "task.add": "Add task" } }, framework: {} });
    var app = run();
    C.settings.open(app);
    expect(document.querySelector("#lang-select")).toBeNull();
  });

  it("has no selector and plain English chrome in an app without translations", function () {
    var app = run({ render: function (c) { return c.html`<p id="out">${c.t("cl.done")}</p>`; } });
    C.settings.open(app);
    expect(document.querySelector("#lang-select")).toBeNull();
    expect(document.querySelector(".cl-modal-head h2").textContent).toBe("Settings");
    expect(app.$("#out").textContent).toBe("Done");
  });

  it("a function as the shell title follows the language", async function () {
    withPayload(PAYLOAD);
    var app = run({ shell: { title: function (c) { return c.t("task.add"); } } });
    expect(app.$(".cl-title").textContent).toBe("Add task");
    app.i18n.setLocale("bg");
    await tick();
    expect(app.$(".cl-title").textContent).toBe("Добави задача");
  });
});

describe("i18n: plural forms", function () {
  var P = {
    default: "en", available: ["en", "bg", "ru"],
    meta: { en: { label: "English" }, bg: { label: "Български" }, ru: { label: "Русский" } },
    app: {
      en: { votes: { "=0": "No votes", one: "{count} vote", other: "{count} votes" } },
      bg: { votes: { one: "{count} глас", other: "{count} гласа" } },
      ru: { votes: { one: "{count} голос", few: "{count} голоса", many: "{count} голосов", other: "{count} голоса" } }
    },
    framework: {}
  };
  function pl(locale) {
    fakeStorage();
    var i = C.createI18n("t-plural", P);
    Sour.cleanup(i.destroy);
    i.setLocale(locale);
    return i;
  }

  it("picks one / other for English", function () {
    var i = pl("en");
    expect(i.t("votes", { count: 1 })).toBe("1 vote");
    expect(i.t("votes", { count: 2 })).toBe("2 votes");
    expect(i.t("votes", { count: 1.5 })).toBe("1.5 votes");
  });
  it("an exact \"=0\" entry beats the plural category", function () {
    expect(pl("en").t("votes", { count: 0 })).toBe("No votes");
  });
  it("uses the rules of the language in use (Russian has few and many)", function () {
    var i = pl("ru");
    expect([1, 2, 5, 21, 22, 25].map(function (n) { return i.t("votes", { count: n }); })).toEqual(
      ["1 голос", "2 голоса", "5 голосов", "21 голос", "22 голоса", "25 голосов"]);
  });
  it("falls back to \"other\" when the form is missing or no count is given", function () {
    var i = pl("bg");
    expect(i.t("votes", { count: 0 })).toBe("0 гласа");
    expect(i.t("votes")).toBe("{count} гласа");
  });
  it("plural framework text works without any translations (dates)", function () {
    expect(C.dates.relative("2026-12-05", "2026-12-03")).toBe("In 2 days");
    expect(C.dates.relative("2026-11-30", "2026-12-03")).toBe("3 days ago");
    expect(C.dates.relative("2026-12-04", "2026-12-03")).toBe("Tomorrow");
  });
});

describe("i18n: numbers, currency and dates", function () {
  function fmt(locale) {
    fakeStorage();
    var i = C.createI18n("t-fmt", PAYLOAD);
    Sour.cleanup(i.destroy);
    i.setLocale(locale);
    return i;
  }

  it("formats numbers for the language in use", function () {
    expect(fmt("en").formatNumber(1234567.5)).toBe("1,234,567.5");
    expect(fmt("de").formatNumber(1234567.5)).toBe("1.234.567,5");
    var bg = fmt("bg").formatNumber(1234567.5);
    expect(bg.replace(/\s/g, " ")).toBe("1 234 567,5");
  });
  it("formats currency and passes options through", function () {
    expect(fmt("en").formatCurrency(1250, "EUR")).toBe("€1,250.00");
    expect(fmt("de").formatCurrency(1250, "EUR").replace(/\s/g, " ")).toBe("1.250,00 €");
    expect(fmt("en").formatNumber(0.256, { style: "percent" })).toBe("26%");
  });
  it("does not throw for something that is not a currency", function () {
    expect(fmt("en").formatCurrency(5, "not-a-code")).toBe("5 not-a-code");
  });
  it("formats an ISO date as that calendar day, in the language in use", function () {
    expect(fmt("en").formatDate("2026-12-03")).toBe("Dec 3, 2026");
    expect(fmt("de").formatDate("2026-12-03")).toContain("3");
    expect(fmt("de").formatDate("2026-12-03")).toContain("Dez");
    expect(fmt("en").formatDate("2026-12-03", { month: "long", day: "numeric" })).toBe("December 3");
  });
  it("takes a Date or a timestamp, and gives back what it cannot read", function () {
    var i = fmt("en");
    expect(i.formatDate(new Date(2026, 0, 31))).toBe("Jan 31, 2026");
    expect(i.formatDate(new Date(2026, 0, 31).getTime())).toBe("Jan 31, 2026");
    expect(i.formatDate("not a date")).toBe("not a date");
    expect(i.formatDate(undefined)).toBe("");
  });
  it("an app without translations formats with the browser's own language", function () {
    fakeStorage();
    var i = C.createI18n("plain");
    expect(i.intlLocale()).toBe(undefined);
    expect(i.formatNumber(1234.5)).toBe(new Intl.NumberFormat(undefined).format(1234.5));
  });
  it("Clementine.dates follows the language of the running app", async function () {
    withPayload(PAYLOAD);
    fakeStorage();
    browserLanguages(["en"]);
    var app = startApp({ id: "t-app", state: {}, render: function (c) { return c.html`<p id="d">${C.dates.human("2026-12-03")}</p>`; } });
    expect(app.$("#d").textContent).toBe("Dec 3, 2026");
    app.i18n.setLocale("de");
    await tick();
    expect(app.$("#d").textContent).toContain("Dez");
    expect(C.dates.relative("2026-12-05", "2026-12-03")).toBe("In 2 days");   // no German framework text in PAYLOAD: English
    app.i18n.setLocale("bg");
    expect(C.dates.relative("2026-12-05", "2026-12-03")).toBe("След 2 дни");
    expect(C.dates.relative("2026-12-03", "2026-12-03")).toBe("Днес");
  });
});

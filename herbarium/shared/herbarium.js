/* Clementine Herbarium: code shared by every guide (and the home page).
   Included by every guide through its manifest.json ("scripts"). Edit it here, in herbarium/shared/. */

// The guides, in reading order. The single source for ids, titles, file names, the order of "Previous / Next" and
// the welcome box at the top of each guide (and the guide cards on the home page).
const HERBARIUM_GUIDES = [
  { n: 0, id: "herbarium-0-home", key: "home", emoji: "🍊", title: "Home", file: "index.html" },
  { n: 1, id: "herbarium-1-basics", key: "basics", emoji: "🌱", title: "Basics", file: "herbarium-1-basics.html", length: "medium",
    sub: "Notebook, artist and buttons",
    pitch: "Build a real app, one small piece at a time. You will meet the one big idea behind Clementine: a notebook, an artist and a few buttons.",
    need: "Nothing. Start here!",
    learn: ["The four building blocks: state, render, html and actions", "How a tap becomes a change on the screen", "Where a button's name tags go: data-* and ctx.data", "How to build and test a real app: Snack Votes"],
    build: "Snack Votes, where friends add snacks and vote for their favourite" },
  { n: 2, id: "herbarium-2-looks", key: "looks", emoji: "🎨", title: "Looks", file: "herbarium-2-looks.html", length: "medium",
    sub: "Ready-made looks and colours",
    pitch: "Make your app look good with ready-made stickers, and see how paint pots, palettes and dark mode work.",
    need: "Basics",
    learn: ["Classes are stickers (the cl- name tag)", "Paint pots: colour variables, eight palettes, light and dark", "A live tour of the ready-made looks", "Layout helpers, long words and labels for screen readers", "The golden rules of colour and tap size"],
    build: "A prettier Snack Votes with a vote bar" },
  { n: 3, id: "herbarium-3-bigger-apps", key: "bigger", emoji: "🧩", title: "Bigger apps", file: "herbarium-3-bigger-apps.html", length: "medium",
    sub: "Frames, forms and pop-ups",
    pitch: "Real apps are bigger than Snack Votes. Put several frames on one page, forms in pop-ups, and notes that stay on one device.",
    need: "Basics and Looks",
    learn: ["Many frames, with one artist for each", "Forms in pop-ups, and why they live outside the frames", "Toasts, questions and \"are you sure?\" boxes", "Notebook pages that stay on this device", "A tour of Chores, a small app with three frames and a pop-up form", "Keeping a big app readable, and splitting it into files", "Speaking more than one language"],
    build: "Tiny Chores, and Chores: the same idea split into files" },
  { n: 4, id: "herbarium-4-tests", key: "tests", emoji: "🤖", title: "Tests", file: "herbarium-4-tests.html", length: "long",
    sub: "Robots that check your app",
    pitch: "Teach a robot to use your app and warn you when something breaks. You can run real tests right on the page.",
    need: "Basics",
    learn: ["The Basics test, line by line: describe, it and expect", "Using your app like a person: mount, click, type and tick", "Fake things: storage, time and the internet", "Writing the test first (red, then green)", "Running tests like a pro"],
    build: "Real tests, in a live playground" },
  { n: 5, id: "herbarium-5-components", key: "components", emoji: "🧱", title: "Components", file: "herbarium-5-components.html", length: "medium",
    sub: "Build your own components",
    pitch: "A component is a small function that turns data into a piece of page. Build three of your own.",
    need: "Basics and Looks",
    learn: ["A range meter, step by step", "A smart arrow and a star rating", "Sliders that react while you drag (data-on)", "The component checklist", "Putting components together in a small app", "Props, and what a sprout is", "Sprouts Nursery versus an app, and how to move a sprout into your app"],
    build: "A range meter, a smart arrow and a star rating, then a collapsible-panel sprout you can move into an app" },
  { n: 6, id: "herbarium-6-sync", key: "sync", emoji: "☁️", title: "Sync", file: "herbarium-6-sync.html", length: "long",
    sub: "Share data between devices",
    pitch: "Use your app on your phone and your laptop with a shared locker in the cloud, and learn who wins when two devices disagree.",
    need: "Basics and Bigger apps",
    learn: ["Cloud sync with a GitHub Gist, a GitHub file or Google Sheets", "The timestamp rule, and a sync simulator", "What happens when the network fails", "Keeping secrets safe"],
    build: "A sync simulator" },
  { n: 7, id: "herbarium-7-tips", key: "tips", emoji: "💡", title: "Tips", file: "herbarium-7-tips.html", length: "medium",
    sub: "Clever tricks",
    pitch: "A cookbook of small tricks to come back to. Where it helps, a tip shows what not to do next to what to do instead.",
    need: "Basics",
    learn: ["Twenty-one tips you can filter by topic: notebook, screen, and build and ship", "Do this, not that"],
    build: "Nothing: this one is a cookbook" }
];
const HERBARIUM_LAST = HERBARIUM_GUIDES.length - 1;

/* Run a REAL Clementine app inside a guide (the playgrounds and demos), without it getting in the way:
   - autoStart:false, shell:false, sync:false: it does not start itself, has no Settings button and never syncs
   - its data lives in a memory object, so it never touches the browser's saved data
   - it starts with the guide's current palette, and its own theme object is destroyed at once, so it can never
     change the palette of the page behind your back
   - it lives in `selector`, outside every frame of the guide, so the guide never repaints it
   - taps inside it are not passed on to the guide (the guide has no such action and would shout "Unknown action")
   - it is destroyed together with the guide
   `options` is what you would give Clementine.createApp. `setup(app, root)` may return a function that tidies up. */
const herbariumEmbedded = [];

function herbariumMemoryAdapter() {
  const data = {};
  return {
    read: (key) => (Object.prototype.hasOwnProperty.call(data, key) ? JSON.parse(data[key]) : undefined),
    write: (key, value) => { data[key] = JSON.stringify(value); },
    remove: (key) => { delete data[key]; }
  };
}

function herbariumEmbed(guide, selector, options, setup) {
  const root = guide.$(selector);
  if (!root) return null;
  const theme = guide.theme.get();
  const lastApp = Clementine.lastApp, activeRoot = Clementine.activeRoot, activeI18n = Clementine.activeI18n;
  const app = Clementine.createApp(Object.assign({}, options, {
    shell: false, sync: false, autoStart: false,
    theme: { palette: theme.palette, mode: theme.mode },
    persist: Object.assign({}, options.persist, { adapter: herbariumMemoryAdapter() })
  }));
  herbariumEmbedded.push(app);
  Clementine.lastApp = lastApp;            // createApp makes the newest app "lastApp": keep that the guide (tests rely on it)
  app.start(root);
  app.theme.destroy();
  Clementine.activeRoot = activeRoot;
  Clementine.activeI18n = activeI18n;

  const stop = (e) => { if (e.target.closest && e.target.closest("[data-action]")) e.stopPropagation(); };
  const events = ["click", "change", "input", "submit", "keydown"];
  events.forEach((t) => root.addEventListener(t, stop));
  const tidy = setup ? setup(app, root) : null;

  const destroy = guide.destroy;
  guide.destroy = function () {
    events.forEach((t) => root.removeEventListener(t, stop));
    if (tidy) tidy();
    herbariumEmbedded.splice(0).forEach((a) => { try { a.destroy(); } catch (e) { /* already closed */ } });
    destroy();
  };
  return app;
}

/* The picture of a guide (a symbol of top.html). Home is key "home"; the others use their own key. */
function guideIcon(key) {
  return Clementine.html.raw('<svg class="gi" aria-hidden="true" focusable="false"><use href="#gi-' + key + '"/></svg>');
}

/* The chapters of a guide are its h2.kid-h2 headings in body.html. Give each one an id (made from its words, once)
   and list them for the "Jump to" box. Nothing to maintain per guide: a new chapter shows up by itself. */
function guideChapters(app) {
  const used = {};
  return Array.from(app.root.querySelectorAll("h2.kid-h2")).map((h) => {
    if (!h.id) {
      const slug = h.textContent.replace(/^\s*\d+\.\s*/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "chapter";
      let id = "ch-" + slug, n = 2;
      while (document.getElementById(id) || used[id]) id = "ch-" + slug + "-" + n++;
      h.id = id;
    }
    used[h.id] = true;
    return { id: h.id, title: h.textContent.trim() };
  });
}

/* Scroll to a chapter. The sticky bar would cover its top, so tell the CSS how tall the bar is right now. */
function jumpToChapter(id) {
  const target = document.getElementById(id), bar = document.querySelector(".kid-bar");
  if (!target) return;
  document.documentElement.style.setProperty("--kid-bar-h", (bar ? bar.offsetHeight : 0) + 12 + "px");
  const calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
  if (window.history && history.replaceState) history.replaceState(null, "", "#" + id);
}

/* Create a guide app. `opts` is what you would give Clementine.createApp, plus `guide: <number>`.
   The id, name and shell come from HERBARIUM_GUIDES. The theme bar, the guide strip, the Previous/Next footer and
   the colour actions are added for you. Your own render regions and actions are merged in. */
function herbariumApp(opts) {
  const here = HERBARIUM_GUIDES[opts.guide];
  const options = Object.assign({}, opts);
  delete options.guide;
  // the shared welcome box (what you will learn, need and build) comes from HERBARIUM_GUIDES; welcome: false turns it off
  const showWelcome = options.welcome !== false;
  delete options.welcome;

  const shared = {
    render: {
      // The controls row: jump to a chapter, pick a palette, flip light/dark. The theme is not part of "state",
      // so onStart repaints this region when the theme changes.
      themebar({ html, app }) {
        const t = app.theme.get(), dark = t.resolved === "dark", chapters = guideChapters(app);
        return html`<div class="kid-controls">
          ${chapters.length >= 3 ? html`<div class="cl-field kid-jump">
            <label class="cl-sr-only" for="kid-jump">Jump to a chapter</label>
            <select id="kid-jump" data-action="kid.jump">
              <option value="">📑 Jump to…</option>
              ${chapters.map((c) => html`<option value="${c.id}">${c.title}</option>`)}
            </select>
          </div>` : ""}
          <div class="cl-field kid-palette">
            <label class="cl-sr-only" for="kid-palette">Palette</label>
            <select id="kid-palette" data-action="kid.palette">
              ${Clementine.paletteNames.map((p) => html`<option value="${p}" ${t.palette === p ? "selected" : ""}>🎨 ${p}</option>`)}
            </select>
          </div>
          <button type="button" class="cl-btn kid-mode" data-action="kid.mode" aria-pressed="${String(dark)}" aria-label="Dark mode">${dark ? "🌙" : "☀️"}<span class="kid-mode-t"> ${dark ? "Dark" : "Light"}</span></button>
        </div>`;
      },
      // The welcome box at the top of a guide: what you will learn, what you need, what you will build.
      gwelcome({ html }) {
        if (!here.pitch || !showWelcome) return "";
        return html`<section class="cl-card"><div class="cl-card-body kid-prose">
          <h2 class="kid-h1">${guideIcon(here.key)} Guide ${here.n}: ${here.title}</h2>
          <p class="kid-pitch">${here.pitch}</p>
          <div class="cl-grid herbarium-welcome">
            <div class="kid-box-note"><b>You will learn</b><ul>${here.learn.map((l) => html`<li>${l}</li>`)}</ul></div>
            <div class="kid-box-note"><b>You need</b><p>${here.need}</p></div>
            <div class="kid-box-note"><b>You will build</b><p>${here.build}</p></div>
          </div>
        </div></section>`;
      },
      // The strip at the top: home, then one numbered stop for each guide.
      gnav({ html }) {
        return html`<nav class="herbarium-nav" aria-label="Clementine Herbarium guides">
          <a class="herbarium-brand" href="${HERBARIUM_GUIDES[0].file}" aria-current="${String(here.n === 0)}">Clementine Herbarium</a>
          <ol>${HERBARIUM_GUIDES.slice(1).map((g) => html`<li><a href="${g.file}" title="${g.title}" aria-label="Guide ${g.n}: ${g.title}" aria-current="${g.n === here.n ? "page" : "false"}">${guideIcon(g.key)} ${g.n}</a></li>`)}</ol>
        </nav>`;
      },
      // Previous / Next at the bottom of every guide.
      gfoot({ html }) {
        if (here.n === 0) return "";
        const prev = HERBARIUM_GUIDES[here.n - 1], next = HERBARIUM_GUIDES[here.n + 1];
        return html`<nav class="herbarium-foot cl-row cl-between" aria-label="Previous and next guide">
          <a class="cl-btn" href="${prev.file}">← ${prev.n === 0 ? "Home" : prev.title}</a>
          ${next ? html`<a class="cl-btn cl-btn-primary" href="${next.file}">${guideIcon(next.key)} ${next.title} →</a>`
                 : html`<a class="cl-btn cl-btn-primary" href="${HERBARIUM_GUIDES[0].file}">${guideIcon("home")} Back to the map →</a>`}
        </nav>`;
      }
    },
    actions: {
      "kid.mode": ({ app }) => app.theme.toggle(),                  // light <-> dark (the first tap leaves "auto")
      "kid.palette": ({ app, value }) => app.theme.set({ palette: value }),
      "kid.jump": ({ el, value }) => { if (value) jumpToChapter(value); el.value = ""; }
    }
  };

  options.id = here.id;
  options.name = "Clementine Herbarium: " + here.title;
  options.shell = { logo: "🍊", version: here.n ? "guide " + here.n : "home" };
  options.sync = false;
  options.render = Object.assign({}, shared.render, opts.render);
  options.actions = Object.assign({}, shared.actions, opts.actions);
  options.onStart = function (app) {
    app.theme.subscribe(() => app.render());
    if (opts.onStart) opts.onStart(app);
  };
  return Clementine.createApp(options);
}

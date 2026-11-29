/* Clementine for Kids: the home page. A map of the learning path, a "where should I go?" chooser, a
   progress tracker that remembers what you finished (saved on this device, like any Clementine data),
   and a searchable glossary. It is itself a Clementine app. */

const GUIDES = [
  { id: "basics", level: 1, emoji: "🌱", title: "Clementine for Kids", sub: "The Basics", href: "clementine-for-kids.html", length: "medium",
    need: "Nothing. Start here!",
    pitch: "What Clementine is, and the one big idea: a notebook (state), an artist (render) and buttons (actions).",
    learn: ["The four building blocks: state, render, html and actions",
            "How a tap turns into a change on the screen",
            "Build a real app step by step: Snack Votes",
            "Bigger apps: many frames and pop-up forms"],
    build: "Snack Votes, an app where friends vote for snacks" },
  { id: "styles", level: 2, emoji: "🎨", title: "Clementine Styles for Kids", sub: "Looks and components", href: "clementine-styles-for-kids.html", length: "medium",
    need: "The Basics",
    pitch: "Make your app beautiful with ready-made looks, and understand how the colours and dark mode work.",
    learn: ["Classes are stickers (the cl- name tag)",
            "Paint pots: colour variables, 8 palettes, light and dark",
            "A live tour of every component",
            "Layout helpers, and golden rules of colour"],
    build: "A prettier Snack Votes with a vote bar" },
  { id: "testing", level: 3, emoji: "🤖", title: "Clementine Testing for Kids", sub: "Robots that check your app", href: "clementine-testing-for-kids.html", length: "medium",
    need: "The Basics",
    pitch: "Teach a robot to use your app and warn you when something breaks. Run real Sour tests right on the page.",
    learn: ["describe, it and expect",
            "Testing a Clementine app: mount, click, type, tick",
            "Fake things: storage, time and the internet",
            "Write the test first (red, then green)"],
    build: "Real tests in a live playground" },
  { id: "pro", level: 4, emoji: "🧙", title: "Clementine Pro Tips for Kids", sub: "Components, sync and tricks", href: "clementine-pro-tips-for-kids.html", length: "long",
    need: "The Basics and Styles",
    pitch: "Build your own widgets, share data between your phone and laptop, and learn the tricks the pros use.",
    learn: ["Custom components: the price range meter from the Orders app",
            "Cloud sync with a GitHub Gist, a GitHub file or Google Sheets",
            "A sync simulator: who wins when two devices disagree?",
            "23 clever tips and tricks"],
    build: "A range meter, a smart arrow and a star rating" }
];

const GOALS = [
  { id: "start", label: "I'm new. Where do I start?", rec: ["basics"], text: "Start with The Basics. You will build a real app in the first guide." },
  { id: "pretty", label: "Make my app pretty", rec: ["styles"], text: "The Styles guide shows every ready-made look, and how to change the colours of the whole app in one go." },
  { id: "safe", label: "Make sure it never breaks", rec: ["testing"], text: "The Testing guide teaches a robot to use your app. It has a playground where you can run real tests." },
  { id: "widget", label: "Build my own widget", rec: ["styles", "pro"], text: "Learn the paint pots in Styles first, then the Pro Tips guide builds a meter, an arrow and a star rating from scratch." },
  { id: "share", label: "Use it on my phone and laptop", rec: ["pro"], text: "Pro Tips, Part 2: cloud sync with a GitHub Gist, a GitHub file or Google Sheets, plus a simulator for when devices disagree." },
  { id: "broken", label: "Something is broken!", rec: ["testing"], text: "Read the \"I'm stuck\" table below, then Testing: a failing test is the robot finding the bug for you." }
];

const TITLES = [
  [0, "Seed", "🌰", "Every big tree starts as a seed. Pick a guide below!"],
  [1, "Seedling", "🌱", "You have started growing."],
  [2, "Sapling", "🌿", "Halfway there!"],
  [3, "Tree", "🌳", "One more guide to go."],
  [4, "Clementine Master", "🍊", "You finished everything. Now go and build something amazing!"]
];

const GLOSSARY = [
  ["state", "The notebook: the facts your app remembers.", "basics"],
  ["render", "The artist: a function that turns the notebook into a picture on the screen.", "basics"],
  ["html``", "The label maker: writes the page and safely drops in your facts.", "basics"],
  ["action", "A button's job: a small function that writes in the notebook.", "basics"],
  ["data-action", "Wires a button to an action by name.", "basics"],
  ["data-id", "Tells the action which item you meant.", "basics"],
  ["region", "A named frame on the page (data-region) that one artist paints.", "basics"],
  ["modal", "A pop-up window. A safe home for forms, because artists never repaint it.", "basics"],
  ["createApp", "The one function that starts everything.", "basics"],
  ["build", "Packs your files and Clementine into one HTML file (./build.sh).", "basics"],
  ["escape", "Swapping dangerous characters like < so text can never act as page instructions.", "basics"],
  ["innerHTML", "How the browser is told to draw new markup in a place on the page.", "basics"],
  ["class", "A sticker you put on HTML to pick an outfit, like cl-btn.", "styles"],
  ["cl-", "The name tag that every Clementine class starts with.", "styles"],
  ["paint pot", "A colour variable like --primary. Palettes fill the pots with colours.", "styles"],
  ["token", "Another word for a paint pot (a design token). Not the same as a GitHub token!", "styles"],
  ["palette", "A set of colours. Clementine has 8: clementine, peach, butter, sage, mint, sky, lavender, rose.", "styles"],
  ["dark mode", "A calm dark version of every palette. Switches automatically if your phone is dark.", "styles"],
  ["chip", "A little pill you switch on and off (cl-chip).", "styles"],
  ["card", "A paper-like box with a soft shadow (cl-card).", "styles"],
  ["toast", "A little message that appears and disappears by itself.", "styles"],
  ["tap target", "The size you can press with a finger. At least 44px (--tap).", "styles"],
  ["cl-sr-only", "Invisible to eyes, but read aloud by screen readers.", "styles"],
  ["test", "A robot that uses your app and checks the result.", "testing"],
  ["Sour", "Clementine's test tool: one web page, nothing to install.", "testing"],
  ["describe / it / expect", "Group tests, name one test, and check a result.", "testing"],
  ["tick", "await tick() waits for the screen to repaint before you check it.", "testing"],
  ["mount", "A hidden, phone-sized box where a test runs your app.", "testing"],
  ["fakeStorage", "A pretend, empty saved-data box for tests, so real data is never touched.", "testing"],
  ["fakeFetch", "A pretend internet that answers exactly what you tell it to.", "testing"],
  ["fakeTimers", "A clock you wind by hand, so tests never wait.", "testing"],
  ["spy", "A function that remembers how it was called.", "testing"],
  ["headless", "Running a browser with no window. Sour uses it to run tests on your laptop.", "testing"],
  ["red / green", "A failing test is red, a passing one is green. Test-first goes red, then green.", "testing"],
  ["component", "A function that turns data into HTML, plus a little CSS.", "pro"],
  ["ephemeral", "Notebook pages that stay on this device: never synced, never in backups.", "pro"],
  ["migrate", "A function that upgrades old saved data to the new shape.", "pro"],
  ["seed", "The first-run sample data of an app.", "pro"],
  ["sync", "Keeping one copy of your data in the cloud so devices share it.", "pro"],
  ["updatedAt", "The time stamp of the last edit. The newer copy wins when syncing.", "pro"],
  ["merge", "Joining two copies by item id instead of replacing one. mergeById.", "pro"],
  ["gist", "A tiny GitHub file you can use as a cloud locker (the easiest sync).", "pro"],
  ["GitHub token", "A password-like key that lets the app use your GitHub. Keep it small and secret.", "pro"],
  ["Apps Script", "A small Google program that lets Google Sheets be a sync locker.", "pro"],
  ["clamp", "Squeezing a number into a range, like keeping a percent between 0 and 100.", "pro"],
  ["aria-label", "A hidden name for a picture or icon-only button, for screen readers.", "pro"]
];
const GUIDE_BY_ID = Object.fromEntries(GUIDES.map((g) => [g.id, g]));

Clementine.createApp({
  id: "kids-home",
  name: "Clementine for Kids",
  shell: { logo: "🍊", version: "home" },
  sync: false,

  // "done" is real data (saved on this device). The goal and the search text are screen-only.
  state: { done: {}, goal: "start", q: "" },
  persist: { ephemeral: ["goal", "q"] },

  render: {
    themebar({ html, app }) {
      const t = app.theme.get();
      return html`<div class="cl-row cl-between">
        <div class="cl-seg" role="group" aria-label="Colour mode">
          ${["auto", "light", "dark"].map((m) => html`<button type="button" data-action="kid.mode" data-mode="${m}" aria-pressed="${String(t.mode === m)}">${m}</button>`)}
        </div>
        <div class="cl-chips" role="group" aria-label="Palette">
          ${Clementine.paletteNames.map((p) => html`<button type="button" class="cl-chip" data-action="kid.palette" data-name="${p}" aria-pressed="${String(t.palette === p)}">${p}</button>`)}
        </div>
      </div>`;
    },

    progress({ state, html }) {
      const n = GUIDES.filter((g) => state.done[g.id]).length;
      const [, name, emoji, msg] = TITLES[n];
      return html`<div class="cl-row" style="gap:14px; align-items:center">
          <div style="font-size:3rem; line-height:1">${emoji}</div>
          <div class="cl-grow"><b style="font-size:1.2rem">${name}</b><div class="cl-muted">${msg}</div></div>
        </div>
        <div class="meter" role="progressbar" aria-valuemin="0" aria-valuemax="${GUIDES.length}" aria-valuenow="${n}" aria-label="Guides finished"><i style="width: ${(n / GUIDES.length) * 100}%"></i></div>
        <div class="cl-muted">${n} of ${GUIDES.length} guides finished</div>
        ${n ? html`<button type="button" class="cl-btn cl-btn-sm cl-btn-ghost" data-action="kid.clear" data-confirm="Start the journey again? Your ticks will be cleared.">Start again</button>` : ""}`;
    },

    goals({ state, html }) {
      const g = GOALS.filter((x) => x.id === state.goal)[0];
      return html`<div class="cl-chips" role="group" aria-label="What do you want to do?">
          ${GOALS.map((x) => html`<button type="button" class="cl-chip" data-action="kid.goal" data-name="${x.id}" aria-pressed="${String(x.id === state.goal)}">${x.label}</button>`)}
        </div>
        <div class="cl-notice cl-mt"><b>${g.text}</b>
          <div class="cl-row cl-mt">${g.rec.map((id) => html`<a class="cl-btn cl-btn-primary" href="${GUIDE_BY_ID[id].href}">${GUIDE_BY_ID[id].emoji} ${GUIDE_BY_ID[id].title}: ${GUIDE_BY_ID[id].sub}</a>`)}</div>
        </div>`;
    },

    path({ state, html }) {
      const rec = GOALS.filter((x) => x.id === state.goal)[0].rec;
      return html`<div class="path">${GUIDES.map((g) => html`
        <section class="guide cl-card${state.done[g.id] ? " is-done" : ""}${rec.indexOf(g.id) >= 0 ? " is-rec" : ""}" id="guide-${g.id}">
          <div class="lvl" aria-hidden="true">${state.done[g.id] ? "✅" : g.emoji}</div>
          <div class="cl-card-body kid-prose">
            <div class="cl-row cl-between">
              <span class="cl-badge cl-badge-primary">Level ${g.level}</span>
              <span class="cl-badge">length: ${g.length}</span>
            </div>
            <h3>${g.title}: ${g.sub}</h3>
            <p>${g.pitch}</p>
            <div><b>You will learn</b><ul>${g.learn.map((l) => html`<li>${l}</li>`)}</ul></div>
            <p class="cl-muted"><b>You will build:</b> ${g.build}.<br><b>Read first:</b> ${g.need}</p>
            <div class="cl-row cl-between">
              <a class="cl-btn cl-btn-primary" href="${g.href}">Open the guide →</a>
              <label class="cl-check"><input type="checkbox" data-action="kid.done" data-id="${g.id}" ${state.done[g.id] ? "checked" : ""}> I finished this</label>
            </div>
          </div>
        </section>`)}</div>`;
    },

    glossary({ state, html }) {
      const q = state.q.trim().toLowerCase();
      const list = GLOSSARY.filter(([w, d]) => !q || w.toLowerCase().indexOf(q) >= 0 || d.toLowerCase().indexOf(q) >= 0)
        .sort((a, b) => a[0].toLowerCase().localeCompare(b[0].toLowerCase()));
      if (!list.length) return html`<div class="cl-empty">No word like that yet. Try another!</div>`;
      return html`<div class="cl-muted">${list.length} word${list.length === 1 ? "" : "s"}</div>
        ${list.map(([w, d, g]) => html`<div class="gloss"><b>${w}</b>: ${d} <a href="${GUIDE_BY_ID[g].href}" class="cl-badge cl-badge-primary">${GUIDE_BY_ID[g].emoji} ${GUIDE_BY_ID[g].sub}</a></div>`)}`;
    }
  },

  actions: {
    "kid.mode": ({ app, data }) => app.theme.set({ mode: data.mode }),
    "kid.palette": ({ app, data }) => app.theme.set({ palette: data.name }),
    "kid.goal": ({ state, data }) => { state.goal = data.name; },
    "kid.done": ({ state, id, value }) => { state.done[id] = !!value; },
    "kid.clear": ({ state }) => { state.done = {}; },
    "kid.search": ({ state, value }) => { state.q = value; }
  },

  onStart(app) {
    app.theme.subscribe(() => app.render());
  }
});

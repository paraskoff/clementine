/* Clementine Herbarium: the home page. A map of the learning path, a "where should I go?" chooser, a
   progress tracker that remembers what you finished (saved on this device, like any Clementine data),
   and a searchable glossary. It is itself a Clementine app. */

// The shared HERBARIUM_GUIDES list holds everything a guide card shows. `id` is the short key that "I finished this" is saved under.
const GUIDES = HERBARIUM_GUIDES.slice(1).map((g) => Object.assign({}, g, { id: g.key, app: g.id, level: g.n, href: g.file }));

const GOALS = [
  { id: "start", label: "I'm new. Where do I start?", rec: ["basics"], text: "Start with Basics. You will build a real app in the first guide." },
  { id: "pretty", label: "Make my app pretty", rec: ["looks"], text: "The Looks guide shows every ready-made look, and how to change the colours of the whole app in one go." },
  { id: "big", label: "My app is getting big", rec: ["bigger"], text: "Bigger apps shows how to use several frames and put forms in pop-ups." },
  { id: "safe", label: "Make sure it never breaks", rec: ["tests"], text: "The Tests guide teaches a robot to use your app. It has a playground where you can run real tests." },
  { id: "widget", label: "Build my own widget", rec: ["looks", "components"], text: "Learn the paint pots in Looks first, then the Components guide builds a meter, an arrow and a star rating from scratch." },
  { id: "sprout", label: "Make a component I can reuse", rec: ["components"], text: "The Components guide shows how to grow a sprout in Sprouts Nursery and move it into any app." },
  { id: "share", label: "Use it on my phone and laptop", rec: ["sync"], text: "The Sync guide covers cloud sync with a GitHub Gist, a GitHub file or Google Sheets, plus a simulator for when devices disagree." },
  { id: "broken", label: "Something is broken!", rec: ["tests"], text: "Read the \"I'm stuck\" table below, then Tests: a failing test is the robot finding the bug for you." }
];

// How far along you are: the title grows from a seed to a Clementine Master as more guides are finished.
const TITLES = [
  ["Seed", "🌰", "Every big tree starts as a seed. Pick a guide below!"],
  ["Seedling", "🌱", "You have started growing."],
  ["Sapling", "🌿", "Halfway there!"],
  ["Tree", "🌳", "Nearly there."],
  ["Clementine Master", "🍊", "You finished everything. Now go and build something amazing!"]
];
function stageOf(n) { return n <= 0 ? 0 : n >= GUIDES.length ? 4 : 1 + Math.floor(((n - 1) * 3) / (GUIDES.length - 1)); }

const GLOSSARY = [
  ["state", "The notebook: the facts your app remembers.", "basics"],
  ["render", "The artist: a function that looks at the notebook and draws the screen.", "basics"],
  ["html``", "The artist's pen: you describe the screen with it, and it safely drops in your facts.", "basics"],
  ["action", "A button's job: a small function that writes in the notebook.", "basics"],
  ["data-action", "Connects a button to an action by name.", "basics"],
  ["data-id", "Tells the action which item you meant.", "basics"],
  ["data-* tag", "A name tag on a button, like data-panel. Clementine knows a few (data-action, data-id...). Every other one you invent yourself.", "basics"],
  ["ctx.data", "The backpack: a copy of the tapped button's data-* tags, handed to its action. Everything in it is text.", "basics"],
  ["frame", "A named place on the page (written data-region) where one artist paints.", "basics"],
  ["createApp", "The one function that starts everything.", "basics"],
  ["build", "Packs your files and Clementine into one HTML file (./build.sh).", "basics"],
  ["escape", "Swapping dangerous characters like < so text can never act as page instructions.", "basics"],
  ["innerHTML", "How the browser is told to draw new markup in a place on the page.", "basics"],
  ["class", "A sticker you put on HTML to give it a ready-made look, like cl-btn.", "looks"],
  ["cl-", "The name tag that every Clementine class starts with.", "looks"],
  ["paint pot", "A colour variable like --primary. Palettes fill the pots with colours.", "looks"],
  ["palette", "A set of colours. Clementine has eight: clementine, peach, butter, sage, mint, sky, lavender and rose.", "looks"],
  ["dark mode", "A calm dark version of every palette. By default it switches on by itself if your phone is dark, unless you pick light or dark in Settings.", "looks"],
  ["chip", "A little pill you switch on and off (cl-chip).", "looks"],
  ["card", "A paper-like box with a soft shadow (cl-card).", "looks"],
  ["tap target", "The size you can press with a finger. Aim for at least 44px (--tap). A few small things, like chips, are a little smaller on purpose.", "looks"],
  ["cl-sr-only", "Invisible to eyes, but read aloud by screen readers.", "looks"],
  ["aria-label", "A hidden name for a picture or an icon-only button, for screen readers.", "looks"],
  ["cl-truncate", "Cuts a too-long word short with an ellipsis (cl-wrap lets it break instead).", "looks"],
  ["pop-up", "A window that appears over the page. In code it is called a modal. A safe home for forms, because the artist never redraws it.", "bigger"],
  ["toast", "A little message that appears and disappears by itself.", "bigger"],
  ["confirm", "A question box. It waits for yes or no, and data-confirm on a button asks it for you.", "bigger"],
  ["bundle", "One bigger app that holds several apps and opens one at a time, so the links between them work in Crate. A bundle.json lists them; ./bundle.sh builds it.", "bigger"],
  ["persist", "The setting that says how and where the notebook is saved: key, version, migrate and ephemeral.", "bigger"],
  ["ephemeral", "Notebook pages that stay on this device: never synced, never in backups. (They are still saved here, as plain text.)", "bigger"],
  ["manifest", "manifest.json is the app's ID card: its name, its id and the list of its files.", "bigger"],
  ["thing.verb", "How to name an action: the thing, a dot, then the verb, like chore.save.", "bigger"],
  ["helper", "A small plain function that does one job and changes nothing else.", "bigger"],
  ["test", "A robot that uses your app and checks the result.", "tests"],
  ["Sour", "Clementine's test tool. A test run is one web page.", "tests"],
  ["describe / it / expect", "Group tests, name one test, and check a result.", "tests"],
  ["tick", "await tick() waits for the screen to be redrawn before you check it.", "tests"],
  ["mount", "A hidden, phone-sized box where a test runs your app.", "tests"],
  ["fakeStorage", "A pretend, empty saved-data box for tests, so real data is never touched.", "tests"],
  ["fakeFetch", "A pretend internet that answers exactly what you tell it to.", "tests"],
  ["fakeTimers", "A clock you wind by hand, so tests never wait.", "tests"],
  ["spy", "A function that remembers how it was called.", "tests"],
  ["headless", "Running a browser with no window. Sour uses it to run tests on your laptop.", "tests"],
  ["red / green", "A failing test is red, a passing one is green. Test-first goes red, then green.", "tests"],
  ["component", "Your own function that turns data into a piece of page, plus a little CSS.", "components"],
  ["props", "The ingredients an app hands to a component. The same props always give the same picture.", "components"],
  ["sprout", "A component built to travel: props in, a string of HTML out, nothing else.", "components"],
  ["Sprouts Nursery", "The workbench for growing sprouts: write one, see it on a phone-sized screen, export it.", "components"],
  ["escapeHTML", "The helper that makes a value safe inside a plain string. Sprouts Nursery gives it to you.", "components"],
  ["html.raw", "Says \"this string is page markup I trust\", so html does not show it as text.", "components"],
  ["pure function", "A function that gives the same answer for the same data and changes nothing else.", "components"],
  ["clamp", "Squeezing a number into a range, like keeping a percent between 0 and 100.", "components"],
  ["sync", "Keeping one copy of your data in a locker in the cloud, so devices share it.", "sync"],
  ["locker", "The place in the cloud where the shared copy lives: a Gist, a GitHub file or a Google Sheet.", "sync"],
  ["updatedAt", "The time stamp of the last edit. The newer copy wins when syncing.", "sync"],
  ["merge", "Joining two copies item by item (by id) instead of replacing one with the other.", "sync"],
  ["conflict", "Two devices changed the same data before they met. Sync has to pick or join.", "sync"],
  ["gist", "A small note that GitHub keeps for you. The easiest locker.", "sync"],
  ["GitHub token", "A password-like key that lets the app use your GitHub. Keep it small and secret.", "sync"],
  ["Apps Script", "A small Google program that lets Google Sheets be a locker.", "sync"],
  ["migrate", "A function that upgrades old saved data to the new shape.", "tips"]
];
const GUIDE_BY_ID = Object.fromEntries(GUIDES.map((g) => [g.id, g]));

herbariumApp({
  guide: 0,

  // "done" is real data (saved on this device). The goal and the search text are screen-only.
  state: { done: {}, goal: "start", q: "" },
  persist: { ephemeral: ["goal", "q"] },

  render: {
    progress({ state, html }) {
      const n = GUIDES.filter((g) => state.done[g.id]).length;
      const [name, emoji, msg] = TITLES[stageOf(n)];
      return html`<div class="cl-row" style="gap:14px; align-items:center">
          <div style="font-size:3rem; line-height:1">${emoji}</div>
          <div class="cl-grow"><b style="font-size:1.2rem">${name}</b><div class="cl-muted">${msg}</div></div>
        </div>
        <div class="meter" role="progressbar" aria-valuemin="0" aria-valuemax="${GUIDES.length}" aria-valuenow="${n}" aria-label="Guides finished"><i style="width: ${(n / GUIDES.length) * 100}%"></i></div>
        <div class="cl-muted">${n} of ${GUIDES.length} guides finished</div>
        ${n ? html`<button type="button" class="cl-btn cl-btn-sm cl-btn-ghost" data-action="kid.clear" data-confirm="Start the journey again? Your checkmarks will be cleared." data-danger>Start again</button>` : ""}`;
    },

    goals({ state, html }) {
      const g = GOALS.filter((x) => x.id === state.goal)[0];
      return html`<div class="cl-chips" role="group" aria-label="What do you want to do?">
          ${GOALS.map((x) => html`<button type="button" class="cl-chip" data-action="kid.goal" data-name="${x.id}" aria-pressed="${String(x.id === state.goal)}">${x.label}</button>`)}
        </div>
        <div class="cl-notice cl-mt"><b>${g.text}</b>
          <div class="cl-row cl-mt">${g.rec.map((id) => html`<a class="cl-btn cl-btn-primary" href="${GUIDE_BY_ID[id].href}">${guideIcon(GUIDE_BY_ID[id].key)} ${GUIDE_BY_ID[id].level}. ${GUIDE_BY_ID[id].title}: ${GUIDE_BY_ID[id].sub}</a>`)}</div>
        </div>`;
    },

    path({ state, html }) {
      const rec = GOALS.filter((x) => x.id === state.goal)[0].rec;
      return html`<div class="path">${GUIDES.map((g) => html`
        <section class="guide cl-card${state.done[g.id] ? " is-done" : ""}${rec.indexOf(g.id) >= 0 ? " is-rec" : ""}" id="guide-${g.id}">
          <div class="lvl" aria-hidden="true">${state.done[g.id] ? "✅" : guideIcon(g.key)}</div>
          <div class="cl-card-body kid-prose">
            <div class="cl-row cl-between">
              <span class="cl-badge cl-badge-primary">Level ${g.level}</span>
              <span class="cl-badge">length: ${g.length}</span>
            </div>
            <h3>${g.level}. ${g.title}: ${g.sub}</h3>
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
        ${list.map(([w, d, g]) => html`<div class="gloss"><b>${w}</b>: ${d} <a href="${GUIDE_BY_ID[g].href}" class="cl-badge cl-badge-primary">${GUIDE_BY_ID[g].emoji} ${GUIDE_BY_ID[g].title}</a></div>`)}`;
    }
  },

  actions: {
    "kid.goal": ({ state, data }) => { state.goal = data.name; },
    "kid.done": ({ state, id, value }) => { state.done[id] = !!value; },
    "kid.clear": ({ state }) => { state.done = {}; },
    "kid.search": ({ state, value }) => { state.q = value; }
  }
});

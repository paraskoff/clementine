/* Clementine Pro Tips for Kids: custom components (the Orders range meter and trend arrow, a star rating),
   how cloud sync works (with a simulator that calls the real Clementine.mergeById), the three providers,
   and a list of clever tips. It is itself a Clementine app; all its state is device-local ("ephemeral"). */

/* ==================================================================================================
   Part 1: components. These are real: the meter and the arrow are the Orders app's, shown as functions.
   ================================================================================================== */

const ICONS = {
  flat: "M5 12h14",
  up: "M12 19V5M5 12l7-7 7 7",
  fastUp: "M7 11l5-5 5 5M7 17l5-5 5 5",
  down: "M12 5v14M5 12l7 7 7-7",
  fastDown: "M7 13l5 5 5-5M7 7l5 5 5-5"
};
const svg = (name, cls) => Clementine.html.raw(`<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`);

function compactPrice(v) {
  if (v >= 1000) return `${(v / 1000).toFixed(1)}k`;
  if (v >= 100) return String(Math.round(v));
  return v.toFixed(1);
}

function rangeMeter({ price, low, high }) {
  const html = Clementine.html;
  if (!(high > low)) return html`<span class="cl-muted">No range to show</span>`;      // the guard
  const pct = Math.max(0, Math.min(100, ((price - low) / (high - low)) * 100));          // the maths + clamp
  const tip = `Range: $${low.toFixed(2)} – $${high.toFixed(2)} (${Math.round(pct)}%)`;
  return html`<div class="range-row" role="img" aria-label="${tip}" title="${tip}">
    <span>${compactPrice(low)}</span>
    <div class="range-track"><div class="range-marker" style="left: ${pct.toFixed(1)}%"></div></div>
    <span>${compactPrice(high)}</span>
  </div>`;
}

function dailyTrend(dp) {
  const v = Number(dp || 0), s = `${v >= 0 ? "+" : ""}${v.toFixed(2)}% today`;
  if (v >= 2) return { label: `Surge: ${s}`, cls: "is-up", icon: "fastUp" };
  if (v >= 0.2) return { label: `Uptrend: ${s}`, cls: "is-up", icon: "up" };
  if (v > -0.2) return { label: `Flat: ${s}`, cls: "cl-muted", icon: "flat" };
  if (v > -2) return { label: `Downtrend: ${s}`, cls: "is-down", icon: "down" };
  return { label: `Sharp drop: ${s}`, cls: "is-down", icon: "fastDown" };
}

const STAR = "M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.9L12 17.8 5.8 21.1 7 14.2 2 9.3l6.9-1z";

const TREND_HELPER_CODE = [
  '// one line of path data per icon. "stroke: currentColor" lets it take the text colour',
  'const ICONS = {',
  '  up:   "M12 19V5M5 12l7-7 7 7",',
  '  down: "M12 5v14M5 12l7 7 7-7",',
  '  ...',
  '};',
  'const svg = (name, cls) => Clementine.html.raw(',
  '  `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`);',
  '',
  '// using it, inside render:',
  'const t = dailyTrend(dp);',
  'html`<span class="trend ${t.cls}" role="img" aria-label="${t.label}" title="${t.label}">${svg(t.icon, "trend-icon")}</span>`'
].join("\n");

const RATING_CODE = [
  '// state:    { rating: 3 }',
  '',
  '// render:',
  'html`<div class="stars" role="group" aria-label="Rating">',
  '  ${[1, 2, 3, 4, 5].map((n) => html`',
  '    <button type="button" class="star" data-action="rate" data-n="${n}"',
  '            aria-pressed="${String(n <= state.rating)}" aria-label="${n} star${n > 1 ? "s" : ""}">',
  '      ${starIcon}',
  '    </button>`)}',
  '</div>`',
  '',
  '// actions:',
  '"rate": ({ state, data }) => { state.rating = Number(data.n); }',
  '',
  '/* CSS: the look follows aria-pressed, and the button is a finger-sized 44px */',
  '.star { width: var(--tap); height: var(--tap); color: var(--border-strong); }',
  '.star[aria-pressed="true"] { color: var(--warn); }'
].join("\n");

/* ==================================================================================================
   Part 2: sync simulator and providers
   ================================================================================================== */

const freshSim = () => ({
  clock: 1,
  merge: false,
  cloud: { at: 1, items: [{ id: "a", name: "Apple", votes: 0, updatedAt: 1 }, { id: "b", name: "Cookie", votes: 0, updatedAt: 1 }] },
  phone: { at: 1, items: [{ id: "a", name: "Apple", votes: 0, updatedAt: 1 }, { id: "b", name: "Cookie", votes: 0, updatedAt: 1 }] },
  laptop: { at: 1, items: [{ id: "a", name: "Apple", votes: 0, updatedAt: 1 }, { id: "b", name: "Cookie", votes: 0, updatedAt: 1 }] },
  log: [{ k: "", t: "Start: everybody has the same copy (t=1)." }]
});

// The same decision the real engine makes (src/data/sync.js, reconcile): newer wins; merge only when the cloud is newer.
function simSync(sim, who) {
  const dev = sim[who], cloud = sim.cloud, say = (k, t) => sim.log.push({ k, t });
  const name = who === "phone" ? "📱 Phone" : "💻 Laptop";
  if (cloud.at > dev.at) {
    if (sim.merge && dev.at > 0) {
      const merged = Clementine.mergeById({ items: Clementine.clone(dev.items) }, { items: Clementine.clone(cloud.items) }, { remoteNewer: true }).items;
      sim.clock += 1;
      dev.items = Clementine.clone(merged); dev.at = sim.clock;
      cloud.items = Clementine.clone(merged); cloud.at = sim.clock;
      say("good", `${name} synced: the cloud was newer, so the two copies were MERGED. Both edits survive! (t=${sim.clock})`);
    } else {
      const lost = dev.items.filter((it) => { const c = cloud.items.find((x) => x.id === it.id); return !c || it.votes > c.votes; }).map((it) => it.name);
      dev.items = Clementine.clone(cloud.items); dev.at = cloud.at;
      if (lost.length) say("bad", `${name} synced: the cloud was newer, so the cloud copy REPLACED this device. 😢 Its unsynced ${lost.join(", ")} vote was overwritten.`);
      else say("good", `${name} synced: the cloud was newer, so this device took the cloud copy.`);
    }
  } else if (dev.at > cloud.at) {
    cloud.items = Clementine.clone(dev.items); cloud.at = dev.at;
    say("", `${name} synced: this device was newer, so it uploaded its copy to the cloud (t=${cloud.at}).`);
  } else {
    say("", `${name} synced: same time (t=${dev.at}). Nothing to do. 😴`);
  }
}

const SAMPLE_DOC = () => JSON.stringify({
  clementine: Clementine.version, app: "snack-votes", updatedAt: 1764400000000,
  state: { snacks: [{ id: "snack-1", name: "Cookie", votes: 5 }] }
}, null, 2);

const PROVIDERS = {
  gist: {
    emoji: "🐙", name: "GitHub Gist", badge: "easiest",
    what: "One file (clementine-<app>.json) in a secret gist. All you need is a token.",
    steps: [
      "On github.com open Settings, then Developer settings, then Fine-grained tokens, then Generate new token.",
      "Give it only one permission: Gists, Read and write (an account permission).",
      "In your app open Settings, then Sync, and choose GitHub Gist. Paste the token. Leave Gist id empty. Tap Connect and sync.",
      "Clementine creates a secret gist and remembers its id.",
      "On your other devices choose GitHub Gist too, paste the same token, and also fill in the Gist id (it is the last part of the gist's web address)."
    ],
    holds: () => SAMPLE_DOC(),
    holdsNote: "A JSON file: who wrote it, when (updatedAt) and your data (state).",
    conflict: "Detected. The gist has a version history. If the version moved while we were uploading, Clementine re-reads and reconciles once.",
    watch: ["A secret gist is unlisted, not encrypted.", "Fine-grained tokens can expire. Test connection tells you."]
  },
  github: {
    emoji: "📁", name: "GitHub repository file", badge: "free history",
    what: "One JSON file inside a repository you own. Every sync is a commit, so you get a history of your data for free.",
    steps: [
      "Create a repository, ideally private.",
      "Make a fine-grained token limited to that one repository, with Contents: Read and write.",
      "In your app open Settings, then Sync, and choose GitHub repository file.",
      "Fill in the owner, the repository name, the token, and optionally the path (default clementine-<app>.json) and the branch.",
      "Tap Test connection, then connect. The file is created on the first sync."
    ],
    holds: () => SAMPLE_DOC(),
    holdsNote: "The same JSON, saved as a commit named \"Clementine sync: <app>\".",
    conflict: "Detected. GitHub refuses an upload that is based on an old version of the file (its sha). Clementine re-reads and reconciles once.",
    watch: ["404 can mean a wrong repository name or a token that cannot see it.", "Many syncs mean many commits. That is the price of the history."]
  },
  gsheets: {
    emoji: "📊", name: "Google Sheets", badge: "you may already have it",
    what: "A tiny Google Apps Script web app that stores your data in a spreadsheet. You paste the script once.",
    steps: [
      "Create a Google Sheet. Open Extensions, then Apps Script.",
      "Paste the whole file docs/sync-gsheets-Code.gs.",
      "Project Settings, then Script properties: add TOKEN with a long random secret you invent.",
      "Deploy, then New deployment, type Web app. Execute as: Me. Who has access: Anyone. Copy the URL that ends in /exec.",
      "In your app open Settings, then Sync, and choose Google Sheets. Paste the URL and the same token."
    ],
    holds: () => [
      "Sheet \"ClementineData\"",
      "  A1:  1764400000000        <- updatedAt",
      "  A2:  {\"snacks\":[{\"id\":\"snack-1\",\"name\":\"Cookie\",\"votes\":5}]}",
      "  A3:  (more rows only if the data is big:",
      "        each row holds up to 40,000 characters)"
    ].join("\n"),
    holdsNote: "The JSON text lives in the sheet, chopped into rows because one cell can only hold 50,000 characters.",
    conflict: "NOT detected. Last write wins. (Use merge with item timestamps if that matters.)",
    watch: [
      "After editing the script, use Deploy, Manage deployments, Edit, New version. Otherwise the old code keeps running.",
      "\"Anyone\" only means anyone who knows the URL AND the token.",
      "Use one script (or at least one sheet) per app.",
      "If you see \"Apps Script returned a web page\": deploy it as a Web app with access Anyone and use the /exec URL."
    ],
    extra: "Why does the app send plain text? A browser normally asks a website \"may I?\" before sending data to it, and Google's script cannot answer that question. Plain text skips it."
  }
};

/* ==================================================================================================
   Part 3: tips
   ================================================================================================== */

const TIP_CATS = [["all", "All"], ["state", "Notebook"], ["screen", "Screen"], ["sync", "Sync"], ["build", "Build and ship"]];
const lines = (...a) => a.join("\n");

const TIPS = [
  { cat: "screen", emoji: "🔤", title: "Booleans print nothing",
    text: "true and false print as empty text inside html``. When an attribute needs the word, turn it into a string.",
    bad: lines('html`<button aria-pressed="${on}">`', '// prints: aria-pressed=""'),
    good: lines('html`<button aria-pressed="${String(on)}">`', '// prints: aria-pressed="true"') },
  { cat: "screen", emoji: "🧼", title: "The artist only looks",
    text: "Sorting in place changes the notebook, and render must never write to it (Clementine warns). Sort a copy.",
    bad: lines('render({ state, html }) {', '  state.items.sort(byVotes);      // writes to state!', '  ...'),
    good: lines('render({ state, html }) {', '  const sorted = [...state.items].sort(byVotes);', '  ...') },
  { cat: "screen", emoji: "⌨️", title: "A search box that keeps your cursor",
    text: "Put the search text in state, show it with value=\"...\", and write it back on every key. Clementine puts your cursor back after each repaint.",
    good: lines('<input value="${state.ui.query}" data-action="search">', '', '"search": ({ state, value }) => { state.ui.query = value; }', '', '// and list "ui" under persist.ephemeral') },
  { cat: "screen", emoji: "🛑", title: "Ask before dangerous things",
    text: "No code needed. Add data-confirm and data-danger and Clementine shows an \"are you sure?\" box first.",
    good: lines('<button data-action="item.delete" data-id="${i.id}"', '        data-confirm="Delete it?" data-danger>Delete</button>') },
  { cat: "screen", emoji: "🎚️", title: "Pick which event runs the action",
    text: "A range slider fires when you let go. Add data-on=\"input\" to react while dragging. (This guide's sliders do exactly that.)",
    good: lines('<input type="range" data-action="volume" data-on="input">', '', '// data-on can be click, change, input, submit or keydown') },
  { cat: "screen", emoji: "🗣️", title: "Label what has no words",
    text: "An icon-only button or a text box without a visible label needs a name for screen readers. Use aria-label, or a label with cl-sr-only.",
    bad: lines('<button data-action="add">+</button>'),
    good: lines('<button data-action="add" aria-label="Add a snack">+</button>', '', '<label class="cl-sr-only" for="n">Snack</label><input id="n">') },
  { cat: "screen", emoji: "🪟", title: "Never alert() or confirm()",
    text: "Browser pop-ups break in phone WebViews. Clementine has its own that always work.",
    bad: lines('if (confirm("Delete?")) { ... }'),
    good: lines('if (await Clementine.confirm("Delete?", { danger: true })) { ... }', 'Clementine.toast("Deleted");') },
  { cat: "screen", emoji: "📜", title: "Long words, tidy rows",
    text: "A very long snack name can push the buttons off screen. cl-wrap lets it break anywhere, and cl-truncate cuts it with an ellipsis.",
    good: lines('<span class="cl-item-title cl-wrap">${s.name}</span>', '<span class="cl-truncate">${s.name}</span>') },
  { cat: "screen", emoji: "⏳", title: "Async actions are fine",
    text: "An action may be async, for example to fetch prices (the Orders app does). If it throws, Clementine shows the error as a toast for you.",
    good: lines('"orders.refresh": async ({ app, toast }) => {', '  const q = await fetchQuote(symbol);   // wait for the network', '  app.state.quotes[symbol] = q;         // then write', '}') },
  { cat: "screen", emoji: "🧺", title: "Many writes, one repaint",
    text: "Change the notebook as many times as you like in one action. Clementine waits until you are done and repaints once.",
    good: lines('"reset.all": ({ state }) => {', '  state.snacks.forEach((s) => { s.votes = 0; });   // 100 writes ...', '}                                                    // ... 1 repaint') },

  { cat: "state", emoji: "🔒", title: "Secrets and screen-only things go in ephemeral",
    text: "Keys listed in persist.ephemeral are saved on this device but are never synced and never in backups. The Orders app keeps its API key there.",
    good: lines('state: { orders: [], device: { apiKey: "", selected: [] } },', 'persist: { ephemeral: ["device"] }') },
  { cat: "state", emoji: "🌱", title: "Adding a new key later is safe (at the top level)",
    text: "Saved data is merged over your default state, one level deep. A brand-new top-level key shows up with its default. A new key inside an old object does not, so fill it in with migrate.",
    good: lines('state: { snacks: [], theme: "mint" }   // new top-level key: fine', '', 'persist: { version: 2, migrate: (old) => ({ ...old, snacks: old.snacks.map((s) => ({ ...s, note: "" })) }) }') },
  { cat: "state", emoji: "📅", title: "Dates are text",
    text: "State is plain JSON. A Date object would not be tracked or saved properly. Store \"2026-11-29\" and use Clementine.dates for the maths (month ends are handled).",
    bad: lines('task.deadline = new Date();'),
    good: lines('task.deadline = Clementine.dates.today();                 // "2026-11-29"', 'next = Clementine.dates.add(task.deadline, 1, "months");') },
  { cat: "state", emoji: "🆔", title: "Use ids, not positions",
    text: "After sorting, the 2nd row on screen is not the 2nd item in the notebook. Give every item an id and carry it on the button.",
    good: lines('state.snacks.push({ id: Clementine.uid("snack"), name, votes: 0 });', '<button data-action="snack.vote" data-id="${s.id}">+1</button>') },
  { cat: "state", emoji: "📦", title: "Adopt an old app's data",
    text: "Already saved data under an old key? Point persist.key at it and write a migrate that returns the new shape. The Orders and Deadlines apps did exactly this.",
    good: lines('persist: { key: "old_key_v1", migrate: (old) => ({ items: old.items }) }') },

  { cat: "sync", emoji: "🕐", title: "Stamp each item for friendly merging",
    text: "Give every item an updatedAt, set it whenever you change the item, and switch on merging. Then two devices can keep different edits.",
    good: lines('"snack.vote": ({ state, id }) => {', '  const s = state.snacks.find((x) => x.id === id);', '  s.votes += 1;  s.updatedAt = Date.now();', '}', '', 'createApp({ ..., sync: { merge: Clementine.sync.mergeById } })') },
  { cat: "sync", emoji: "🪦", title: "Deleting and syncing: hide, do not remove",
    text: "Merging does not carry deletions: an item deleted on one device comes back from the other. Mark it deleted and hide it instead.",
    bad: lines('state.snacks = state.snacks.filter((s) => s.id !== id);'),
    good: lines('snack.deleted = true;  snack.updatedAt = Date.now();', '// and in render: state.snacks.filter((s) => !s.deleted)') },
  { cat: "sync", emoji: "🚫", title: "An app that never syncs can be smaller",
    text: "If your app is single-device only, turn sync off. Then the build can leave the sync code out.",
    good: lines('Clementine.createApp({ ..., sync: false });', '', './build.sh apps/my-app --shake') },

  { cat: "build", emoji: "🪶", title: "Make the file smaller",
    text: "Four switches: leave out unused modules, keep only some palettes, keep only some sync providers, and strip comments.",
    good: lines('./build.sh apps/my-app --shake', './build.sh apps/my-app --palettes clementine,mint', './build.sh apps/my-app --only-sync gist', './build.sh apps/my-app --min') },
  { cat: "build", emoji: "🏷️", title: "Keep the file name",
    text: "The app's id, and so where its data lives, comes from the file name. Rename it and the app thinks it is brand new. Re-import with the same name to update.",
    good: lines('out/snack-votes.html   -> data lives under "snack-votes"', 'out/snack-votes2.html  -> a different app, empty!') },
  { cat: "build", emoji: "🤖", title: "Let robots check your work",
    text: "Tests tap your buttons for you in a hidden browser. Run them before you share. Use fakeStorage() so tests never touch real data.",
    good: lines('./build.sh apps/my-app --tests', './sour/sour.sh --headless out/my-app.test.html', '', './test.sh      # every suite') },
  { cat: "build", emoji: "📲", title: "Send it to the phone",
    text: "--zip makes a minified bundle (index.html, manifest.json, icon.png) that you can import into the Crate hub app. Backups use the native save dialog there.",
    good: lines('./build.sh apps/my-app --zip      # -> out/my-app.zip') },
  { cat: "build", emoji: "🔎", title: "Read the loud errors",
    text: "Clementine fails loudly on purpose: an unknown action name, a render that writes state, a missing data-region. Open the console (F12) and read the first message.",
    good: lines('Unknown action "snack.vot"   -> typo in data-action', 'state was modified during render -> move it into an action', 'no element with data-region="x" -> add it to body.html') }
];

/* ================================================================================================== */

const fmtDp = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}`;

Clementine.createApp({
  id: "pro-tips-for-kids",
  name: "Clementine Pro Tips for Kids",
  shell: { logo: "🍊", version: "pro" },
  sync: false,

  state: {
    meter: { low: 80, high: 160, price: 120 },
    dp: 0.8,
    rating: 3,
    sim: freshSim(),
    provider: "gist",
    tipcat: "all"
  },
  persist: { ephemeral: ["meter", "dp", "rating", "sim", "provider", "tipcat"] },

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

    "orders-peek"({ html }) {
      return html`<div class="cl-row" style="gap:14px"><b>MSFT</b>${rangeMeter({ price: 392, low: 310, high: 480 })}</div>`;
    },

    "meter-code"({ html }) {
      return html`<pre class="kid-code">${compactPrice.toString()}

${rangeMeter.toString()}</pre>`;
    },

    meter({ state, html }) {
      const { low, high, price } = state.meter, ok = high > low;
      const raw = ok ? ((price - low) / (high - low)) * 100 : 0, pct = Math.max(0, Math.min(100, raw));
      return html`<div class="cl-stack">
        <div class="kid-demo"><div class="cl-row" style="gap:12px"><span class="cl-muted">Real size:</span><div style="width:190px">${rangeMeter({ price, low, high })}</div></div></div>
        <div class="kid-demo kid-zoom"><div class="cl-muted" style="margin-bottom:8px">Zoomed:</div>${rangeMeter({ price, low, high })}</div>
        <pre class="kid-code">${ok
          ? `percent = (${price} - ${low}) / (${high} - ${low}) * 100 = ${raw.toFixed(1)}%` + (raw !== pct ? `\n          clamped to ${pct}%  (the record was broken, the dot stays on the end)` : "")
          : `high (${high}) is not bigger than low (${low}): the guard stops the maths and draws nothing`}</pre>
      </div>`;
    },

    "trend-code"({ html }) {
      return html`<pre class="kid-code">${dailyTrend.toString()}

${TREND_HELPER_CODE}</pre>`;
    },

    trend({ state, html }) {
      const t = dailyTrend(state.dp);
      return html`<div class="kid-demo kid-zoom"><div class="cl-row" style="gap:14px">
        <span class="trend ${t.cls}" role="img" aria-label="${t.label}" title="${t.label}">${svg(t.icon, "trend-icon")}</span>
        <div><b class="${t.cls}">${t.label}</b><div class="cl-muted">icon: <code>${t.icon}</code> · class: <code>${t.cls}</code></div></div>
      </div></div>`;
    },

    rating({ state, html }) {
      const r = state.rating;
      return html`<div class="cl-stack">
        <div class="kid-demo">
          <div class="stars" role="group" aria-label="Rating">
            ${[1, 2, 3, 4, 5].map((n) => html`<button type="button" class="star" data-action="kid.rate" data-n="${n}" aria-pressed="${String(n <= r)}" aria-label="${n} star${n > 1 ? "s" : ""}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR}"/></svg></button>`)}
          </div>
          <div class="cl-muted">You gave ${r} out of 5. Try the Tab and Enter keys too!</div>
        </div>
        <pre class="kid-code">${RATING_CODE}</pre>
      </div>`;
    },

    sim({ state, html }) {
      const s = state.sim;
      const dev = (key, title, icon) => html`<div class="sim-col">
        <h4>${icon} ${title} <span class="cl-badge cl-badge-primary">t=${s[key].at}</span></h4>
        ${s[key].items.map((it) => html`<div class="sim-row"><span>${it.name}</span><span><b>${it.votes}</b> votes <span class="cl-muted">(t=${it.updatedAt})</span></span></div>`)}
        <div class="cl-stack cl-mt" style="gap:6px">
          <div class="cl-row">
            <button type="button" class="cl-btn cl-btn-sm" data-action="kid.sim.vote" data-dev="${key}" data-id="a">${key}: +1 Apple</button>
            <button type="button" class="cl-btn cl-btn-sm" data-action="kid.sim.vote" data-dev="${key}" data-id="b">${key}: +1 Cookie</button>
          </div>
          <div class="cl-row">
            <button type="button" class="cl-btn cl-btn-sm cl-btn-primary" data-action="kid.sim.sync" data-dev="${key}">Sync</button>
            ${key === "laptop" ? html`<button type="button" class="cl-btn cl-btn-sm" data-action="kid.sim.fresh">Fresh install</button>` : ""}
          </div>
        </div></div>`;
      return html`<div class="cl-stack">
        <div class="cl-grid">
          ${dev("phone", "Phone", "📱")}
          <div class="sim-col sim-cloud"><h4>☁️ Cloud <span class="cl-badge cl-badge-primary">t=${s.cloud.at}</span></h4>
            ${s.cloud.items.map((it) => html`<div class="sim-row"><span>${it.name}</span><span><b>${it.votes}</b> votes <span class="cl-muted">(t=${it.updatedAt})</span></span></div>`)}
          </div>
          ${dev("laptop", "Laptop", "💻")}
        </div>
        <div class="cl-row cl-between">
          <label class="cl-check"><input type="checkbox" data-action="kid.sim.merge" ${s.merge ? "checked" : ""}> merge instead of replace (<code>mergeById</code>)</label>
          <button type="button" class="cl-btn cl-btn-sm" data-action="kid.sim.reset">Reset</button>
        </div>
        <div class="kid-demo"><b>What happened</b> (newest first)
          <ol class="sim-log" reversed>${s.log.slice().reverse().map((l) => html`<li class="${l.k}">${l.t}</li>`)}</ol>
        </div>
        <p class="cl-muted"><b>Fresh install</b> pretends the laptop is a brand-new install with only sample data (<code>t=0</code>). Sync it and see that it always takes the cloud copy.</p>
      </div>`;
    },

    providers({ state, html }) {
      const key = state.provider, p = PROVIDERS[key];
      return html`<div class="cl-stack">
        <div class="cl-chips" role="group" aria-label="Provider">
          ${Object.keys(PROVIDERS).map((k) => html`<button type="button" class="cl-chip" data-action="kid.provider" data-name="${k}" aria-pressed="${String(k === key)}">${PROVIDERS[k].emoji} ${PROVIDERS[k].name}</button>`)}
        </div>
        <div class="cl-card"><div class="cl-card-head"><h3>${p.emoji} ${p.name}</h3><span class="cl-badge cl-badge-ok">${p.badge}</span></div>
          <div class="cl-card-body kid-prose">
            <p>${p.what}</p>
            <h3>Set it up</h3>
            <ol>${p.steps.map((s) => html`<li>${s}</li>`)}</ol>
            <h3>What the cloud holds</h3>
            <pre class="kid-code">${p.holds()}</pre>
            <p class="cl-muted">${p.holdsNote}</p>
            ${p.extra ? html`<p class="cl-muted">${p.extra}</p>` : ""}
            <div class="cl-notice"><b>If two devices write at once:</b> ${p.conflict}</div>
            <div class="cl-notice is-warn"><b>Watch out</b><ul>${p.watch.map((w) => html`<li>${w}</li>`)}</ul></div>
          </div></div>
        <div class="kid-table"><table>
          <thead><tr><th></th><th>Gist</th><th>GitHub file</th><th>Google Sheets</th></tr></thead>
          <tbody>
            <tr><td><b>You need</b></td><td>a token</td><td>a repo + a token</td><td>a sheet + a script + a token</td></tr>
            <tr><td><b>Notices clashes</b></td><td>yes</td><td>yes</td><td>no (last write wins)</td></tr>
            <tr><td><b>Free history</b></td><td>a little (gist versions)</td><td>yes (commits)</td><td>no</td></tr>
          </tbody>
        </table></div>
      </div>`;
    },

    tips({ state, html }) {
      const cat = state.tipcat, list = TIPS.filter((t) => cat === "all" || t.cat === cat);
      return html`<div class="cl-chips" role="group" aria-label="Tip topic">
          ${TIP_CATS.map(([k, label]) => html`<button type="button" class="cl-chip" data-action="kid.tipcat" data-name="${k}" aria-pressed="${String(k === cat)}">${label}</button>`)}
        </div>
        ${list.map((t) => html`<section class="cl-card"><div class="cl-card-body kid-prose">
          <h3>${t.emoji} ${t.title}</h3>
          <p>${t.text}</p>
          ${t.bad
            ? html`<div class="tip-pair"><div><div class="kid-group-title">❌ Not this</div><pre class="kid-code">${t.bad}</pre></div><div><div class="kid-group-title">✅ This</div><pre class="kid-code">${t.good}</pre></div></div>`
            : html`<pre class="kid-code">${t.good}</pre>`}
        </div></section>`)}`;
    }
  },

  actions: {
    "kid.mode": ({ app, data }) => app.theme.set({ mode: data.mode }),
    "kid.palette": ({ app, data }) => app.theme.set({ palette: data.name }),

    // sliders live in body.html (outside regions) so dragging is never interrupted by a repaint
    "kid.slide": ({ app, state, data, value }) => {
      const n = Number(value);
      if (data.key === "dp") { state.dp = n / 10; app.$("#o-dp").textContent = fmtDp(n / 10); return; }
      state.meter[data.key] = n;
      app.$("#o-" + data.key).textContent = String(n);
    },
    "kid.rate": ({ state, data }) => { state.rating = Number(data.n); },

    "kid.sim.vote": ({ state, data }) => {
      const s = state.sim, dev = s[data.dev], it = dev.items.find((x) => x.id === data.id);
      s.clock += 1; it.votes += 1; it.updatedAt = s.clock; dev.at = s.clock;
      s.log.push({ k: "", t: `${data.dev === "phone" ? "📱 Phone" : "💻 Laptop"}: +1 ${it.name} (this edit is t=${s.clock}). Not synced yet!` });
    },
    "kid.sim.sync": ({ state, data }) => { simSync(state.sim, data.dev); },
    "kid.sim.fresh": ({ state }) => {
      const l = state.sim.laptop;
      l.items = [{ id: "a", name: "Apple", votes: 0, updatedAt: 0 }, { id: "b", name: "Cookie", votes: 0, updatedAt: 0 }];
      l.at = 0;
      state.sim.log.push({ k: "", t: "💻 Laptop: pretend this is a brand-new install with only sample data (t=0)." });
    },
    "kid.sim.merge": ({ state, value }) => { state.sim.merge = !!value; },
    "kid.sim.reset": ({ state }) => { const m = state.sim.merge; state.sim = freshSim(); state.sim.merge = m; },

    "kid.provider": ({ state, data }) => { state.provider = data.name; },
    "kid.tipcat": ({ state, data }) => { state.tipcat = data.name; }
  },

  onStart(app) {
    // the palette bar depends on the theme, which is not in state: repaint when it changes
    app.theme.subscribe(() => app.render());
    // show the sliders' starting numbers
    const m = app.state.meter;
    ["low", "high", "price"].forEach((k) => { const el = app.$("#o-" + k); if (el) el.textContent = String(m[k]); });
    const dp = app.$("#o-dp"); if (dp) dp.textContent = fmtDp(app.state.dp);
  }
});

/* Clementine Herbarium, Tips. A cookbook of small tricks, filterable by topic. It is itself a Clementine app;
   all its state is device-local ("ephemeral"). The jump bar, the welcome box and Previous/Next come from herbarium.js.
   A tip has: cat, title, text, optional file (where the code goes), bad, good, warn. A tip with no code is a pointer. */

const TIP_CATS = [["all", "All"], ["state", "Notebook"], ["screen", "Screen"], ["build", "Build and ship"]];
const lines = (...a) => a.join("\n");

const TIPS = [
  { cat: "screen", title: "One action for many buttons: put the name on the button",
    text: "A button can wear its own name tag, like data-panel. The action reads it from data, so you write one action and not one per panel. Basics (chapter 5) shows where data comes from.",
    file: "app.js",
    bad: lines('"panel.toggleVitals": ...', '"panel.toggleLabs": ...        // one action for every panel'),
    good: lines('html`<button data-action="panel.toggle" data-panel="${p.name}">`', '"panel.toggle": ({ state, data }) => { ...data.panel... }') },
  { cat: "screen", title: "Tags in data are text",
    text: "Everything that arrives in data is text, even a number you wrote. Turn it into a number before you count with it.",
    file: "app.js, inside an action",
    bad: lines('// <button data-votes="3" ...>', 'const next = data.votes + 1;          // "31"'),
    good: lines('const next = Number(data.votes) + 1;   // 4') },
  { cat: "screen", title: "A sprout is a string: escapeHTML, not html",
    text: "Sprouts Nursery gives your component escapeHTML and nothing else: no html pen and no Clementine. In an app, wrap the sprout's string in html.raw. Components (chapters 8 and 9) explains both.",
    file: "the JavaScript tab of Sprouts Nursery",
    bad: lines('return html`<b>${props.title}</b>`;', '// html is not defined'),
    good: lines('return `<b>${escapeHTML(props.title)}</b>`;') },
  { cat: "screen", title: "Booleans print nothing",
    text: "Inside html``, true and false print as empty text. When an attribute needs the word, turn it into a string.",
    file: "app.js, inside render",
    bad: lines('html`<button aria-pressed="${on}">`', '// prints: aria-pressed=""'),
    good: lines('html`<button aria-pressed="${String(on)}">`', '// prints: aria-pressed="true"') },
  { cat: "screen", title: "The artist only looks",
    text: "Sort a copy, never the notebook itself. Basics explains why: see the Rule box in chapter 3 and the copy in step 4." },
  { cat: "screen", title: "A search box that keeps your cursor",
    text: "Put the search text in the notebook, show it with value=\"...\", and write it back on every key. A text box sends its text on every key, so the redraw always shows what you typed. Clementine then puts your cursor back where it was (it finds the box again by its id, its data-key or its place). A slider with data-on=\"input\" is different. It fires many times a second while you drag, and a redraw would interrupt the drag. That is why sliders live outside frames (Components).",
    file: "app.js",
    good: lines('<input value="${state.ui.query}" data-action="search">   // inside render', '', '"search": ({ state, value }) => { state.ui.query = value; },', '', '// and list "ui" under persist: { ephemeral: ["ui"] }') },
  { cat: "screen", title: "Async actions are fine",
    text: "An action may be async, for example to fetch prices from the internet. If it throws, Clementine shows the error as a toast.",
    file: "app.js, inside actions",
    good: lines('"prices.refresh": async ({ state }) => {', '  const q = await fetchQuote(symbol);   // your own function that asks the internet', '  state.quotes[symbol] = q;             // then write in the notebook', '}') },
  { cat: "screen", title: "Keep components free of notebook writes",
    text: "A component only draws. If it writes in the notebook, Clementine warns you: state was modified during render. Let a button inside it name an action, and write there. Components has a whole chapter on putting components together.",
    file: "js/components.js, then actions",
    bad: lines('const choreRow = (chore, html) => {', '  chore.seen = true;   // a write while drawing', '  return html`<li>${chore.name}</li>`;', '};'),
    good: lines('const choreRow = (chore, html) => html`<li>${chore.name}', '  <button data-action="chore.toggle" data-id="${chore.id}">Done</button></li>`;', '', '"chore.toggle": ({ state, id }) => { /* the action writes */ },') },
  { cat: "screen", title: "Many writes, one redraw",
    text: "Write in the notebook as many times as you like in one action. Clementine redraws once. Basics shows the steps in chapter 4." },
  { cat: "state", title: "Secrets and screen-only things go in ephemeral",
    text: "Ephemeral pages stay on this device (Bigger apps). They are never synced and never in backups. An API key is a good thing to keep there, and so is whether a panel is folded. It is still saved on this device as plain text, not encrypted.",
    file: "app.js",
    bad: lines('state: { items: [], folded: { vitals: true } },', '// "folded" is synced and backed up like real data'),
    good: lines('state: { items: [], ui: { folded: { vitals: true } } },', 'persist: { ephemeral: ["ui"] }') },
  { cat: "state", title: "Adding a new key later is safe (at the top level)",
    text: "Clementine puts your saved data over your default notebook, one level deep. A brand-new top-level key shows up with its default. A new key inside an old object does not, so fill it in with migrate.",
    warn: "<b>⚠️ Rule.</b> Migrate only runs when the saved version differs from the version in your code. Raise <code>version</code> whenever you change the shape.",
    file: "app.js",
    good: lines('state: { snacks: [], sort: "votes" },   // new top-level key: fine', '', 'persist: { version: 2, migrate: (old) => ({ ...old, snacks: old.snacks.map((s) => ({ ...s, note: "" })) }) }') },
  { cat: "state", title: "Dates are text",
    text: "The notebook holds plain JSON. A Date object would turn into text when saved and would not come back as a Date. Store \"2026-11-29\" and use Clementine.dates for the maths. Month ends are handled.",
    bad: lines('task.deadline = new Date();'),
    good: lines('task.deadline = Clementine.dates.today();                 // "2026-11-29"', 'next = Clementine.dates.add(task.deadline, 1, "months");') },
  { cat: "state", title: "Use ids, not positions",
    text: "After sorting, the second row on the screen is not the second item in the notebook. Give every item an id and put it on the button. Basics shows how, in step 5 and its grown-up note." },
  { cat: "state", title: "Name actions thing.verb",
    text: "Name every action after the thing and the verb, with a dot between. The list then reads like a menu, and actions about the same thing sit together. Clementine owns some names, such as modal.open, lang.set and many starting with backup., sync. or settings.: reusing an exact one is an error when the page loads, and your app will not start. To be safe, never start your own names with modal., theme., backup., sync., settings. or lang.",
    file: "app.js, inside actions",
    bad: lines('"save": ...', '"del": ...', '"x2": ...'),
    good: lines('"chore.save": ...', '"chore.toggle": ...', '"chore.delete": ...') },
  { cat: "state", title: "Adopt an old app's data",
    text: "Is your data already saved under an old key? Point persist.key at it and write a migrate that returns the new shape. A bigger app can move its data to a new shape this way.",
    file: "app.js",
    good: lines('persist: { key: "old_key_v1", migrate: (old) => ({ items: old.items }) }') },
  { cat: "build", title: "Helpers above createApp, or split the files",
    text: "Put your helpers above createApp, because a file can only use what comes before it. (Inside one file a function can be used before its line, but across the joined files a const or a class cannot.) When app.js is too long, list your files in manifest.json. Clementine joins them in that order. There are no modules, so createApp goes last. Bigger apps shows the Chores app split this way.",
    file: "manifest.json",
    bad: lines('"scripts": ["app.js", "js/helpers.js"]', '// Cannot access \'freshUi\' before initialization'),
    good: lines('"scripts": ["js/helpers.js", "js/components.js", "js/actions.js", "app.js"]') },
  { cat: "build", title: "An app that never syncs can be smaller",
    text: "If your app is for one device only, turn sync off. Then the build can leave the sync code out.",
    file: "app.js, then the terminal",
    good: lines('Clementine.createApp({ /* ... */ sync: false });', '', './build.sh apps/my-app --shake') },
  { cat: "build", title: "Make the file smaller",
    text: "Four switches: leave out unused modules, keep only some palettes, keep only some sync lockers, and strip comments.",
    file: "the terminal",
    good: lines('./build.sh apps/my-app --shake', './build.sh apps/my-app --palettes clementine,mint', './build.sh apps/my-app --only-sync gist', './build.sh apps/my-app --min') },
  { cat: "build", title: "Keep the file name",
    text: "Crate is the phone app that holds your apps. When you import a file into Crate, the file name becomes the app's id, and so decides where its data lives. Rename the file and the app thinks it is brand new. Import it again with the same name to update. In a plain browser the id is the one written in createApp.",
    good: lines('out/snack-votes.html   -> data lives under "snack-votes"', 'out/snack-votes2.html  -> a different app, empty!') },
  { cat: "build", title: "Send it to the phone",
    text: "--zip makes a small bundle (index.html, manifest.json, icon.png) that you can import into Crate. It also makes the smaller --min file, because the bundle holds the minified one. Backups use the phone's own save window there.",
    file: "the terminal",
    good: lines('./build.sh apps/my-app --zip      # makes out/my-app.zip') },
  { cat: "build", title: "Apps that link to each other: make a bundle",
    text: "In Crate every app has its own address, so a link from one app to another goes nowhere. Pack the apps into one with bundle.sh. A bundle.json lists the apps, and a link such as href=\"other.html#part\" then opens that app inside the bundle. Each app keeps its own copy of Clementine, so the file is as big as all the apps together.",
    file: "the terminal",
    good: lines('./bundle.sh herbarium/bundle.json --zip    # makes out/herbarium.html and out/herbarium.zip') },
  { cat: "build", title: "Read the loud errors",
    text: "Clementine shouts on purpose. Open the console (F12) and read the first message. The Basics table lists the first two below. The third one appears when render names a frame that body.html does not have.",
    good: lines('Unknown action "snack.vot"   -> typo in data-action', 'state was modified during render -> move it into an action', 'render: no element with data-region="x" in body.html -> add <div data-region="x"></div> to body.html') }
];

herbariumApp({
  guide: 7,

  state: { tipcat: "all" },
  persist: { ephemeral: ["tipcat"] },

  render: {
    tips({ state, html }) {
      const cat = state.tipcat, list = TIPS.filter((t) => cat === "all" || t.cat === cat);
      return html`<div class="cl-chips" role="group" aria-label="Tip topic">
          ${TIP_CATS.map(([k, label]) => html`<button type="button" class="cl-chip" data-action="kid.tipcat" data-name="${k}" aria-pressed="${String(k === cat)}">${label}</button>`)}
        </div>
        ${list.map((t) => html`<section class="cl-card"><div class="cl-card-body kid-prose">
          <h3>${t.title}</h3>
          <p>${t.text}</p>
          ${t.warn ? html`<div class="cl-notice is-warn">${html.raw(t.warn)}</div>` : ""}
          ${t.file ? html`<p class="kid-file">${t.file}</p>` : ""}
          ${t.bad
            ? html`<div class="tip-pair"><div><div class="kid-group-title">❌ Not this</div><pre class="kid-code">${t.bad}</pre></div><div><div class="kid-group-title">✅ This</div><pre class="kid-code">${t.good}</pre></div></div>`
            : t.good ? html`<pre class="kid-code">${t.good}</pre>` : ""}
        </div></section>`)}`;
    }
  },

  actions: {
    "kid.tipcat": ({ state, data }) => { state.tipcat = data.name; }
  }
});

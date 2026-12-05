/* Clementine Herbarium, Sync. How cloud sync works (with a simulator that calls the real Clementine.mergeById),
   the three lockers (providers), and how to keep secrets safe. It is itself a Clementine app; all its state is
   device-local ("ephemeral"). The jump bar, the welcome box and Previous/Next come from herbarium.js. */

const freshSim = () => ({
  clock: 1,
  merge: false,
  cloud: { at: 1, items: [{ id: "a", name: "Apple", votes: 0, updatedAt: 1 }, { id: "b", name: "Cookie", votes: 0, updatedAt: 1 }] },
  phone: { at: 1, items: [{ id: "a", name: "Apple", votes: 0, updatedAt: 1 }, { id: "b", name: "Cookie", votes: 0, updatedAt: 1 }] },
  laptop: { at: 1, items: [{ id: "a", name: "Apple", votes: 0, updatedAt: 1 }, { id: "b", name: "Cookie", votes: 0, updatedAt: 1 }] },
  log: [{ k: "", t: "Start: everybody has the same copy (t=1)." }]
});

// the same decision the real engine makes (core/data/sync.js, reconcile): newer wins; merge only when the locker is newer
function simSync(sim, who) {
  const dev = sim[who], cloud = sim.cloud, say = (k, t) => sim.log.push({ k, t });
  const name = who === "phone" ? "📱 Phone" : "💻 Laptop";
  if (cloud.at > dev.at) {
    if (sim.merge && dev.at > 0) {
      const merged = Clementine.mergeById({ items: Clementine.clone(dev.items) }, { items: Clementine.clone(cloud.items) }, { remoteNewer: true }).items;
      sim.clock += 1;
      dev.items = Clementine.clone(merged); dev.at = sim.clock;
      cloud.items = Clementine.clone(merged); cloud.at = sim.clock;
      say("good", `${name} synced: the locker was newer, so the two copies were MERGED item by item. Edits to different items both survive! (t=${sim.clock})`);
    } else {
      const lost = dev.items.filter((it) => { const c = cloud.items.find((x) => x.id === it.id); return !c || it.votes > c.votes; }).map((it) => it.name);
      dev.items = Clementine.clone(cloud.items); dev.at = cloud.at;
      if (lost.length) say("bad", `${name} synced: the locker was newer, so its copy REPLACED this device. 😢 Your unsynced ${lost.join(", ")} vote was overwritten.`);
      else say("good", `${name} synced: the locker was newer, so this device took its copy.`);
    }
  } else if (dev.at > cloud.at) {
    cloud.items = Clementine.clone(dev.items); cloud.at = dev.at;
    say("", `${name} synced: this device was newer, so it uploaded its copy to the locker (t=${cloud.at}).`);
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
    what: "One file (clementine-<app>.json) in a secret Gist. All you need is a token (a classic one with the gist scope).",
    steps: [
      "On github.com open Settings, then Developer settings, then Personal access tokens, then Tokens (classic), then Generate new token (classic). Give it a name and an expiry date.",
      "Tick only one box (a scope): gist. Nothing else. Then press Generate token and copy it now, because GitHub shows it only once.",
      "In your app open Settings, then Sync, and choose GitHub Gist. Paste the token. Leave Gist id empty. Tap Test connection, then Connect and sync.",
      "Clementine creates a secret Gist and remembers its id.",
      "On your other devices choose GitHub Gist too. Paste the same token and fill in the Gist id. It is the last part of the Gist's web address."
    ],
    holds: () => SAMPLE_DOC(),
    holdsNote: "A JSON file: who wrote it, when (updatedAt) and your data (state).",
    conflict: "Mostly noticed. A Gist keeps a version history. Just before uploading, Clementine reads the version again. If it moved, Clementine reconciles once (a second clash shows as an error). A Gist cannot refuse an old upload, so this is a re-read check, not an atomic lock. A tiny gap remains.",
    watch: ["A secret Gist is unlisted, not encrypted.", "A token with an expiry date stops working on that day. Test connection tells you.", "A classic gist token can reach all of your Gists, so use it only for this. GitHub documents the gist scope for the Gist API; its docs list only a write level for fine-grained Gists, so this guide uses the classic token."]
  },
  github: {
    emoji: "📁", name: "GitHub repository file", badge: "free history",
    what: "One JSON file inside a repository you own. Every sync is a commit, so you get a history of your data for free.",
    steps: [
      "Create a repository, ideally a private one.",
      "Make a fine-grained token (a token limited to chosen repositories): Settings, Developer settings, Personal access tokens, Fine-grained tokens, Generate new token. Under Repository access pick Only select repositories and choose that one. Under Repository permissions set Contents to Read and write. Add an expiry date.",
      "In your app open Settings, then Sync, and choose GitHub repository file.",
      "Fill in the owner, the repository name and the token. You can also set the path (default clementine-<app>.json) and the branch.",
      "Tap Test connection first, then connect. The file is created on the first sync."
    ],
    holds: () => SAMPLE_DOC(),
    holdsNote: "The same JSON, saved as a commit named \"Clementine sync: <app>\".",
    conflict: "Noticed, and it is atomic. GitHub refuses an upload that is based on an old version of the file (its sha). Clementine then reads the file again and reconciles once.",
    watch: ["A 404 error can mean a wrong repository name, or a token that cannot see it.", "Many uploads mean many commits. That is the price of the history.", "Use a private repository. In a public repository anyone on the internet can read your data."]
  },
  gsheets: {
    emoji: "📊", name: "Google Sheets", badge: "you may already have it",
    what: "A tiny Google Apps Script web app that stores your data in a spreadsheet. You paste the script once.",
    steps: [
      "Create a Google Sheet. Open Extensions, then Apps Script.",
      "Paste the whole file docs/sync-gsheets-Code.gs.",
      "Open Project Settings, then Script properties. Add TOKEN with a long random secret that you invent (a long random string, never your real password).",
      "Choose Deploy, then New deployment, type Web app. Set Execute as: Me and Who has access: Anyone. Copy the address that ends in /exec. (Execute as Me means the script runs with the power of your Google account. Anyone means the address is public, so the address AND the secret are the only locks.)",
      "In your app open Settings, then Sync, and choose Google Sheets. Paste the address and the same secret."
    ],
    holds: () => [
      "Sheet \"ClementineData\"",
      "  A1:  1764400000000        <- updatedAt",
      "  A2:  {\"snacks\":[{\"id\":\"snack-1\",\"name\":\"Cookie\",\"votes\":5}]}",
      "  A3:  (more rows only if the data is big:",
      "        each row holds up to 40,000 characters)"
    ].join("\n"),
    holdsNote: "The JSON text lives in the sheet, chopped into rows because one cell can only hold 50,000 characters.",
    conflict: "NOT noticed. Sheets never reports a clash: the last write wins. If that matters, use merge with item timestamps.",
    watch: [
      "After you edit the script, choose Deploy, Manage deployments, Edit, New version. Otherwise the old code keeps running.",
      "\"Anyone\" only means anyone who knows the address AND the secret. To change the secret, edit the TOKEN script property, deploy a new version, and paste the new secret into your apps.",
      "Test connection may add an empty ClementineData tab to your sheet. It adds no data.",
      "Use one script (or at least one sheet) for each app.",
      "If you see \"Apps Script returned a web page\", deploy it as a Web app with access Anyone and use the /exec address."
    ],
    extra: "Why does the app send plain text? A browser first asks a website \"may I?\" before it sends data there. Google's script cannot answer that question, and plain text skips it."
  }
};

herbariumApp({
  guide: 6,

  state: {
    sim: freshSim(),
    provider: "gist"
  },
  persist: { ephemeral: ["sim", "provider"] },

  render: {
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
          <div class="sim-col sim-cloud"><h4>☁️ Locker <span class="cl-badge cl-badge-primary">t=${s.cloud.at}</span></h4>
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
        <p class="cl-muted"><b>Fresh install</b> pretends the laptop is brand new, with only sample data (<code>t=0</code>). Sync it and see that it takes the locker's copy. After its first edit it counts as a normal, newer device again.</p>
      </div>`;
    },

    providers({ state, html }) {
      const key = state.provider, p = PROVIDERS[key];
      return html`<div class="cl-stack">
        <div class="cl-chips" role="group" aria-label="Locker">
          ${Object.keys(PROVIDERS).map((k) => html`<button type="button" class="cl-chip" data-action="kid.provider" data-name="${k}" aria-pressed="${String(k === key)}">${PROVIDERS[k].emoji} ${PROVIDERS[k].name}</button>`)}
        </div>
        <div class="cl-card"><div class="cl-card-head"><h3>${p.emoji} ${p.name}</h3><span class="cl-badge cl-badge-ok">${p.badge}</span></div>
          <div class="cl-card-body kid-prose">
            <p>${p.what}</p>
            <h3>Set it up</h3>
            <ol>${p.steps.map((s) => html`<li>${s}</li>`)}</ol>
            ${key !== "gsheets" ? html`<p class="cl-muted">If GitHub's screens look different, search for "create a personal access token" or read <a href="https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens" target="_blank" rel="noopener">GitHub's own guide</a>.</p>` : ""}
            <h3>What the locker holds</h3>
            <pre class="kid-code">${p.holds()}</pre>
            <p class="cl-muted">${p.holdsNote}</p>
            ${p.extra ? html`<p class="cl-muted">${p.extra}</p>` : ""}
            <div class="cl-notice"><b>If two devices write at once.</b> ${p.conflict}</div>
            <div class="cl-notice is-warn"><b>⚠️ Careful.</b><ul>${p.watch.map((w) => html`<li>${w}</li>`)}</ul></div>
          </div></div>
        <div class="kid-table"><table>
          <thead><tr><th></th><th>Gist</th><th>GitHub file</th><th>Google Sheets</th></tr></thead>
          <tbody>
            <tr><td><b>You need</b></td><td>a classic token (gist scope)</td><td>a repository + a fine-grained token</td><td>a sheet + a script + a secret</td></tr>
            <tr><td><b>Notices clashes</b></td><td>mostly</td><td>yes (atomic)</td><td>no (last write wins)</td></tr>
            <tr><td><b>Free history</b></td><td>a little (Gist versions)</td><td>yes (commits)</td><td>no</td></tr>
          </tbody>
        </table></div>
      </div>`;
    }
  },

  actions: {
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

    "kid.provider": ({ state, data }) => { state.provider = data.name; }
  }
});

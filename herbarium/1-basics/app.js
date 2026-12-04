/* Clementine Herbarium, Basics. The prose and the diagrams are static (body.html). The one live part is the
   playground in chapter 2: a REAL Clementine app (Snack Votes, as built in chapter 6) started inside #pg-root with the
   shared herbariumEmbed(), which keeps it out of the way of the guide. */

/* Snack Votes with a state box and a four-step log next to the screen. `guide` is the app of this page. */
function playgroundOptions() {
  const log = { taps: 0, lines: [] };      // what the log region shows. It is not part of the notebook.
  let drawn = "";                          // the notebook as the artist last saw it

  // wrap an action: step 1 is the tap, step 2 is the action. Steps 3 and 4 are added by the artist below.
  const logged = (name, fn) => (ctx) => {
    log.taps += 1;
    log.lines = [{ text: "You tapped: ", code: 'data-action="' + name + '"' }];
    const changed = fn(ctx) !== false;
    log.lines.push(changed ? { text: "The action runs and writes in the notebook: ", code: name } : { text: "The action finds nothing to change, so nothing is redrawn: ", code: name });
    // when nothing was written there is no redraw, so ask for one to show the log
    queueMicrotask(() => { if (ctx.app.started) ctx.app.render(); });
  };

  return {
    id: "herbarium-1-playground",
    name: "Snack Votes playground",
    body: [
      '<div class="pg-grid">',
      '  <div class="pg-panel">',
      '    <b class="pg-title">📓 state (the notebook)</b>',
      '    <pre class="pg-state" data-region="state" aria-label="The notebook as text"></pre>',
      '    <b class="pg-title">👀 what just happened</b>',
      '    <div class="pg-log" data-region="log" aria-live="polite"></div>',
      '  </div>',
      '  <div class="pg-panel">',
      '    <b class="pg-title">📱 the screen</b>',
      '    <form class="cl-row cl-mt" data-action="snack.add">',
      '      <div class="cl-field cl-grow"><label class="cl-sr-only" for="pg-snack-name">Snack</label>',
      '      <input id="pg-snack-name" name="name" placeholder="Add a snack..." required autocomplete="off"></div>',
      '      <button class="cl-btn cl-btn-primary" type="submit">Add</button>',
      '    </form>',
      '    <div data-region="main" class="cl-mt"></div>',
      '  </div>',
      '</div>'
    ].join("\n"),
    state: { snacks: [{ id: "snack-1", name: "Apple", votes: 3 }, { id: "snack-2", name: "Cookie", votes: 5 }] },
    render: {
      main({ state, html }) {
        // step 3 and 4 of the log: the notebook changed since the last picture, so a new picture is drawn
        const now = JSON.stringify(state.snacks);
        if (log.taps && now !== drawn && log.lines.length === 2) {
          log.lines.push({ text: "The artist draws a new picture: ", code: "render" });
          log.lines.push({ text: "Done: the screen matches the notebook again. Tap something else!" });
        }
        drawn = now;
        if (!state.snacks.length) return html`<div class="cl-empty">No snacks yet. Add one!</div>`;
        const sorted = [...state.snacks].sort((a, b) => b.votes - a.votes);
        return html`<ul class="cl-list">${sorted.map((s) => html`
          <li class="cl-item"><span class="cl-item-title cl-grow">${s.name}</span>
            <span class="cl-badge cl-badge-primary">${s.votes} votes</span>
            <button type="button" class="cl-btn cl-btn-sm" data-action="snack.vote" data-id="${s.id}">+1</button>
            <button type="button" class="cl-btn cl-btn-sm cl-btn-danger" data-action="snack.remove" data-id="${s.id}" aria-label="Remove ${s.name}">Remove</button></li>`)}</ul>`;
      },
      state({ state, html }) { return html`${JSON.stringify(state, null, 1)}`; },        // through html, so a snack named <b>x</b> stays text
      log({ html }) {
        if (!log.taps) return html`<p class="cl-muted">Tap something on the screen and I will tell you what happens.</p>`;
        return html`<p class="cl-muted">Tap number ${log.taps}</p>
          <ol>${log.lines.map((l, i) => html`<li class="${i === log.lines.length - 1 ? "now" : ""}" style="--i:${i}">${l.text}${l.code ? html`<code>${l.code}</code>` : ""}</li>`)}</ol>`;
      }
    },
    actions: {
      "snack.add": logged("snack.add", ({ state, form, formEl }) => {
        const name = form.name.trim();
        if (!name) return false;
        state.snacks.push({ id: Clementine.uid("snack"), name, votes: 0 });
        formEl.reset();
      }),
      "snack.vote": logged("snack.vote", ({ state, id }) => {
        const snack = state.snacks.find((s) => s.id === id);
        if (!snack) return false;
        snack.votes += 1;
      }),
      "snack.remove": logged("snack.remove", ({ state, id }) => { state.snacks = state.snacks.filter((s) => s.id !== id); })
    }
  };
}

/* Start the playground inside #pg-root of the running guide. */
function startPlayground(guide) {
  const pg = herbariumEmbed(guide, "#pg-root", playgroundOptions());
  guide.playground = pg;
  return pg;
}

/* The backpack lab of chapter 5: two panels that fold, one action, and a window on what the action received.
   `seen` is the last backpack. It is NOT in the notebook: it only lives during a tap, so the lab keeps it outside. */
const LAB_PANELS = [["vitals", "Vitals", "Pulse 62, temperature 36.6."], ["labs", "Labs", "Everything looks normal."]];

function tagLabOptions() {
  const seen = { data: null };
  return {
    id: "herbarium-1-tag-lab",
    name: "Backpack lab",
    state: { ui: { collapsed: { vitals: false, labs: true } } },
    body: [
      '<div class="pg-grid">',
      '  <div class="pg-panel">',
      '    <b class="pg-title">🖥️ the page</b>',
      '    <div data-region="panels"></div>',
      '  </div>',
      '  <div class="pg-panel">',
      '    <b class="pg-title">🎒 data (the backpack the action got)</b>',
      '    <pre class="pg-state" data-region="backpack" aria-label="The backpack as text"></pre>',
      '    <b class="pg-title">📓 state.ui (the notebook)</b>',
      '    <pre class="pg-state" data-region="notes" aria-label="The notebook as text"></pre>',
      '  </div>',
      '</div>'
    ].join("\n"),
    render: {
      panels({ state, html }) {
        return html`<div class="cl-stack">${LAB_PANELS.map(([name, title, text]) => {
          const open = !state.ui.collapsed[name];
          return html`<div class="cl-card"><div class="cl-card-body">
            <button type="button" class="cl-btn cl-btn-sm" data-action="panel.toggle" data-panel="${name}" aria-expanded="${String(open)}">${open ? "▾" : "▸"} ${title}</button>
            ${open ? html`<p class="cl-muted">${text}</p>` : ""}
          </div></div>`;
        })}</div>`;
      },
      backpack({ html }) { return html`${seen.data ? JSON.stringify(seen.data, null, 1) : "Tap a panel button."}`; },
      notes({ state, html }) { return html`${JSON.stringify(state.ui, null, 1)}`; }
    },
    actions: {
      "panel.toggle": ({ state, data }) => {
        seen.data = Object.assign({}, data);
        state.ui.collapsed[data.panel] = !state.ui.collapsed[data.panel];
      }
    }
  };
}

herbariumApp({
  guide: 1,
  state: {},
  render: {},
  onStart(app) {
    startPlayground(app);
    herbariumEmbed(app, "#tag-root", tagLabOptions());
  }
});

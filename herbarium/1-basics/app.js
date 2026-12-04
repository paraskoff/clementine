/* Clementine Herbarium, guide 1: Basics. The prose and the diagrams are static (body.html). The one live part is the
   playground in chapter 2: a REAL Clementine app (Snack Votes, as built in chapter 5) started inside #pg-root with the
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
      state({ state }) { return JSON.stringify(state, null, 1); },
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

herbariumApp({
  guide: 1,
  state: {},
  render: {},
  onStart(app) { startPlayground(app); }
});

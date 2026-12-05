/* Clementine Herbarium, Bigger apps. The prose and diagrams are static (body.html). Two live parts:
   the pop-up buttons of chapter 3 (toast, confirm, alert, pop-up) and "Tiny Chores" in chapter 9: a small REAL
   Clementine app with three frames, a pop-up form, a notebook page that stays on this device and a data-confirm
   button. The shared herbariumEmbed() keeps Tiny Chores out of the way of the guide. */

function choresOptions() {
  return {
    id: "herbarium-3-chores",
    name: "Tiny Chores",
    persist: { ephemeral: ["ui"] },        // "ui" stays on this device
    body: [
      '<div class="cl-stack">',
      '  <div><p class="d3-tag">frame <code>summary</code>: drawn <b data-count="summary">1</b> times</p><div data-region="summary"></div></div>',
      '  <div><p class="d3-tag">frame <code>controls</code>: drawn <b data-count="controls">1</b> times</p><div data-region="controls"></div></div>',
      '  <div><p class="d3-tag">frame <code>list</code>: drawn <b data-count="list">1</b> times</p><div data-region="list"></div></div>',
      '</div>',
      // the pop-up form is static: it is outside every frame, so no artist ever redraws it
      '<div class="cl-backdrop" id="chore-modal" aria-hidden="true">',
      '  <section class="cl-modal" role="dialog" aria-modal="true" aria-labelledby="chore-modal-title">',
      '    <form id="chore-form" data-action="chore.save">',
      '      <header class="cl-modal-head"><h2 id="chore-modal-title">New chore</h2>',
      '        <button type="button" class="cl-btn cl-btn-ghost cl-btn-icon" data-action="modal.close" aria-label="Close">×</button></header>',
      '      <div class="cl-modal-body">',
      '        <input type="hidden" name="id">',
      '        <div class="cl-field"><label for="chore-name">Chore</label>',
      '        <input id="chore-name" name="name" required autocomplete="off" placeholder="e.g. Water the plants"></div>',
      '      </div>',
      '      <footer class="cl-modal-foot">',
      '        <button type="button" class="cl-btn" data-action="modal.close">Cancel</button>',
      '        <button type="submit" class="cl-btn cl-btn-primary">Save chore</button></footer>',
      '    </form>',
      '  </section>',
      '</div>'
    ].join("\n"),
    state: {
      chores: [{ id: "c1", name: "Water the plants", done: false }, { id: "c2", name: "Feed the fish", done: true }],
      ui: { showDone: true }
    },
    render: {
      summary({ state, html }) {
        const done = state.chores.filter((c) => c.done).length;
        return html`<div class="cl-notice">${done} of ${state.chores.length} chores done</div>`;
      },
      controls({ state, html }) {
        return html`<div class="cl-row cl-between">
          <button type="button" class="cl-btn cl-btn-primary" data-action="chore.new">+ Chore</button>
          <label class="cl-check"><input type="checkbox" data-action="done.toggle" ${state.ui.showDone ? "checked" : ""}> <span>Show finished</span></label>
        </div>`;
      },
      list({ state, html }) {
        const shown = state.chores.filter((c) => state.ui.showDone || !c.done);
        if (!shown.length) return html`<div class="cl-empty">Nothing to show.</div>`;
        return html`<ul class="cl-list">${shown.map((c) => html`
          <li class="cl-item${c.done ? " is-done" : ""}">
            <label class="cl-check cl-grow"><input type="checkbox" data-action="chore.toggle" data-id="${c.id}" ${c.done ? "checked" : ""}> <span>${c.name}</span></label>
            <button type="button" class="cl-btn cl-btn-sm" data-action="chore.edit" data-id="${c.id}">Edit</button>
            <button type="button" class="cl-btn cl-btn-sm cl-btn-danger" data-action="chore.delete" data-id="${c.id}"
                    data-confirm="Delete “${c.name}”?" data-danger aria-label="Delete ${c.name}">Delete</button>
          </li>`)}</ul>`;
      }
    },
    actions: {
      "chore.new": ({ app }) => {
        Clementine.forms.fill(app.$("#chore-form"), { id: "", name: "" });
        app.$("#chore-modal-title").textContent = "New chore";
        app.modal.open("chore-modal");
      },
      "chore.edit": ({ app, state, id }) => {
        const c = state.chores.find((x) => x.id === id);
        if (!c) return;
        Clementine.forms.fill(app.$("#chore-form"), { id: c.id, name: c.name });      // copy into the form; the notebook is not touched yet
        app.$("#chore-modal-title").textContent = "Edit chore";
        app.modal.open("chore-modal");
      },
      "chore.save": ({ app, state, form, toast }) => {
        const name = form.name.trim();
        if (!name) return toast("Give the chore a name", { tone: "danger" });
        const existing = form.id && state.chores.find((c) => c.id === form.id);
        if (existing) existing.name = name;
        else state.chores.push({ id: Clementine.uid("chore"), name, done: false });
        app.modal.close("chore-modal");
        toast(existing ? "Chore updated" : "Chore added");
      },
      "chore.toggle": ({ state, id }) => { const c = state.chores.find((x) => x.id === id); if (c) c.done = !c.done; },
      "chore.delete": ({ state, id }) => { state.chores = state.chores.filter((c) => c.id !== id); },   // data-confirm already asked
      "done.toggle": ({ state, value }) => { state.ui.showDone = !!value; }
    }
  };
}

/* Start the demo inside #chores-root of the running guide, and count how often each frame is redrawn. */
function startChores(guide) {
  const pg = herbariumEmbed(guide, "#chores-root", choresOptions(), (app) => {
    // a MutationObserver sees real redraws: patch() does not touch a frame whose picture did not change
    const counts = { summary: 1, controls: 1, list: 1 };
    const observers = Object.keys(counts).map((name) => {
      const frame = app.$('[data-region="' + name + '"]'), label = app.$('[data-count="' + name + '"]');
      const ob = new MutationObserver(() => { counts[name] += 1; label.textContent = String(counts[name]); label.classList.remove("d3-flash"); void label.offsetWidth; label.classList.add("d3-flash"); });
      ob.observe(frame, { childList: true, subtree: true });
      return ob;
    });
    app.repaints = counts;       // kept under this name: the tests read it
    return () => observers.forEach((ob) => ob.disconnect());
  });
  guide.chores = pg;
  return pg;
}

herbariumApp({
  guide: 3,
  state: {},
  render: {
    // the pop-up buttons of chapter 3. The pop-up itself (#demo-modal) is in body.html, outside every frame.
    popdemo({ html }) {
      return html`<div class="kid-demo"><div class="cl-row">
        <button type="button" class="cl-btn" data-action="kid.toast">Toast</button>
        <button type="button" class="cl-btn" data-action="kid.toast.bad">Red toast</button>
        <button type="button" class="cl-btn" data-action="kid.confirm">Ask</button>
        <button type="button" class="cl-btn cl-btn-danger" data-action="kid.confirm.danger">Ask (danger)</button>
        <button type="button" class="cl-btn" data-action="kid.alert">Tell</button>
        <button type="button" class="cl-btn cl-btn-primary" data-action="kid.modal">Open pop-up</button>
      </div></div>`;
    }
  },
  actions: {
    "kid.toast": ({ toast }) => { toast("Saved. This is a toast."); },
    "kid.toast.bad": ({ toast }) => { toast("Something went wrong.", { tone: "danger" }); },
    "kid.confirm": async ({ confirm, toast }) => { toast((await confirm("Apply this change?")) ? "Confirmed" : "Cancelled"); },
    // the same shape as the "snack.clear" action in the guide
    "kid.confirm.danger": async ({ confirm, toast }) => {
      if (!(await confirm("This cannot be undone.", { danger: true }))) return;
      toast("Deleted (not really: this is only a demo)");
    },
    "kid.alert": () => Clementine.alert("Just so you know."),
    "kid.modal": ({ app }) => { app.modal.open("demo-modal"); },
    // only runs after you say yes to the question: data-confirm on the button asks, this action just deletes
    "kid.deleted": ({ toast }) => { toast("Deleted (not really: this is only a demo)"); }
  },
  onStart(app) { startChores(app); }
});

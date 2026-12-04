/* Actions: a button's job. Named thing.verb, so you can scan them. Only actions write to the notebook. */

// fills the static pop-up form. The notebook is not touched.
function openChoreForm(app, chore) {
  Clementine.forms.fill(app.$("#chore-form"), { id: chore ? chore.id : "", name: chore ? chore.name : "" });
  app.$("#chore-modal-title").textContent = chore ? "Edit chore" : "New chore";
  app.modal.open("chore-modal");
}

const choreActions = {
  "chore.new": ({ app }) => openChoreForm(app, null),
  "chore.edit": ({ app, state, id }) => {
    const chore = findChore(state.chores, id);
    if (chore) openChoreForm(app, chore);
  },
  "chore.save": ({ app, state, form, toast }) => {
    const name = cleanName(form.name);
    if (!name) return toast("Give the chore a name", { tone: "danger" });
    const existing = form.id && findChore(state.chores, form.id);
    if (existing) existing.name = name;
    else state.chores.push(makeChore(name));
    app.modal.close("chore-modal");
    toast(existing ? "Chore updated" : "Chore added");
  },
  "chore.toggle": ({ state, id }) => {
    const chore = findChore(state.chores, id);
    if (chore) chore.done = !chore.done;
  },
  "chore.delete": ({ state, id }) => { state.chores = state.chores.filter((c) => c.id !== id); },   // data-confirm already asked
  "chore.clearDone": ({ state }) => { state.chores = state.chores.filter((c) => !c.done); }
};

const uiActions = {
  "finished.toggle": ({ state, value }) => { state.ui.showDone = !!value; }
};

/* Chores. Read the files in this order (see manifest.json): helpers, components, actions, then this one.
   There are no modules: a file can only use what the files before it made. So createApp comes last. */

Clementine.createApp({
  id: "chores",
  name: "Chores",

  // the notebook: { chores: [{ id, name, done }], ui: { showDone } }
  state: { chores: [], ui: freshUi() },
  persist: { ephemeral: ["ui"] },                       // "ui" stays on this device

  seed() {
    return { chores: [makeChore("Water the plants"), makeChore("Feed the fish")], ui: freshUi() };
  },

  render: {
    summary({ state, html }) { return summaryBox(state.chores, html); },
    controls({ state, html }) { return controlsBar(state.ui.showDone, countDone(state.chores) > 0, html); },
    list({ state, html }) { return choreList(visibleChores(state.chores, state.ui.showDone), html); }
  },

  actions: Object.assign({}, choreActions, uiActions)
});

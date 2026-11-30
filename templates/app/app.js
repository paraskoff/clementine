// Your app: state in, HTML out, actions change state. Everything else (saving, theme, backup,
// sync, settings, modals, toasts) is provided by Clementine. See docs/DEVELOPER_GUIDE.md.
Clementine.createApp({
  id: "__ID__",                       // must match "id" in manifest.json
  name: "__NAME__",
  state: { todos: [] },

  // render() is a pure function of state. It runs again after every state change.
  render({ state, html }) {
    if (!state.todos.length) return html`<div class="cl-empty">Nothing to do. Enjoy!</div>`;
    return html`<ul class="cl-list">
      ${state.todos.map((t) => html`
        <li class="cl-item${t.done ? " is-done" : ""}">
          <label class="cl-check cl-grow">
            <input type="checkbox" data-action="todo.toggle" data-id="${t.id}" ${t.done ? "checked" : ""}>
            <span class="cl-item-title">${t.text}</span>
          </label>
          <button type="button" class="cl-btn cl-btn-sm cl-btn-danger" data-action="todo.remove" data-id="${t.id}"
            aria-label="Remove ${t.text}">Remove</button>
        </li>`)}
    </ul>`;
  },

  // Actions are wired from markup: <button data-action="todo.remove" data-id="42">
  actions: {
    "todo.add": ({ state, form, formEl }) => {
      const text = form.text.trim();
      if (!text) return;
      state.todos.unshift({ id: Clementine.uid("todo"), text, done: false });
      formEl.reset();
    },
    "todo.toggle": ({ state, id }) => {
      const t = state.todos.find((x) => x.id === id);
      if (t) t.done = !t.done;
    },
    "todo.remove": ({ state, id }) => {
      state.todos = state.todos.filter((x) => x.id !== id);
    }
  }
});

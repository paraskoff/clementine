// Your app, ready for more languages. The words are in locales/en.json; t("key") looks them up.
//
// To add a language, for example Bulgarian:
//   1. copy locales/en.json to locales/bg.json and translate the words (keep the keys; change "label" to "Български")
//   2. in manifest.json, write  "locales": ["bg"]  inside "i18n"
//   3. build again. Settings now has a Language box, and Clementine's own words (Settings, Backup...) come translated.
// See "Localization" in docs/DEVELOPER_GUIDE.md (plural forms, numbers, dates, build options).
Clementine.createApp({
  id: "__ID__",                       // must match "id" in manifest.json
  name: "__NAME__",
  state: { todos: [] },

  shell: { title: ({ t }) => t("app.title") },

  render: {
    // The form is drawn here, not in body.html, so its words can change language.
    form({ html, t }) {
      return html`<form class="cl-row" data-action="todo.add">
        <div class="cl-field cl-grow">
          <label class="cl-sr-only" for="todo-text">${t("form.label")}</label>
          <input id="todo-text" name="text" placeholder="${t("form.placeholder")}" required autocomplete="off">
        </div>
        <button class="cl-btn cl-btn-primary" type="submit">${t("form.add")}</button>
      </form>`;
    },

    main({ state, html, t }) {
      if (!state.todos.length) return html`<div class="cl-empty">${t("list.empty")}</div>`;
      const left = state.todos.filter((x) => !x.done).length;
      return html`<ul class="cl-list">
        ${state.todos.map((todo) => html`
          <li class="cl-item${todo.done ? " is-done" : ""}">
            <label class="cl-check cl-grow">
              <input type="checkbox" data-action="todo.toggle" data-id="${todo.id}" ${todo.done ? "checked" : ""}>
              <span class="cl-item-title">${todo.text}</span>
            </label>
            <button type="button" class="cl-btn cl-btn-sm cl-btn-danger" data-action="todo.remove" data-id="${todo.id}"
              aria-label="${t("todo.removeNamed", { text: todo.text })}">${t("todo.remove")}</button>
          </li>`)}
      </ul>
      <p class="cl-muted cl-mt">${t("list.left", { count: left })}</p>`;
    }
  },

  actions: {
    "todo.add": ({ state, form, formEl }) => {
      const text = form.text.trim();
      if (!text) return;
      state.todos.unshift({ id: Clementine.uid("todo"), text, done: false });
      formEl.reset();
    },
    "todo.toggle": ({ state, id }) => {
      const todo = state.todos.find((x) => x.id === id);
      if (todo) todo.done = !todo.done;
    },
    "todo.remove": ({ state, id }) => {
      state.todos = state.todos.filter((x) => x.id !== id);
    }
  }
});

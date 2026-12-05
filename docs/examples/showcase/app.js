/* Reading List: the Clementine showcase.
   It uses: state + render regions, actions, a modal form with validation, confirm-on-delete,
   toasts, device-local UI state (filter/search), backup/restore, theming, sync, and a custom sync
   adapter. Read the developer guide (docs/DEVELOPER_GUIDE.md) alongside this file. */

const STATUSES = [
  { id: "want", label: "Want to read", icon: "circle" },
  { id: "reading", label: "Reading", icon: "circle-half" },
  { id: "done", label: "Finished", icon: "circle-full" }
];
const NEXT = { want: "reading", reading: "done", done: "want" };
const stars = (n) => "★".repeat(n) + "☆".repeat(5 - n);

const SAMPLES = [
  { title: "The Left Hand of Darkness", author: "Ursula K. Le Guin", status: "done", rating: 5 },
  { title: "Piranesi", author: "Susanna Clarke", status: "reading", rating: 0 },
  { title: "A Psalm for the Wild-Built", author: "Becky Chambers", status: "want", rating: 0 }
];
const makeBook = (b) => ({ id: Clementine.uid("book"), notes: "", author: "", rating: 0, status: "want", createdAt: Date.now(), updatedAt: Date.now(), ...b });

/* A custom sync adapter in ~15 lines: the "cloud" is just another localStorage key, so you can try
   sync end to end without any account. Real adapters follow exactly this shape. */
Clementine.sync.register("demo", (config) => ({
  validate: () => null,
  test: async () => "The demo cloud lives in this browser.",
  pull: async () => {
    const raw = localStorage.getItem("showcase:demo-cloud");
    return raw ? JSON.parse(raw) : null;                       // { state, updatedAt, rev }
  },
  push: async (payload) => {
    localStorage.setItem("showcase:demo-cloud", JSON.stringify({ ...payload, rev: payload.updatedAt }));
    return { rev: payload.updatedAt };
  }
}), { label: "Demo (this browser only)", help: "No account needed. Data is mirrored into another local storage key.", fields: [] });

Clementine.createApp({
  id: "showcase",
  name: "Reading List",
  theme: "clementine",
  shell: { version: "v1.0", logo: "R" },

  state: { books: [], ui: { filter: "all", query: "" } },
  persist: { key: "showcase:data", version: 1, ephemeral: ["ui"] },   // "ui" is per-device: never synced or backed up
  seed: () => ({ books: SAMPLES.map(makeBook) }),

  render: {
    controls({ state, html }) {
      const books = state.books, ui = state.ui;
      const count = (s) => books.filter((b) => b.status === s).length;
      return html`
        <div class="book-stats">
          ${STATUSES.map((s) => html`<div class="cl-card book-stat"><strong>${count(s.id)}</strong><span class="cl-muted">${s.label}</span></div>`)}
        </div>
        <div class="cl-row cl-mt">
          <div class="cl-field cl-grow">
            <label class="cl-sr-only" for="q">Search</label>
            <input id="q" type="search" placeholder="Search title or author" value="${ui.query}" data-action="search" autocomplete="off">
          </div>
          <button type="button" class="cl-btn cl-btn-primary" data-action="book.new">${Clementine.icon("plus")} Add book</button>
        </div>
        <div class="cl-chips cl-mt" role="group" aria-label="Filter by status">
          ${[{ id: "all", label: "All" }, ...STATUSES].map((s) => html`<button type="button" class="cl-chip" data-action="filter.set" data-filter="${s.id}" aria-pressed="${String(ui.filter === s.id)}">${s.label}</button>`)}
        </div>`;
    },

    list({ state, html }) {
      const q = state.ui.query.trim().toLowerCase(), f = state.ui.filter;
      const shown = state.books.filter((b) => (f === "all" || b.status === f) && (!q || (b.title + " " + b.author).toLowerCase().includes(q)));
      if (!shown.length) {
        return html`<div class="cl-empty">${state.books.length ? "No books match your filter." : "Your list is empty. Add your first book."}</div>`;
      }
      return html`<ul class="cl-list">
        ${shown.map((b) => {
          const st = STATUSES.find((s) => s.id === b.status);
          return html`<li class="cl-item${b.status === "done" ? " is-done" : ""}">
            <button type="button" class="cl-btn cl-btn-icon cl-btn-sm book-status" data-action="book.cycle" data-id="${b.id}"
              aria-label="${st.label}. Tap to change status" title="${st.label}">${Clementine.icon(st.icon)}</button>
            <div class="cl-item-main">
              <div class="cl-item-title">${b.title}</div>
              <div class="cl-item-meta">${b.author || "Unknown author"}${b.rating ? html` · <span class="book-stars" aria-label="${b.rating} of 5 stars">${stars(b.rating)}</span>` : ""}</div>
              ${b.notes ? html`<div class="cl-item-meta">${b.notes}</div>` : ""}
            </div>
            <button type="button" class="cl-btn cl-btn-sm" data-action="book.edit" data-id="${b.id}">Edit</button>
            <button type="button" class="cl-btn cl-btn-sm cl-btn-danger" data-action="book.delete" data-id="${b.id}"
              data-confirm="Delete “${b.title}”?" data-danger aria-label="Delete ${b.title}">Delete</button>
          </li>`;
        })}
      </ul>`;
    }
  },

  actions: {
    "filter.set": ({ state, data }) => { state.ui.filter = data.filter; },
    "search": ({ state, value }) => { state.ui.query = value; },

    "book.new": ({ app }) => {
      const form = app.$("#book-form");
      Clementine.forms.fill(form, { id: "", title: "", author: "", status: "want", rating: "0", notes: "" });
      app.$("#book-modal-title").textContent = "Add book";
      app.modal.open("book-modal");
    },

    "book.edit": ({ app, state, id }) => {
      const book = state.books.find((b) => b.id === id);
      if (!book) return;
      Clementine.forms.fill(app.$("#book-form"), { ...book, rating: String(book.rating) });
      app.$("#book-modal-title").textContent = "Edit book";
      app.modal.open("book-modal");
    },

    "book.save": ({ app, state, form, formEl, toast }) => {
      if (!Clementine.forms.validate(formEl).ok) return;            // shows the messages, keeps the modal open
      const values = { title: form.title.trim(), author: form.author.trim(), status: form.status, rating: Number(form.rating) || 0, notes: form.notes.trim(), updatedAt: Date.now() };
      const existing = form.id && state.books.find((b) => b.id === form.id);
      if (existing) Object.assign(existing, values);
      else state.books.unshift(makeBook(values));
      app.modal.close("book-modal");
      toast(existing ? "Book updated" : "Book added");
    },

    "book.cycle": ({ state, id }) => {
      const book = state.books.find((b) => b.id === id);
      if (book) { book.status = NEXT[book.status]; book.updatedAt = Date.now(); }
    },

    "book.delete": ({ state, id, toast }) => {                       // data-confirm already asked
      const i = state.books.findIndex((b) => b.id === id);
      if (i >= 0) { state.books.splice(i, 1); toast("Book deleted"); }
    },

    "sample.load": ({ state, toast }) => { state.books.push(...SAMPLES.map(makeBook)); toast("Sample books added"); }
  },

  // Extra block shown at the top of the Settings dialog.
  settings: ({ state, html }) => html`
    <p class="cl-muted">${state.books.length} ${state.books.length === 1 ? "book" : "books"} on your list.</p>
    <button type="button" class="cl-btn cl-mt" data-action="sample.load">Add sample books</button>`
});

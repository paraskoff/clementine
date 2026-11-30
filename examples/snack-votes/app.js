Clementine.createApp({
  id: "snack-votes",       // same as in manifest.json
  name: "Snack Votes",
  state: { snacks: [] },   // the notebook starts with an empty list

  render({ state, html }) {
    // nothing in the list? show a friendly message
    if (!state.snacks.length) {
      return html`<div class="cl-empty">No snacks yet. Add one!</div>`;
    }

    // most votes first. [...x] makes a COPY, so we do not
    // reorder the notebook itself (the artist only looks!)
    const sorted = [...state.snacks].sort((a, b) => b.votes - a.votes);

    return html`<ul class="cl-list">
      ${sorted.map((s) => html`
        <li class="cl-item">
          <span class="cl-item-title cl-grow">${s.name}</span>
          <span class="cl-badge cl-badge-primary">${s.votes} votes</span>
          <button type="button" class="cl-btn cl-btn-sm"
                  data-action="snack.vote" data-id="${s.id}">+1</button>
          <button type="button" class="cl-btn cl-btn-sm cl-btn-danger"
                  data-action="snack.remove" data-id="${s.id}"
                  aria-label="Remove ${s.name}">Remove</button>
        </li>`)}
    </ul>`;
  },
  actions: {
    // the form was submitted
    "snack.add": ({ state, form, formEl }) => {
      const name = form.name.trim();     // trim() chops off extra spaces
      if (!name) return;                 // only spaces? do nothing
      state.snacks.push({
        id: Clementine.uid("snack"),     // a brand-new unique id
        name,
        votes: 0
      });
      formEl.reset();                    // empty the text box
    },

    // the +1 button. "id" is the data-id we wrote on it
    "snack.vote": ({ state, id }) => {
      const snack = state.snacks.find((s) => s.id === id);
      if (snack) snack.votes += 1;
    },

    // the Remove button: keep every snack EXCEPT this one
    "snack.remove": ({ state, id }) => {
      state.snacks = state.snacks.filter((s) => s.id !== id);
    }
  }
});

/* Actions for the plain-text task importer. The parsing itself is parseImportLines in helpers.js. */

const importActions = {
  "import.open": ({ app, state }) => {
    const html = Clementine.html;
    app.$("#imp-proj").innerHTML = String(html`${state.projects.map((p) => html`<option value="${p.id}">${p.name}</option>`)}<option value="__new__">+ Create new project…</option>`);
    Clementine.forms.fill(app.$("#import-form"), { project: state.projects.length ? state.projects[0].id : "__new__", due: D.today(), newProject: "", text: "" });
    syncImportUi(app);
    app.modal.open("import-modal");
  },
  "import.change": ({ app }) => syncImportUi(app),
  "import.save": ({ app, state, form, toast }) => {
    const items = parseImportLines(form.text, form.due);
    if (!items.length) return toast("No valid tasks found", { tone: "danger" });
    let projectId = form.project;
    if (projectId === "__new__") {
      const name = form.newProject.trim() || "Imported";
      const same = state.projects.find((p) => p.name.toLowerCase() === name.toLowerCase());
      if (same) projectId = same.id;
      else { const p = makeProject(name); state.projects.push(p); projectId = p.id; }
    }
    const sigs = new Set(state.tasks.map(taskSignature));
    let added = 0, skipped = 0;
    items.forEach((it) => {
      const t = makeTask({ projectId, ...it });
      if (sigs.has(taskSignature(t))) { skipped++; return; }
      sigs.add(taskSignature(t));
      state.tasks.push(t);
      added++;
    });
    app.modal.close("import-modal");
    toast(`Imported ${added} task(s)${skipped ? ` (${skipped} duplicate skipped)` : ""}`);
  }
};

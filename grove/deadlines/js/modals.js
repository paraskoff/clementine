/* Helpers that touch the static pop-ups (modals) in body.html. They fill and show a form; the notebook is
   not changed, except that a task needs a project to live in. */

function syncRecurrenceUi(app, type) {
  app.$("#rec-opts").hidden = type === "none";
  app.$("#rec-custom-row").hidden = type !== "custom";
}

function openTaskModal(app, task, presetProjectId) {
  const state = app.state, html = Clementine.html;
  if (!state.projects.length) state.projects.push(makeProject("General"));
  app.$("#t-proj").innerHTML = String(html`${state.projects.map((p) => html`<option value="${p.id}">${p.name}</option>`)}`);
  const rec = (task && task.recurrence) || noRecurrence();
  Clementine.forms.fill(app.$("#task-form"), {
    id: task ? task.id : "",
    projectId: task ? task.projectId : (presetProjectId || state.projects[0].id),
    name: task ? task.name : "",
    description: task ? task.description || "" : "",
    deadline: task ? task.deadline : D.today(),
    recType: rec.type || "none",
    interval: rec.interval || 1,
    unit: rec.unit || "years",
    anchor: rec.anchor || "deadline"
  });
  syncRecurrenceUi(app, rec.type || "none");
  app.$("#task-modal-title").textContent = task ? "Edit Task" : "New Task";
  app.modal.open("task-modal");
}

function syncImportUi(app) {
  const html = Clementine.html, form = Clementine.formData(app.$("#import-form"));
  app.$("#imp-new-wrap").hidden = form.project !== "__new__";
  const items = parseImportLines(form.text, form.due);
  app.$("#imp-count").textContent = items.length;
  app.$("#imp-preview").innerHTML = items.length
    ? String(html`${items.slice(0, 25).map((it) => html`<li><span><strong>${it.name}</strong>${it.description ? html` — ${it.description}` : ""}</span><span>${it.deadline}</span></li>`)}`)
    : '<li class="cl-muted">Nothing to preview yet</li>';
}

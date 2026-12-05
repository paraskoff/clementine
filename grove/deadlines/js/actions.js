/* Actions for tasks and projects: a button's job. Named thing.verb. Only actions write to the notebook.
   The static pop-ups are filled by the helpers in modals.js. */

const taskActions = {
  "task.new": ({ app }) => openTaskModal(app, null, null),
  "task.newIn": ({ app, id }) => openTaskModal(app, null, id),
  "task.edit": ({ app, state, id }) => { const t = state.tasks.find((x) => x.id === id); if (t) openTaskModal(app, t, null); },
  "rec.change": ({ app, value }) => syncRecurrenceUi(app, value),

  "task.save": ({ app, state, form, formEl, toast }) => {
    if (!Clementine.forms.validate(formEl).ok) return;
    const name = form.name.trim(), description = form.description.trim();
    const candidate = { projectId: form.projectId, name, description, deadline: form.deadline };
    const custom = form.recType === "custom";
    const recurrence = form.recType === "none" ? noRecurrence() : {
      type: form.recType,
      interval: custom ? Math.max(1, parseInt(form.interval, 10) || 1) : 1,
      unit: custom ? form.unit : UNIT_OF[form.recType],
      anchor: form.anchor
    };
    if (state.tasks.some((t) => t.id !== form.id && taskSignature(t) === taskSignature(candidate))) {
      return toast("An identical task already exists in this project", { tone: "danger" });
    }
    const existing = form.id && state.tasks.find((t) => t.id === form.id);
    if (existing) Object.assign(existing, candidate, { recurrence });
    else state.tasks.push(makeTask({ ...candidate, recurrence }));
    app.modal.close("task-modal");
    toast(existing ? "Task updated" : "Task added");
  },

  "task.delete": ({ state, id, toast }) => {
    const i = state.tasks.findIndex((t) => t.id === id);
    if (i >= 0) { state.tasks.splice(i, 1); toast("Task deleted"); }
  },

  // Completing a recurring task schedules the next occurrence (from its deadline, or from today).
  "task.toggle": ({ state, id, toast }) => {
    const task = state.tasks.find((t) => t.id === id);
    if (!task) return;
    const done = !task.completed;
    task.completed = done;
    const rec = task.recurrence;
    if (!done || !rec || !rec.type || rec.type === "none") return;
    const base = rec.anchor === "completion" ? D.today() : task.deadline;
    const next = makeTask({ projectId: task.projectId, name: task.name, description: task.description, deadline: D.add(base, Math.max(1, Number(rec.interval) || 1), rec.unit || "years"), recurrence: { ...rec } });
    if (!state.tasks.some((x) => !x.completed && taskSignature(x) === taskSignature(next))) {
      state.tasks.push(next);
      toast(`Next occurrence scheduled for ${humanDate(next.deadline)}`);
    }
  },

  "task.jump": ({ app, state, id }) => {
    const task = state.tasks.find((t) => t.id === id);
    if (!task) return;
    state.ui.collapsed[task.projectId] = false;
    app.flush();
    const row = app.root.querySelector(`[data-task="${id}"]`);
    if (!row) return;
    row.scrollIntoView({ behavior: "smooth", block: "center" });
    row.classList.add("is-flash");
    setTimeout(() => row.classList.remove("is-flash"), 1200);
  }
};

const projectActions = {
  "proj.new": ({ app }) => {
    Clementine.forms.fill(app.$("#proj-form"), { id: "", name: "" });
    app.$("#proj-modal-title").textContent = "New Project";
    app.modal.open("proj-modal");
  },
  "proj.rename": ({ app, state, id }) => {
    const p = state.projects.find((x) => x.id === id);
    if (!p) return;
    Clementine.forms.fill(app.$("#proj-form"), { id: p.id, name: p.name });
    app.$("#proj-modal-title").textContent = "Rename Project";
    app.modal.open("proj-modal");
  },
  "proj.save": ({ app, state, form, formEl, toast }) => {
    if (!Clementine.forms.validate(formEl).ok) return;
    const name = form.name.trim();
    const existing = form.id && state.projects.find((p) => p.id === form.id);
    if (existing) existing.name = name;
    else state.projects.push(makeProject(name));
    app.modal.close("proj-modal");
    toast(existing ? "Project renamed" : "Project created");
  },
  "proj.delete": ({ state, id, toast }) => {                // data-confirm already asked
    state.tasks = state.tasks.filter((t) => t.projectId !== id);
    state.projects = state.projects.filter((p) => p.id !== id);
    toast("Project deleted");
  },
  "proj.toggle": ({ state, id }) => { state.ui.collapsed[id] = !state.ui.collapsed[id]; },
  "proj.expandAll": ({ state }) => state.projects.forEach((p) => { state.ui.collapsed[p.id] = false; }),
  "proj.collapseAll": ({ state }) => state.projects.forEach((p) => { state.ui.collapsed[p.id] = true; })
};

const uiActions = {
  "completed.toggle": ({ state, value }) => { state.ui.showCompleted = !!value; }
};

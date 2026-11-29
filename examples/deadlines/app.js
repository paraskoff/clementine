/* Deadlines: projects with dated, optionally recurring tasks, an "approaching deadlines" overview with batch
   rescheduling of overdue work, and a plain-text task importer.
   State:  projects + tasks (synced data); ui (device-local: collapsed projects, "show completed", overdue
   selection). Saving, theme, backup and Google Sheets sync (Settings) are provided by Clementine. */

const D = Clementine.dates;
const UNIT_OF = { daily: "days", weekly: "weeks", monthly: "months", yearly: "years" };
const noRecurrence = () => ({ type: "none", interval: 1, unit: "years", anchor: "deadline" });
const freshUi = () => ({ showCompleted: false, collapsed: {}, selected: [], batchDate: "" });

/* ---------- pure helpers ---------- */

const taskSignature = (t) => [t.projectId || "", (t.name || "").trim().toLowerCase(), (t.description || "").trim().toLowerCase(), t.deadline || ""].join("|");

function dedupeTasks(tasks) {
  const seen = new Set();
  return tasks.filter((t) => {
    if (!t || !t.name) return false;
    const sig = taskSignature(t);
    if (seen.has(sig)) return false;
    seen.add(sig);
    return true;
  });
}

/* "overdue" | "today" | "week" (next 7 days) | "later" */
function bucket(iso) {
  const n = D.diffDays(D.today(), iso);
  if (isNaN(n)) return "later";
  return n < 0 ? "overdue" : n === 0 ? "today" : n <= 7 ? "week" : "later";
}

function humanDate(iso) {
  if (!D.parse(iso)) return iso || "";
  const n = D.diffDays(D.today(), iso);
  return n === 0 ? "Today" : n === 1 ? "Tomorrow" : D.human(iso);
}

function recLabel(rec) {
  if (!rec || rec.type === "none") return "";
  const n = rec.interval || 1, u = rec.unit || "years";
  const base = n === 1 ? ({ days: "Daily", weeks: "Weekly", months: "Monthly", years: "Yearly" }[u] || "Yearly") : `Every ${n} ${u}`;
  return rec.anchor === "completion" ? `${base} · after done` : base;
}

const makeProject = (name) => ({ id: Clementine.uid("proj"), name });
const makeTask = (v) => ({ id: Clementine.uid("task"), description: "", completed: false, recurrence: noRecurrence(), ...v });

function normalizeTask(t, projectIds, fallbackId) {
  return {
    id: t.id || Clementine.uid("task"),
    projectId: projectIds.has(t.projectId) ? t.projectId : fallbackId,
    name: String(t.name || "").trim(),
    description: String(t.description || ""),
    deadline: D.parse(t.deadline) ? t.deadline : D.today(),
    completed: Boolean(t.completed),
    recurrence: t.recurrence || noRecurrence()
  };
}

/* Shared by migrate() (old single-file data and old backups) and by "merge" below. */
function normalizeState(raw) {
  const o = raw || {};
  const projects = (Array.isArray(o.projects) ? o.projects : []).filter((p) => p && p.id).map((p) => ({ id: p.id, name: String(p.name || "Untitled") }));
  if (!projects.length && Array.isArray(o.tasks) && o.tasks.length) projects.push(makeProject("General"));
  const ids = new Set(projects.map((p) => p.id));
  const tasks = dedupeTasks((Array.isArray(o.tasks) ? o.tasks : []).map((t) => normalizeTask(t || {}, ids, projects[0] && projects[0].id)));
  const ui = { ...freshUi(), ...(o.ui || {}) };
  if (!o.ui) {                                             // the old page kept these inside its synced data
    ui.showCompleted = Boolean(o.showCompleted);
    (Array.isArray(o.projects) ? o.projects : []).forEach((p) => { if (p && p.collapsed) ui.collapsed[p.id] = true; });
  }
  return { projects, tasks, ui };
}

/* One task per line: "Name | Description | YYYY-MM-DD", "Name (due: YYYY-MM-DD) - Description", or just "Name". */
function parseImportLines(raw, fallbackDue) {
  return String(raw || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((line) => {
    let name = line, description = "", deadline = fallbackDue || D.today();
    if (line.includes("|")) {
      const parts = line.split("|").map((s) => s.trim());
      name = parts[0] || "";
      description = parts[1] || "";
      if (parts[2] && D.parse(parts[2])) deadline = parts[2];
    } else {
      const m = line.match(/^(.*?)\s*\(due:\s*(\d{4}-\d{2}-\d{2})\)\s*(?:-\s*(.*))?$/i);
      if (m) {
        name = m[1].trim();
        if (D.parse(m[2])) deadline = m[2];
        description = (m[3] || "").trim();
      }
    }
    return name ? { name, description, deadline } : null;
  }).filter(Boolean);
}

const overdueTasks = (state) => state.tasks.filter((t) => !t.completed && bucket(t.deadline) === "overdue");

/* ---------- app ---------- */

Clementine.createApp({
  id: "deadlines",
  name: "Deadlines",
  shell: { version: "v1.3", logo: "D" },

  state: { projects: [], tasks: [], ui: freshUi() },

  // "ui" is per-device: never synced and never in backups.
  persist: {
    key: "deadlines_app_v1",                                 // the key the original single-file page used
    version: 1,
    ephemeral: ["ui"],
    migrate: (old) => normalizeState(old)                    // adopts the original data and old backup files
  },

  seed() {
    const p1 = makeProject("Personal & Home"), p2 = makeProject("Work & Admin"), t = D.today();
    return {
      projects: [p1, p2],
      tasks: [
        makeTask({ projectId: p1.id, name: "Renew car insurance", description: "Compare quotes before policy expires", deadline: D.addDays(t, 4),
          recurrence: { type: "yearly", interval: 1, unit: "years", anchor: "completion" } }),
        makeTask({ projectId: p1.id, name: "Pay electricity bill", description: "Monthly utility transfer", deadline: t,
          recurrence: { type: "monthly", interval: 1, unit: "months", anchor: "deadline" } }),
        makeTask({ projectId: p2.id, name: "Submit quarterly report", description: "Send summary deck to team lead", deadline: D.addDays(t, -1) })
      ]
    };
  },

  // Backup "Merge": projects are matched by name, tasks by what they say (not by id), so merging never duplicates.
  merge(local, incoming) {
    const inc = normalizeState(incoming), projects = [...(local.projects || [])], idMap = new Map();
    inc.projects.forEach((p) => {
      const same = projects.find((x) => x.name.toLowerCase() === p.name.toLowerCase());
      if (same) idMap.set(p.id, same.id);
      else { projects.push({ ...p }); idMap.set(p.id, p.id); }
    });
    const tasks = [...(local.tasks || [])], sigs = new Set(tasks.map(taskSignature));
    inc.tasks.forEach((t) => {
      const nt = { ...t, id: Clementine.uid("task"), projectId: idMap.get(t.projectId) || (projects[0] && projects[0].id) };
      if (nt.name && !sigs.has(taskSignature(nt))) { sigs.add(taskSignature(nt)); tasks.push(nt); }
    });
    return { projects, tasks };
  },

  onStart(app) {
    // Adopt settings from the original page, once: its Google Sheets sync and its light/dark choice.
    try {
      const old = JSON.parse(localStorage.getItem("deadlines_gsheet_sync_v1") || "null");
      if (old && old.url && old.token && !app.sync.configured()) {
        app.sync.configure({ provider: "gsheets", config: { url: old.url, token: old.token }, auto: old.auto !== false });
        app.sync.syncNow();
      }
      const theme = localStorage.getItem("deadlines_theme_v1");
      if ((theme === "dark" || theme === "light") && !localStorage.getItem("deadlines:clementine:theme")) app.theme.set({ mode: theme });
    } catch (e) { /* storage unavailable or unreadable: keep the defaults */ }
  },

  render: {
    /* ----- Approaching deadlines: overdue (with batch reschedule), today, this week ----- */
    summary({ state, html }) {
      const groups = { overdue: [], today: [], week: [] };
      state.tasks.filter((t) => !t.completed).forEach((t) => { const b = bucket(t.deadline); if (groups[b]) groups[b].push(t); });
      const cards = [
        { key: "overdue", title: "Overdue", tone: "over" },
        { key: "today", title: "Today", tone: "today" },
        { key: "week", title: "This Week", tone: "week" }
      ].filter((g) => groups[g.key].length);
      if (!cards.length) return "";

      const names = new Map(state.projects.map((p) => [p.id, p.name]));
      const overIds = new Set(groups.overdue.map((t) => t.id));
      const selected = new Set(state.ui.selected.filter((id) => overIds.has(id)));

      return html`<section aria-label="Approaching deadlines">
        <h2 class="cl-section-title">Approaching Deadlines</h2>
        <div class="dl-summary">${cards.map((g) => {
          const items = [...groups[g.key]].sort((a, b) => (a.deadline || "").localeCompare(b.deadline || ""));
          const over = g.key === "overdue";
          return html`<article class="dl-card${over ? " is-overdue" : ""}">
            <div class="dl-card-head"><span class="dl-title"><span class="dl-dot dl-${g.tone}"></span>${g.title}</span><span class="dl-pill dl-${g.tone}">${items.length}</span></div>
            ${over ? html`<div class="dl-batch">
              <label class="cl-check"><input type="checkbox" data-action="overdue.selectAll" ${selected.size === items.length ? "checked" : ""}> <span>Select all (${selected.size}/${items.length})</span></label>
              <div class="cl-row dl-batch-btns">
                <button type="button" class="cl-btn cl-btn-sm" data-action="overdue.move" data-offset="0">Today</button>
                <button type="button" class="cl-btn cl-btn-sm" data-action="overdue.move" data-offset="1">Tomorrow</button>
                <button type="button" class="cl-btn cl-btn-sm" data-action="overdue.move" data-offset="7">+7 days</button>
                <input type="date" id="batch-date" aria-label="Custom date for overdue tasks" value="${state.ui.batchDate}" data-action="batch.date">
                <button type="button" class="cl-btn cl-btn-sm cl-btn-primary" data-action="overdue.moveCustom">Set</button>
              </div>
            </div>` : ""}
            <ul class="dl-list">${items.map((t) => html`<li class="dl-row dl-compact${selected.has(t.id) ? " is-selected" : ""}">
              ${over ? html`<label class="dl-pick"><input type="checkbox" data-action="overdue.select" data-id="${t.id}" aria-label="Select ${t.name}" ${selected.has(t.id) ? "checked" : ""}></label>` : ""}
              <button type="button" class="dl-done" data-action="task.toggle" data-id="${t.id}" aria-label="Complete ${t.name}"></button>
              <button type="button" class="dl-jump" data-action="task.jump" data-id="${t.id}">
                <span class="dl-name cl-truncate">${t.name}</span>
                <span class="dl-meta cl-truncate">${names.get(t.projectId) || "General"} · ${humanDate(t.deadline)}</span>
              </button></li>`)}</ul>
          </article>`;
        })}</div>
      </section>`;
    },

    /* ----- Toolbar ----- */
    controls({ state, html }) {
      return html`<div class="cl-stack">
        <div class="cl-row">
          <button type="button" class="cl-btn cl-btn-primary" data-action="task.new">${Clementine.icon("plus")} Task</button>
          <button type="button" class="cl-btn" data-action="proj.new">${Clementine.icon("plus")} Project</button>
          <button type="button" class="cl-btn" data-action="import.open">Import text</button>
        </div>
        <div class="cl-row cl-between">
          <div class="cl-row">
            <button type="button" class="cl-btn cl-btn-sm" data-action="proj.expandAll">Expand all</button>
            <button type="button" class="cl-btn cl-btn-sm" data-action="proj.collapseAll">Collapse all</button>
          </div>
          <label class="cl-check"><input type="checkbox" data-action="completed.toggle" ${state.ui.showCompleted ? "checked" : ""}> <span>Show completed</span></label>
        </div>
      </div>`;
    },

    /* ----- Projects and their tasks ----- */
    projects({ state, html }) {
      if (!state.projects.length) return html`<div class="cl-empty">No projects yet. Tap <strong>+ Project</strong> to create one.</div>`;
      return html`<div class="cl-stack">${state.projects.map((proj) => {
        const all = state.tasks.filter((t) => t.projectId === proj.id);
        const shown = (state.ui.showCompleted ? all : all.filter((t) => !t.completed))
          .sort((a, b) => Number(a.completed) - Number(b.completed) || (a.deadline || "").localeCompare(b.deadline || ""));
        const open = all.filter((t) => !t.completed).length;
        const collapsed = !!state.ui.collapsed[proj.id];
        return html`<section class="dl-proj${collapsed ? " is-collapsed" : ""}">
          <div class="dl-proj-head">
            <button type="button" class="dl-proj-toggle" data-action="proj.toggle" data-id="${proj.id}" aria-expanded="${String(!collapsed)}">
              <svg class="dl-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
              <span class="dl-proj-name cl-truncate">${proj.name}</span><span class="dl-pill">${open}/${all.length}</span>
            </button>
            <div class="cl-row dl-proj-acts">
              <button type="button" class="cl-btn cl-btn-sm cl-btn-primary" data-action="task.newIn" data-id="${proj.id}">+ Task</button>
              <button type="button" class="cl-btn cl-btn-sm" data-action="proj.rename" data-id="${proj.id}">Rename</button>
              <button type="button" class="cl-btn cl-btn-sm cl-btn-danger" data-action="proj.delete" data-id="${proj.id}" data-confirm="Delete “${proj.name}” and all its tasks?" data-danger aria-label="Delete ${proj.name}">Delete</button>
            </div>
          </div>
          ${collapsed ? "" : html`<div class="dl-proj-body">${shown.length ? html`<ul class="dl-list">${shown.map((t) => {
            const b = bucket(t.deadline), rec = recLabel(t.recurrence);
            const tone = t.completed ? "ok" : b === "overdue" ? "over" : b === "today" ? "today" : b === "week" ? "week" : "";
            return html`<li class="dl-row${t.completed ? " is-complete" : ""}" data-task="${t.id}">
              <button type="button" class="dl-done${t.completed ? " is-checked" : ""}" data-action="task.toggle" data-id="${t.id}" aria-label="Toggle ${t.name}">${t.completed ? "✓" : ""}</button>
              <div class="dl-body">
                <div class="dl-top"><span class="dl-name">${t.name}</span>
                  <span class="dl-badge ${tone ? "dl-" + tone : ""}">${humanDate(t.deadline)}</span>
                  ${rec ? html`<span class="dl-badge dl-rec">↻ ${rec}</span>` : ""}</div>
                ${t.description ? html`<p class="dl-desc">${t.description}</p>` : ""}
              </div>
              <div class="cl-row dl-row-acts">
                <button type="button" class="cl-btn cl-btn-sm" data-action="task.edit" data-id="${t.id}">Edit</button>
                <button type="button" class="cl-btn cl-btn-sm cl-btn-danger" data-action="task.delete" data-id="${t.id}" aria-label="Delete ${t.name}">Del</button>
              </div></li>`;
          })}</ul>` : html`<div class="cl-empty">${all.length ? "All tasks completed in this project." : "No tasks yet. Tap + Task to add one."}</div>`}</div>`}
        </section>`;
      })}</div>`;
    }
  },

  actions: {
    /* ----- tasks ----- */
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
    },

    /* ----- projects ----- */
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
    "proj.collapseAll": ({ state }) => state.projects.forEach((p) => { state.ui.collapsed[p.id] = true; }),
    "completed.toggle": ({ state, value }) => { state.ui.showCompleted = !!value; },

    /* ----- overdue batch reschedule ----- */
    "overdue.select": ({ state, id, value }) => {
      const sel = state.ui.selected.filter((x) => x !== id);
      if (value) sel.push(id);
      state.ui.selected = sel;
    },
    "overdue.selectAll": ({ state, value }) => { state.ui.selected = value ? overdueTasks(state).map((t) => t.id) : []; },
    "batch.date": ({ state, value }) => { state.ui.batchDate = value; },
    "overdue.move": ({ state, data, toast }) => rescheduleOverdue(state, D.addDays(D.today(), parseInt(data.offset, 10) || 0), toast),
    "overdue.moveCustom": ({ app, state, toast }) => {
      const picked = app.$("#batch-date").value;                // read the control itself: it is the freshest value
      if (!D.parse(picked)) return toast("Pick a valid date first", { tone: "danger" });
      rescheduleOverdue(state, picked, toast);
    },

    /* ----- text import ----- */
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
  },

  settings: ({ state, html }) => {
    const open = state.tasks.filter((t) => !t.completed).length;
    return html`<p class="cl-muted">${open} open and ${state.tasks.length - open} completed ${state.tasks.length === 1 ? "task" : "tasks"} in ${state.projects.length} ${state.projects.length === 1 ? "project" : "projects"}.</p>`;
  }
});

/* ---------- helpers that touch the static modals ---------- */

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

function rescheduleOverdue(state, date, toast) {
  const overdue = overdueTasks(state), picked = new Set(state.ui.selected);
  const targets = picked.size ? overdue.filter((t) => picked.has(t.id)) : overdue;
  if (!targets.length) return;
  targets.forEach((t) => { t.deadline = date; });
  state.ui.selected = [];
  toast(`Moved ${targets.length} task(s) to ${humanDate(date)}`);
}

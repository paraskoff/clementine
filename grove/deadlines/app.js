/* Deadlines: projects with dated, optionally recurring tasks, an "approaching deadlines" overview with batch
   rescheduling of overdue work, and a plain-text task importer.
   Read the files in the order of manifest.json: helpers, overview, components, modals, the actions, then this one.
   There are no modules: a file can only use what the files before it made. So createApp comes last. */

Clementine.createApp({
  id: "deadlines",
  name: "Deadlines",
  shell: { version: "v1.0", logo: "D" },

  // the notebook: { projects, tasks, ui }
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
    summary({ state, html }) { return overviewView(state, html); },
    controls({ state, html }) { return controlsBar(state.ui.showCompleted, html); },
    projects({ state, html }) { return projectsView(state, html); }
  },

  actions: Object.assign({}, taskActions, projectActions, uiActions, overdueActions, importActions),

  settings: ({ state, html }) => settingsNote(state, html)
});

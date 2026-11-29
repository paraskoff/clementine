// Run:  ./build.sh examples/deadlines --tests && ./sour/sour.sh --headless out/deadlines.test.html
const DD = Clementine.dates;

function startDeadlines() {
  fakeStorage();
  const app = Clementine.lastApp;
  app.start(mount(""));
  Sour.cleanup(app.destroy);
  Sour.cleanup(Clementine.toast.clear);
  Sour.cleanup(Clementine.modal.closeAll);
  return app;
}
// Replace the seed data with a small known set.
function setData(app, projects, tasks) {
  app.state.projects.splice(0, app.state.projects.length, ...Clementine.clone(projects));   // copies: tests mutate state
  app.state.tasks.splice(0, app.state.tasks.length, ...Clementine.clone(tasks));
}
const task = (o) => ({ id: "t" + Math.random().toString(36).slice(2, 7), projectId: "p1", name: "T", description: "", deadline: DD.today(), completed: false, recurrence: { type: "none", interval: 1, unit: "years", anchor: "deadline" }, ...o });
const P1 = { id: "p1", name: "Home" };
const names = (app) => app.$$(".dl-proj .dl-name").map((n) => n.textContent);

describe("deadlines: overview", () => {
  it("starts with the seed data, grouped into overdue / today / this week", () => {
    const app = startDeadlines();
    expect(app.state.projects.map((p) => p.name)).toEqual(["Personal & Home", "Work & Admin"]);
    expect(app.updatedAt).toBe(0);                                   // seed data must never outrank cloud data
    const cards = app.$$(".dl-card .dl-title").map((n) => n.textContent.trim());
    expect(cards).toEqual(["Overdue", "Today", "This Week"]);
  });

  it("hides the overview when nothing is approaching", async () => {
    const app = startDeadlines();
    setData(app, [P1], [task({ name: "Far away", deadline: DD.addDays(DD.today(), 60) })]);
    await tick();
    expect(app.$$(".dl-card")).toHaveLength(0);
  });

  it("reschedules selected overdue tasks, or all of them when none is selected", async () => {
    const app = startDeadlines();
    const y = DD.addDays(DD.today(), -1), z = DD.addDays(DD.today(), -3);
    setData(app, [P1], [task({ id: "a", name: "A", deadline: y }), task({ id: "b", name: "B", deadline: z })]);
    await tick();
    click(app.$('[data-action="overdue.select"][data-id="a"]'));
    await tick();
    click(app.$('[data-action="overdue.move"][data-offset="1"]'));
    await tick();
    expect(app.state.tasks.find((t) => t.id === "a").deadline).toBe(DD.addDays(DD.today(), 1));
    expect(app.state.tasks.find((t) => t.id === "b").deadline).toBe(z);   // not selected: untouched
    click(app.$('[data-action="overdue.move"][data-offset="0"]'));        // nothing selected now: moves the rest
    await tick();
    expect(app.state.tasks.find((t) => t.id === "b").deadline).toBe(DD.today());
  });
});

describe("deadlines: tasks", () => {
  it("adds a task through the modal and refuses an identical one", async () => {
    const app = startDeadlines();
    setData(app, [P1], []);
    click(app.$('[data-action="task.new"]'));
    type(app.$("#t-name"), "Renew passport");
    app.$("#t-due").value = DD.addDays(DD.today(), 30);
    submit(app.$("#task-form"));
    await tick();
    expect(app.state.tasks.map((t) => t.name)).toEqual(["Renew passport"]);
    expect(Clementine.modal.isOpen("task-modal")).toBe(false);

    click(app.$('[data-action="task.new"]'));
    type(app.$("#t-name"), "Renew passport");
    app.$("#t-due").value = DD.addDays(DD.today(), 30);
    submit(app.$("#task-form"));
    await tick();
    expect(app.state.tasks).toHaveLength(1);                          // duplicate rejected, modal stays open
    expect(Clementine.modal.isOpen("task-modal")).toBe(true);
  });

  it("edits a task and shows the repeat options for a recurring one", async () => {
    const app = startDeadlines();
    setData(app, [P1], [task({ id: "e", name: "Old", recurrence: { type: "custom", interval: 3, unit: "weeks", anchor: "completion" } })]);
    await tick();
    click(app.$('[data-action="task.edit"][data-id="e"]'));
    expect(app.$("#t-name").value).toBe("Old");
    expect(app.$("#rec-opts").hidden).toBe(false);
    expect(app.$("#rec-custom-row").hidden).toBe(false);
    expect(app.$("#t-rec-int").value).toBe("3");
    type(app.$("#t-name"), "New");
    submit(app.$("#task-form"));
    await tick();
    expect(app.state.tasks[0].name).toBe("New");
    expect(app.state.tasks[0].recurrence.unit).toBe("weeks");
  });

  it("schedules the next occurrence from the deadline, or from today when set to completion", async () => {
    const app = startDeadlines();
    const due = DD.addDays(DD.today(), -10);
    setData(app, [P1], [
      task({ id: "fix", name: "Fixed", deadline: due, recurrence: { type: "weekly", interval: 1, unit: "weeks", anchor: "deadline" } }),
      task({ id: "cmp", name: "After done", deadline: due, recurrence: { type: "weekly", interval: 1, unit: "weeks", anchor: "completion" } })
    ]);
    await tick();
    click(app.$('[data-action="task.toggle"][data-id="fix"]'));
    await tick();
    click(app.$('[data-action="task.toggle"][data-id="cmp"]'));
    await tick();
    const next = (name) => app.state.tasks.find((t) => t.name === name && !t.completed);
    expect(next("Fixed").deadline).toBe(DD.addDays(due, 7));
    expect(next("After done").deadline).toBe(DD.addDays(DD.today(), 7));
    app.state.ui.showCompleted = true;                                // completed tasks are hidden by default
    await tick();
    click(app.$('[data-action="task.toggle"][data-id="fix"]'));       // un-complete, then complete again: no third copy
    await tick();
    click(app.$('[data-action="task.toggle"][data-id="fix"]'));
    await tick();
    expect(app.state.tasks.filter((t) => t.name === "Fixed")).toHaveLength(2);   // the original and one next occurrence
  });

  it("hides completed tasks until asked to show them", async () => {
    const app = startDeadlines();
    setData(app, [P1], [task({ name: "Open" }), task({ name: "Done", completed: true })]);
    await tick();
    expect(names(app)).toEqual(["Open"]);
    click(app.$('[data-action="completed.toggle"]'));
    await tick();
    expect(names(app)).toEqual(["Open", "Done"]);
  });
});

describe("deadlines: projects", () => {
  it("creates, renames and collapses projects; collapsing is device-local", async () => {
    const app = startDeadlines();
    setData(app, [P1], [task({ name: "Inside" })]);
    click(app.$('[data-action="proj.new"]'));
    type(app.$("#p-name"), "Car");
    submit(app.$("#proj-form"));
    await tick();
    expect(app.state.projects.map((p) => p.name)).toEqual(["Home", "Car"]);

    click(app.$('[data-action="proj.rename"][data-id="p1"]'));
    type(app.$("#p-name"), "House");
    submit(app.$("#proj-form"));
    await tick();
    expect(app.state.projects[0].name).toBe("House");

    click(app.$('[data-action="proj.toggle"][data-id="p1"]'));
    await tick();
    expect(names(app)).toEqual([]);                                   // collapsed: its tasks are not rendered
    expect(Object.keys(app.snapshot())).not.toContain("ui");          // and the collapsed state is not part of the data
  });

  it("deletes a project and its tasks after confirmation", async () => {
    const app = startDeadlines();
    setData(app, [P1, { id: "p2", name: "Work" }], [task({ name: "Gone" }), task({ projectId: "p2", name: "Stays" })]);
    await tick();
    click(app.$('[data-action="proj.delete"][data-id="p1"]'));
    await tick();
    click(Sour.$$("button").filter((b) => /^delete$/i.test(b.textContent.trim())).pop());   // the confirm dialog's button
    await tick();
    expect(app.state.projects.map((p) => p.id)).toEqual(["p2"]);
    expect(app.state.tasks.map((t) => t.name)).toEqual(["Stays"]);
  });
});

describe("deadlines: text import", () => {
  it("previews every supported line format", async () => {
    const app = startDeadlines();
    setData(app, [P1], []);
    click(app.$('[data-action="import.open"]'));
    app.$("#imp-due").value = "2030-01-05";
    type(app.$("#imp-text"), "Pay bill | Auto-debit | 2030-02-01\nCall dentist (due: 2030-03-02) - Checkup\nBuy tires");
    await tick();
    expect(app.$("#imp-count").textContent).toBe("3");
    const rows = app.$$("#imp-preview li").map((li) => li.textContent);
    expect(rows[0]).toContain("2030-02-01");
    expect(rows[1]).toContain("2030-03-02");
    expect(rows[2]).toContain("2030-01-05");                          // plain line: the default deadline
  });

  it("imports into a new project and skips duplicates", async () => {
    const app = startDeadlines();
    setData(app, [P1], []);
    for (let i = 0; i < 2; i++) {
      click(app.$('[data-action="import.open"]'));
      app.$("#imp-proj").value = "__new__";
      app.$("#imp-due").value = "2030-01-05";
      type(app.$("#imp-new"), "Imported stuff");
      type(app.$("#imp-text"), "One\nTwo");
      change(app.$("#imp-proj"), "__new__");
      submit(app.$("#import-form"));
      await tick();
    }
    expect(app.state.projects.map((p) => p.name)).toEqual(["Home", "Imported stuff"]);   // second run reuses the project
    expect(app.state.tasks.map((t) => t.name)).toEqual(["One", "Two"]);                  // and adds no duplicates
  });
});

describe("deadlines: data from the original single-file page", () => {
  const OLD = { projects: [{ id: "p1", name: "Home", collapsed: true }, { id: "p2", name: "Work", collapsed: false }],
    tasks: [{ id: "a", projectId: "p1", name: "Keep", description: "", deadline: "2030-01-01", completed: false },
            { id: "b", projectId: "p1", name: "keep", description: "", deadline: "2030-01-01", completed: false },       // duplicate
            { id: "c", projectId: "nope", name: "Orphan", description: "", deadline: "2030-01-01", completed: false }],
    showCompleted: true, updatedAt: 1234 };

  it("adopts saved data: dedupes, moves UI flags to the device-local part, keeps updatedAt", () => {
    fakeStorage();
    localStorage.setItem("deadlines_app_v1", JSON.stringify(OLD));
    const app = Clementine.lastApp;
    app.start(mount(""));
    Sour.cleanup(app.destroy);
    expect(app.state.tasks.map((t) => t.name)).toEqual(["Keep", "Orphan"]);
    expect(app.state.tasks[1].projectId).toBe("p1");                  // orphan task moved to the first project
    expect(app.state.projects[0]).toEqual({ id: "p1", name: "Home" });
    expect(app.state.ui.collapsed.p1).toBe(true);
    expect(app.state.ui.showCompleted).toBe(true);
    expect(app.updatedAt).toBe(1234);
  });

  it("restores a backup file made by the original page (merge matches by name and content)", async () => {
    const app = startDeadlines();
    setData(app, [P1], [task({ name: "Existing", deadline: "2030-05-05" })]);
    const backup = JSON.stringify({ version: "1.3", exportedAt: "2026-01-01T00:00:00Z",
      projects: [{ id: "x", name: "home", collapsed: false }, { id: "y", name: "New one", collapsed: false }],
      tasks: [{ id: "1", projectId: "x", name: "Existing", description: "", deadline: "2030-05-05", completed: false },
              { id: "2", projectId: "y", name: "Fresh", description: "", deadline: "2030-06-06", completed: false }] });
    Clementine.backup.restore(app, backup, "merge");
    await tick();
    expect(app.state.projects.map((p) => p.name)).toEqual(["Home", "New one"]);
    expect(app.state.tasks.map((t) => t.name)).toEqual(["Existing", "Fresh"]);
  });

  it("adopts the original Google Sheets sync settings once", async () => {
    fakeStorage();
    fakeFetch({});                                                    // any request fails like a network error
    localStorage.setItem("deadlines_gsheet_sync_v1", JSON.stringify({ url: "https://script.google.com/macros/s/X/exec", token: "SECRET", auto: true }));
    const app = Clementine.lastApp;
    app.start(mount(""));
    Sour.cleanup(app.destroy);
    expect(app.sync.configured()).toBe(true);
    expect(app.sync.provider()).toBe("gsheets");
    expect(app.sync.config().token).toBe("SECRET");
  });
});

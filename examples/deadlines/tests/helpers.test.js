// The helpers in js/helpers.js are plain functions: call them directly, no app needed.
// Run:  ./build.sh examples/deadlines --tests && ./sour/sour.sh --headless out/deadlines.test.html

describe("deadlines: helpers (plain functions, called directly)", () => {
  const today = Clementine.dates.today();
  const inDays = (n) => Clementine.dates.addDays(today, n);

  it("bucket sorts a date into overdue, today, week or later", () => {
    expect(bucket(inDays(-1))).toBe("overdue");
    expect(bucket(today)).toBe("today");
    expect(bucket(inDays(7))).toBe("week");
    expect(bucket(inDays(8))).toBe("later");
    expect(bucket("not a date")).toBe("later");
  });

  it("humanDate says Today and Tomorrow, and leaves bad text alone", () => {
    expect(humanDate(today)).toBe("Today");
    expect(humanDate(inDays(1))).toBe("Tomorrow");
    expect(humanDate("soon")).toBe("soon");
    expect(humanDate("")).toBe("");
  });

  it("recLabel names a repeat", () => {
    expect(recLabel(noRecurrence())).toBe("");
    expect(recLabel({ type: "weekly", interval: 1, unit: "weeks", anchor: "deadline" })).toBe("Weekly");
    expect(recLabel({ type: "custom", interval: 3, unit: "days", anchor: "completion" })).toBe("Every 3 days · after done");
  });

  it("dedupeTasks drops a copy and a task without a name, and keeps the order", () => {
    const a = { projectId: "p", name: "Pay rent", deadline: "2030-01-01" };
    const copy = { ...a, name: "  pay RENT " };
    const other = { projectId: "p", name: "Pay rent", deadline: "2030-02-01" };
    expect(dedupeTasks([a, copy, other, { projectId: "p", name: "" }, null])).toEqual([a, other]);
  });

  it("parseImportLines reads the three line styles and skips empty lines", () => {
    const items = parseImportLines("Call Ann | About rent | 2030-03-04\nBuy milk (due: 2030-05-06) - two litres\n\nJust a name", "2031-01-01");
    expect(items).toEqual([
      { name: "Call Ann", description: "About rent", deadline: "2030-03-04" },
      { name: "Buy milk", description: "two litres", deadline: "2030-05-06" },
      { name: "Just a name", description: "", deadline: "2031-01-01" }
    ]);
    expect(parseImportLines("", "2031-01-01")).toEqual([]);
  });

  it("normalizeState repairs old data: a General project, a valid date, ui from the old page", () => {
    const state = normalizeState({ tasks: [{ name: " Old task ", deadline: "bad" }], showCompleted: true });
    expect(state.projects.map((p) => p.name)).toEqual(["General"]);
    expect(state.tasks.length).toBe(1);
    expect(state.tasks[0].name).toBe("Old task");
    expect(state.tasks[0].deadline).toBe(today);
    expect(state.tasks[0].projectId).toBe(state.projects[0].id);
    expect(state.ui.showCompleted).toBe(true);
    expect(normalizeState(null)).toEqual({ projects: [], tasks: [], ui: freshUi() });
  });
});

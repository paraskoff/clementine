/* Helpers: plain data in, plain data out. They never touch the notebook or the screen.
   State:  projects + tasks (synced data); ui (device-local: collapsed projects, "show completed", overdue
   selection). Saving, theme, backup and Google Sheets sync (Settings) are provided by Clementine. */

const D = Clementine.dates;
const UNIT_OF = { daily: "days", weekly: "weeks", monthly: "months", yearly: "years" };
const noRecurrence = () => ({ type: "none", interval: 1, unit: "years", anchor: "deadline" });
const freshUi = () => ({ showCompleted: false, collapsed: {}, selected: [], batchDate: "" });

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

const byDeadline = (a, b) => (a.deadline || "").localeCompare(b.deadline || "");

// open tasks that are overdue, due today or due this week; the rest is left out of the overview
function groupApproaching(tasks) {
  const groups = { overdue: [], today: [], week: [] };
  tasks.filter((t) => !t.completed).forEach((t) => { const b = bucket(t.deadline); if (groups[b]) groups[b].push(t); });
  return groups;
}

// the colour word of a task's badge
const taskTone = (t) => {
  const b = bucket(t.deadline);
  return t.completed ? "ok" : b === "overdue" ? "over" : b === "today" ? "today" : b === "week" ? "week" : "";
};

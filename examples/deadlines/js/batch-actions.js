/* Actions for the overdue batch: move many late tasks to one new date. */

// the selected overdue tasks move; when none is selected, all overdue tasks move
function rescheduleOverdue(state, date, toast) {
  const overdue = overdueTasks(state), picked = new Set(state.ui.selected);
  const targets = picked.size ? overdue.filter((t) => picked.has(t.id)) : overdue;
  if (!targets.length) return;
  targets.forEach((t) => { t.deadline = date; });
  state.ui.selected = [];
  toast(`Moved ${targets.length} task(s) to ${humanDate(date)}`);
}

const overdueActions = {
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
  }
};

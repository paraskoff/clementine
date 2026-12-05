/* Overview components: the "Approaching Deadlines" frame. (data, html) => html`...`.
   They only look; a tap goes to an action named in data-action. */

const overviewCards = [
  { key: "overdue", title: "Overdue", tone: "over" },
  { key: "today", title: "Today", tone: "today" },
  { key: "week", title: "This Week", tone: "week" }
];

const batchBar = (selectedCount, total, batchDate, html) => html`<div class="dl-batch">
  <label class="cl-check"><input type="checkbox" data-action="overdue.selectAll" ${selectedCount === total ? "checked" : ""}> <span>Select all (${selectedCount}/${total})</span></label>
  <div class="cl-row dl-batch-btns">
    <button type="button" class="cl-btn cl-btn-sm" data-action="overdue.move" data-offset="0">Today</button>
    <button type="button" class="cl-btn cl-btn-sm" data-action="overdue.move" data-offset="1">Tomorrow</button>
    <button type="button" class="cl-btn cl-btn-sm" data-action="overdue.move" data-offset="7">+7 days</button>
    <input type="date" id="batch-date" aria-label="Custom date for overdue tasks" value="${batchDate}" data-action="batch.date">
    <button type="button" class="cl-btn cl-btn-sm cl-btn-primary" data-action="overdue.moveCustom">Set</button>
  </div>
</div>`;

// the tick-box shows only on overdue rows: those are the ones you can move together
const overviewRow = (t, projectName, over, isSelected, html) => html`<li class="dl-row dl-compact${isSelected ? " is-selected" : ""}">
  ${over ? html`<label class="dl-pick"><input type="checkbox" data-action="overdue.select" data-id="${t.id}" aria-label="Select ${t.name}" ${isSelected ? "checked" : ""}></label>` : ""}
  <button type="button" class="dl-done" data-action="task.toggle" data-id="${t.id}" aria-label="Complete ${t.name}"></button>
  <button type="button" class="dl-jump" data-action="task.jump" data-id="${t.id}">
    <span class="dl-name cl-truncate">${t.name}</span>
    <span class="dl-meta cl-truncate">${projectName} · ${humanDate(t.deadline)}</span>
  </button></li>`;

function overviewCard(g, tasks, names, selected, batchDate, html) {
  const items = [...tasks].sort(byDeadline);
  const over = g.key === "overdue";
  return html`<article class="dl-card${over ? " is-overdue" : ""}">
    <div class="dl-card-head"><span class="dl-title"><span class="dl-dot dl-${g.tone}"></span>${g.title}</span><span class="dl-pill dl-${g.tone}">${items.length}</span></div>
    ${over ? batchBar(selected.size, items.length, batchDate, html) : ""}
    <ul class="dl-list">${items.map((t) => overviewRow(t, names.get(t.projectId) || "General", over, selected.has(t.id), html))}</ul>
  </article>`;
}

// overdue (with batch reschedule), today, this week; nothing at all when nothing approaches
function overviewView(state, html) {
  const groups = groupApproaching(state.tasks);
  const cards = overviewCards.filter((g) => groups[g.key].length);
  if (!cards.length) return "";

  const names = new Map(state.projects.map((p) => [p.id, p.name]));
  const overIds = new Set(groups.overdue.map((t) => t.id));
  const selected = new Set(state.ui.selected.filter((id) => overIds.has(id)));

  return html`<section aria-label="Approaching deadlines">
    <h2 class="cl-section-title">Approaching Deadlines</h2>
    <div class="dl-summary">${cards.map((g) => overviewCard(g, groups[g.key], names, selected, state.ui.batchDate, html))}</div>
  </section>`;
}

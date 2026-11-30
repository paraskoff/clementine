/* Components: the toolbar, the project cards and the Settings note. (data, html) => html`...`.
   They only look. They never write to the notebook: a tap goes to an action, named in data-action. */

const controlsBar = (showCompleted, html) => html`<div class="cl-stack">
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
    <label class="cl-check"><input type="checkbox" data-action="completed.toggle" ${showCompleted ? "checked" : ""}> <span>Show completed</span></label>
  </div>
</div>`;

function taskRow(t, html) {
  const tone = taskTone(t), rec = recLabel(t.recurrence);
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
}

const taskList = (shown, total, html) => shown.length
  ? html`<ul class="dl-list">${shown.map((t) => taskRow(t, html))}</ul>`
  : html`<div class="cl-empty">${total ? "All tasks completed in this project." : "No tasks yet. Tap + Task to add one."}</div>`;

function projectCard(proj, tasks, showCompleted, collapsed, html) {
  const shown = (showCompleted ? tasks : tasks.filter((t) => !t.completed))
    .sort((a, b) => Number(a.completed) - Number(b.completed) || byDeadline(a, b));
  const open = tasks.filter((t) => !t.completed).length;
  return html`<section class="dl-proj${collapsed ? " is-collapsed" : ""}">
    <div class="dl-proj-head">
      <button type="button" class="dl-proj-toggle" data-action="proj.toggle" data-id="${proj.id}" aria-expanded="${String(!collapsed)}">
        <svg class="dl-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
        <span class="dl-proj-name cl-truncate">${proj.name}</span><span class="dl-pill">${open}/${tasks.length}</span>
      </button>
      <div class="cl-row dl-proj-acts">
        <button type="button" class="cl-btn cl-btn-sm cl-btn-primary" data-action="task.newIn" data-id="${proj.id}">+ Task</button>
        <button type="button" class="cl-btn cl-btn-sm" data-action="proj.rename" data-id="${proj.id}">Rename</button>
        <button type="button" class="cl-btn cl-btn-sm cl-btn-danger" data-action="proj.delete" data-id="${proj.id}" data-confirm="Delete “${proj.name}” and all its tasks?" data-danger aria-label="Delete ${proj.name}">Delete</button>
      </div>
    </div>
    ${collapsed ? "" : html`<div class="dl-proj-body">${taskList(shown, tasks.length, html)}</div>`}
  </section>`;
}

function projectsView(state, html) {
  if (!state.projects.length) return html`<div class="cl-empty">No projects yet. Tap <strong>+ Project</strong> to create one.</div>`;
  return html`<div class="cl-stack">${state.projects.map((proj) => projectCard(
    proj, state.tasks.filter((t) => t.projectId === proj.id), state.ui.showCompleted, !!state.ui.collapsed[proj.id], html))}</div>`;
}

function settingsNote(state, html) {
  const open = state.tasks.filter((t) => !t.completed).length;
  return html`<p class="cl-muted">${open} open and ${state.tasks.length - open} completed ${state.tasks.length === 1 ? "task" : "tasks"} in ${state.projects.length} ${state.projects.length === 1 ? "project" : "projects"}.</p>`;
}

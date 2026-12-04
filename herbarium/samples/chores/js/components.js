/* Components: (data, html) => html`...`. They only look. They never write to the notebook:
   a tap goes to an action, named in data-action. */

const summaryBox = (chores, html) =>
  html`<div class="cl-notice">${summaryText(chores)}</div>`;

const controlsBar = (showDone, hasDone, html) => html`<div class="cl-row cl-between">
  <button type="button" class="cl-btn cl-btn-primary" data-action="chore.new">+ Chore</button>
  <label class="cl-check"><input type="checkbox" data-action="finished.toggle" ${showDone ? "checked" : ""}> <span>Show finished</span></label>
  ${hasDone ? html`<button type="button" class="cl-btn cl-btn-sm cl-btn-danger" data-action="chore.clearDone"
      data-confirm="Delete every finished chore?" data-danger>Clear finished</button>` : ""}
</div>`;

const choreRow = (chore, html) => html`<li class="cl-item${chore.done ? " is-done" : ""}">
  <label class="cl-check cl-grow"><input type="checkbox" data-action="chore.toggle" data-id="${chore.id}" ${chore.done ? "checked" : ""}> <span class="cl-item-title">${chore.name}</span></label>
  <button type="button" class="cl-btn cl-btn-sm" data-action="chore.edit" data-id="${chore.id}">Edit</button>
  <button type="button" class="cl-btn cl-btn-sm cl-btn-danger" data-action="chore.delete" data-id="${chore.id}"
          data-confirm="Delete “${chore.name}”?" data-danger aria-label="Delete ${chore.name}">Delete</button>
</li>`;

const choreList = (chores, html) => chores.length
  ? html`<ul class="cl-list">${chores.map((chore) => choreRow(chore, html))}</ul>`
  : html`<div class="cl-empty">Nothing to show.</div>`;

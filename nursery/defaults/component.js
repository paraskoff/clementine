function sortRows(rows, sortCol, sortDir) {
  if (!sortCol) return rows.slice();
  var mult = sortDir === "desc" ? -1 : 1;
  return rows.slice().sort(function (a, b) {
    var av = a[sortCol], bv = b[sortCol];
    if (av === bv) return 0;
    return (av > bv ? 1 : -1) * mult;
  });
}

function renderComponent(props) {
  var columns = props.columns || [];
  var rows = sortRows(props.rows || [], props.sortCol, props.sortDir);
  var selectedId = props.selectedId || null;
  var headers = columns.map(function (col) {
    var active = props.sortCol === col.key;
    var arrow = active ? (props.sortDir === "desc" ? " ↓" : " ↑") : "";
    return `<th scope="col"><button type="button" class="cl-btn cl-btn-ghost" data-action="grid.sort" data-col="${escapeHTML(col.key)}">${escapeHTML(col.label)}${arrow}</button></th>`;
  }).join("");
  var bodyRows = rows.map(function (row) {
    var isSelected = row.id === selectedId;
    var cells = columns.map(function (col) {
      return `<td>${escapeHTML(row[col.key])}</td>`;
    }).join("");
    return `<tr class="${isSelected ? "is-selected" : ""}" data-action="grid.select" data-id="${escapeHTML(row.id)}">${cells}<td><button type="button" class="cl-btn cl-btn-ghost" data-action="grid.remove" data-id="${escapeHTML(row.id)}" data-confirm="Remove ${escapeHTML(row.name || row.id)}?"><svg class="data-grid-delete-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13M10 11v5m4-5v5"/></svg><span class="sr-only">Delete</span></button></td></tr>`;
  }).join("");
  return `<div class="data-grid-wrap"><table class="cl-table data-grid"><thead><tr>${headers}<th scope="col">Actions</th></tr></thead><tbody>${bodyRows}</tbody></table><p class="data-grid-selection" aria-live="polite">${selectedId ? "Selected row: " + escapeHTML(selectedId) : "Select a row to inspect it"}</p></div>`;
}
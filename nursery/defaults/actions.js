({
  "grid.sort": function (ctx) {
    var col = ctx.data.col;
    if (ctx.state.sortCol === col) ctx.state.sortDir = ctx.state.sortDir === "asc" ? "desc" : "asc";
    else { ctx.state.sortCol = col; ctx.state.sortDir = "asc"; }
  },
  "grid.select": function (ctx) { ctx.state.selectedId = ctx.id; },
  "grid.remove": function (ctx) {
    ctx.state.rows = ctx.state.rows.filter(function (row) { return row.id !== ctx.id; });
    if (ctx.state.selectedId === ctx.id) ctx.state.selectedId = null;
  }
})
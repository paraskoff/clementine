/* Nursery: editor state, line gutter, tabs, diagnostics and CSS validation. */
"use strict";
let pendingFrame = null;
let activeFrame = null;
let debounceTimer = null;
let lastRequest = 0;
let app = null;
// The editors, in workflow order: data, render, interaction, tests, style, docs. Tab and panel order live in body.html.
const EDITOR_IDS = ["props","js","actions","tests","css","readme"];
function fillEditors() {
  $("#props-editor").value=JSON.stringify(DEFAULTS.props,null,2);
  ["js","actions","tests","css","readme"].forEach(id=>{ $("#"+id+"-editor").value=DEFAULTS[id]; });
}

function lines(s) { return s.split("\n").length + " lines"; }
function syncGutter(editor) {
  const gutter = $("#" + editor.id + "-gutter");
  if (!gutter) return;
  const count = editor.value.split("\n").length;
  gutter.textContent = Array.from({length: count}, (_, i) => i + 1).join("\n");
  gutter.scrollTop = editor.scrollTop;
  syncHighlightScroll(editor);
}
function activateEditor(name) {
  document.querySelectorAll("[data-editor-panel]").forEach(panel => {
    const active=panel.getAttribute("data-editor-panel")===name;
    panel.classList.toggle("active-editor",active);
    panel.hidden=!active;
  });
  document.querySelectorAll("[data-editor-tab]").forEach(tab => {
    const active=tab.getAttribute("data-editor-tab")===name;
    tab.classList.toggle("active",active);
    tab.setAttribute("aria-selected",active?"true":"false");
    tab.tabIndex=active?0:-1;
  });
  const activeEditor=document.querySelector('[data-editor-panel="'+name+'"] textarea.editor');
  if(activeEditor) setTimeout(()=>activeEditor.focus(),0);
}
function updateLineCounts() {
  EDITOR_IDS.forEach(name => {
    const editor = $("#"+name+"-editor");
    $("#"+name+"-lines").textContent = lines(editor.value);
    syncGutter(editor);
    highlightSource(editor);
  });
}
function setDiagnostics(items, status, severity, panel="js") {
  const target=$("#"+(EDITOR_IDS.includes(panel)?panel:"js")+"-diagnostics");
  if(target){
    target.replaceChildren();
    target.hidden=!items.length;
    target.classList.toggle("is-warning",severity==="warning");
    items.forEach(item=>{
      const wrap=document.createElement("div"); wrap.className="diag-item";
      const source=document.createElement("div"); source.className="diag-source";
      source.textContent=(item.source||"Problem")+(item.line?" · Line "+item.line:"");
      const message=document.createElement("div"); message.className="diag-message"; message.textContent=item.message||"Unknown error";
      wrap.append(source,message);
      if(item.detail){const detail=document.createElement("div");detail.className="diag-detail";detail.textContent=item.detail;wrap.append(detail);}
      target.append(wrap);
    });
  }
  if(app){app.state.status=status;app.state.statusSeverity=severity||"normal";}
}
function clearAllDiagnostics(status="Live preview updated",severity="success") {
  EDITOR_IDS.forEach(panel=>setDiagnostics([],status,severity,panel));
}
function validateCSS(css) {
  let depth=0, quote="", escaped=false, comment=false, line=1, openLine=0;
  for (let i=0;i<css.length;i++) {
    const c=css[i], n=css[i+1];
    if (c === "\n") line++;
    if (comment) { if (c === "*" && n === "/") { comment=false; i++; } continue; }
    if (quote) { if (escaped) escaped=false; else if (c === "\\") escaped=true; else if (c === quote) quote=""; continue; }
    if (c === "/" && n === "*") { comment=true; i++; continue; }
    if (c === '"' || c === "'") { quote=c; continue; }
    if (c === "{") { depth++; openLine=line; }
    if (c === "}") { depth--; if (depth < 0) return `Unexpected closing brace at line ${line}.`; }
  }
  if (comment) return "Unterminated CSS comment.";
  if (quote) return "Unterminated CSS string.";
  if (depth !== 0) return `Unclosed CSS block (opened near line ${openLine}).`;
  return null;
}
function renderDiagnostics(items) {
  if (!items.length) return Clementine.html`<div class="diag-empty">No errors detected. Live preview is up to date.</div>`;
  return Clementine.html`${items.map(item => Clementine.html`
    <div class="diag-item">
      <div class="diag-level ${item.level}">${item.level}</div>
      <div><div class="diag-source">${item.source || "Preview"}${item.line ? ` · Line ${item.line}` : ""}</div>
        <div class="diag-message">${item.message}${item.detail ? `\n${item.detail}` : ""}</div>
      </div>
    </div>` )}`;
}

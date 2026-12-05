/* Sprouts Nursery: run the Tests editor with Sour in a hidden, sandboxed frame and show the results under the editor. */
"use strict";
let testFrame = null;
let testTimer = null;
const TEST_TIMEOUT_MS = 8000;

function stopTestFrame() {
  clearTimeout(testTimer); testTimer = null;
  if (testFrame) { testFrame.remove(); testFrame = null; }
}
function clearTestResults() {
  stopTestFrame();
  const box = $("#test-results");
  if (box) { box.hidden = true; box.replaceChildren(); box.classList.remove("is-stale"); }
}
function markTestsStale() {
  const box = $("#test-results");
  if (box && !box.hidden) box.classList.add("is-stale");
}
function testRow(kind, text, detail) {
  const row = document.createElement("div"); row.className = "test-row is-" + kind;
  const mark = document.createElement("span"); mark.className = "test-mark"; mark.setAttribute("aria-hidden", "true");
  mark.textContent = kind === "pass" ? "✓" : kind === "fail" ? "✗" : "–";
  const body = document.createElement("div");
  const name = document.createElement("div"); name.className = "test-name"; name.textContent = text;
  body.append(name);
  if (detail) { const d = document.createElement("div"); d.className = "test-detail"; d.textContent = detail; body.append(d); }
  row.append(mark, body);
  return row;
}
function showTestResults(results, error) {
  const box = $("#test-results");
  if (!box) return;
  box.replaceChildren(); box.hidden = false; box.classList.remove("is-stale");
  const passed = results.filter(r => r.status === "pass").length;
  const failed = results.filter(r => r.status === "fail").length;
  const summary = document.createElement("div");
  summary.className = "test-summary " + (error || failed ? "is-fail" : "is-pass");
  summary.textContent = error ? "Tests could not run"
    : results.length ? passed + " of " + results.length + " passed" + (failed ? " · " + failed + " failed" : "")
    : "No tests found: add describe() and it() blocks";
  box.append(summary);
  if (error) box.append(testRow("fail", error));
  results.forEach(r => box.append(testRow(r.status, r.fullName || r.name, r.error)));
  const total = results.reduce((sum, r) => sum + (r.ms || 0), 0);
  app.state.status = error ? "Tests could not run" : failed ? failed + " test" + (failed === 1 ? "" : "s") + " failed" : results.length ? "All " + results.length + " tests passed · " + Math.round(total) + " ms" : "No tests found";
  app.state.statusSeverity = error || failed ? "error" : "success";
}
function runTests() {
  const testsSource = $("#tests-editor").value;
  try { new Function("component", testsSource); }   // compile only: catches syntax errors before anything runs
  catch (error) {
    stopTestFrame();
    setDiagnostics([{level:"error", source:"Component tests · Syntax", message:(error.name||"SyntaxError")+": "+(error.message||String(error))}], "Tests have a syntax error", "error", "tests");
    return;
  }
  let props;
  try { props = JSON.parse($("#props-editor").value); }
  catch (error) { setDiagnostics([{level:"error", source:"Instance JSON", message:error.message}], "Fix the Data tab before running tests", "error", "props"); return; }
  const source = $("#js-editor").value, actionsSource = $("#actions-editor").value, css = $("#css-editor").value;
  try {
    new Function(source + "\n;return typeof renderComponent === 'function' ? renderComponent : null;");
    new Function("return (" + actionsSource + ");");
  } catch (error) { setDiagnostics([{level:"error", source:"Component source · Syntax", message:error.message}], "Fix the component source before running tests", "error", "js"); return; }
  setDiagnostics([], "Running tests…", "working", "tests");
  stopTestFrame();
  const frame = document.createElement("iframe");
  frame.title = "Component tests"; frame.setAttribute("sandbox", "allow-scripts"); frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;left:-10000px;top:0;width:375px;height:600px;border:0;visibility:hidden";
  document.body.appendChild(frame); testFrame = frame;
  frame.srcdoc = frameDocument({props, css, source, actionsSource, palette:app.state.palette, mode:app.state.mode, tests:testsSource});
  testTimer = setTimeout(() => {
    stopTestFrame();
    showTestResults([], "The tests did not finish within " + (TEST_TIMEOUT_MS / 1000) + " seconds. Is there an endless loop?");
  }, TEST_TIMEOUT_MS);
}
// Called from onPreviewMessage (preview.js). Returns true when the message came from the test frame.
function handleTestMessage(event, msg) {
  if (!testFrame || event.source !== testFrame.contentWindow) return false;
  if (msg.kind === "test-results") { stopTestFrame(); showTestResults(msg.results || [], msg.error || ""); }
  else if (msg.kind === "error") {
    stopTestFrame();
    showTestResults([], (msg.name || "Error") + ": " + (msg.message || "Unknown error") + " (" + (msg.source || "component") + ")");
  }
  return true;
}

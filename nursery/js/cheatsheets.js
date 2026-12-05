/* Sprouts Nursery: the cheat sheet behind the book button of each editor (a Clementine modal filled from SHEETS). */
"use strict";
const SHEETS = {
  props: {
    title: "Data: the props (JSON)",
    intro: "Decide first what the component shows. This JSON is passed to renderComponent(props), and it is the state your actions change.",
    items: [
      {label: "Keys need double quotes", code: '{ "title": "Fruit", "count": 3 }', note: "No comments, no trailing commas, no single quotes."},
      {label: "Lists of things", code: '"rows": [ { "id": "1", "name": "Apples" } ]', note: "Give every row a stable id: actions find rows by it."},
      {label: "Values", code: 'true  false  null  42  "text"', note: "Dates have no JSON type: store them as text."},
      {label: "Try edge cases", code: '"rows": []', note: "Empty, very long and odd values show what your markup does."},
      {label: "Format button", code: "", note: "Re-indents the JSON. It stops with an error if the JSON is invalid."}
    ]
  },
  js: {
    title: "Render: renderComponent(props)",
    intro: "A pure function: the same props always give the same HTML string. It does not touch the page.",
    items: [
      {label: "The contract", code: "function renderComponent(props) {\n  return `<p>${escapeHTML(props.title)}</p>`;\n}", note: "Must return a string."},
      {label: "Escape text", code: "${escapeHTML(row.name)}", note: "Always escape values that came from data."},
      {label: "Lists", code: "${rows.map(r => `<li>${escapeHTML(r.name)}</li>`).join(\"\")}", note: "Build markup with map and join."},
      {label: "Hook up an action", code: '<button data-action="grid.sort" data-col="name">', note: "data-* attributes arrive in ctx.data; data-id arrives as ctx.id."},
      {label: "Ask before acting", code: 'data-confirm="Remove it?"', note: "Shows a confirmation first."},
      {label: "Clementine look", code: 'class="cl-btn cl-btn-ghost"  class="cl-table"', note: "Ready-made classes, themed by the active palette."}
    ]
  },
  actions: {
    title: "Interaction: the actions",
    intro: "An object of handlers, one per data-action name. After each handler the preview renders again.",
    items: [
      {label: "A handler", code: '"grid.select": function (ctx) {\n  ctx.state.selectedId = ctx.id;\n}', note: "Change ctx.state; do not return anything."},
      {label: "What ctx holds", code: "ctx.state  ctx.data  ctx.id\nctx.value  ctx.event  ctx.target", note: "value is the input value or the checked state."},
      {label: "Other events", code: 'data-on="change"  data-on="input"  data-on="submit"', note: "Click is the default. Also keydown."},
      {label: "Names", code: '"area.verb"', note: "Use dotted names such as grid.sort so they stay unique."},
      {label: "One object", code: "({ ... })", note: "Wrapped in parentheses, because it is an expression."}
    ]
  },
  tests: {
    title: "Tests: Sour",
    intro: "Tests run in an isolated frame against your live component. Ctrl/Cmd+Enter or the checklist button runs them.",
    items: [
      {label: "Structure", code: 'describe("grid", function () {\n  it("has rows", function () {\n    ...\n  });\n});', note: "Failures name the test and show what differed."},
      {label: "Your component", code: "component.root\ncomponent.render(props)\ncomponent.state", note: "Every test starts from the Data tab props."},
      {label: "Act like a user", code: 'click(component.root.querySelector("button"))\ntype(input, "hello")', note: "Also change, submit and press."},
      {label: "Confirm dialogs", code: "await component.confirm(true)", note: "false cancels. Use async function for await."},
      {label: "Expect", code: "expect(a).toBe(b)   expect(a).toEqual(b)\nexpect(s).toContain(x)   expect(n).toHaveLength(3)\nexpect(a).not.toBe(b)", note: "Also toBeTruthy, toBeNull, toMatch, toThrow."},
      {label: "Waiting", code: "await tick()   await waitFor(fn)", note: "For things that happen a moment later."},
      {label: "More", code: "", note: "Sour is described in the Herbarium chapter on tests."}
    ]
  },
  css: {
    title: "Style: the CSS",
    intro: "Styles apply inside the preview only. Use the paint pots so your component follows every palette and light/dark mode.",
    items: [
      {label: "Use tokens, not colours", code: "color: var(--text);\nbackground: var(--surface);", note: "The paint pots strip shows their values for the active theme."},
      {label: "Accent", code: "var(--primary)  var(--primary-soft)\nvar(--primary-contrast)", note: "Text on a primary background uses --primary-contrast."},
      {label: "Borders and shadow", code: "var(--border)  var(--border-strong)\nvar(--shadow-sm)", note: ""},
      {label: "Status colours", code: "var(--danger)  var(--warn)  var(--ok)", note: ""},
      {label: "Prefix your classes", code: ".data-grid { ... }", note: "Avoid clashing with the cl-* classes of Clementine."},
      {label: "Phone first", code: "@media (min-width: 640px) { ... }", note: "Check the phone, tablet and desktop buttons."}
    ]
  },
  readme: {
    title: "Docs: the README (Markdown)",
    intro: "It is exported as README.md with the component. Say what it is, what props it takes and which actions it needs.",
    items: [
      {label: "Headings", code: "# Title\n## Section", note: "One # per document."},
      {label: "Emphasis", code: "**bold**  *italic*  `code`", note: ""},
      {label: "Lists", code: "- item\n- item\n\n1. first\n2. second", note: ""},
      {label: "Code block", code: "```js\nrenderComponent(props)\n```", note: "Put the language after the three backticks."},
      {label: "Links", code: "[text](https://example.com)", note: ""},
      {label: "What to cover", code: "## Props\n## Actions\n## Styling", note: "Props and actions are the API of your component."}
    ]
  }
};

function renderCheatSheet(name) {
  const sheet = SHEETS[name];
  const body = $("#cheat-body");
  $("#cheat-title").textContent = sheet.title;
  body.replaceChildren();
  const intro = document.createElement("p"); intro.className = "cheat-intro"; intro.textContent = sheet.intro;
  body.append(intro);
  sheet.items.forEach(item => {
    const row = document.createElement("div"); row.className = "cheat-item";
    const label = document.createElement("div"); label.className = "cheat-label"; label.textContent = item.label;
    row.append(label);
    if (item.code) { const pre = document.createElement("pre"); pre.className = "cheat-code"; pre.textContent = item.code; row.append(pre); }
    if (item.note) { const note = document.createElement("div"); note.className = "cheat-note"; note.textContent = item.note; row.append(note); }
    body.append(row);
  });
}
function openCheatSheet(name) {
  if (!SHEETS[name]) return;
  renderCheatSheet(name);
  app.modal.open("cheat-modal");
}
function bindCheatSheets() {
  document.querySelectorAll("[data-cheat-editor]").forEach(button => {
    if (button.dataset.cheatBound === "true") return;
    button.dataset.cheatBound = "true";
    button.addEventListener("click", () => openCheatSheet(button.getAttribute("data-cheat-editor")));
  });
  document.querySelectorAll("[data-cheat-close]").forEach(button => {
    button.addEventListener("click", () => app.modal.close("cheat-modal"));
  });
}

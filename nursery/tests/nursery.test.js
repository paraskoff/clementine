/* The Nursery app itself, started in an isolated sandbox. */

function startNursery() {
  fakeStorage();
  var app = Clementine.lastApp;
  app.start(mount(""));
  Sour.cleanup(app.destroy);
  Sour.cleanup(Clementine.toast.clear);
  Sour.cleanup(function () {            // no timer or preview frame may outlive the test
    clearTimeout(debounceTimer);
    [pendingFrame, activeFrame].forEach(function (f) { if (f) f.remove(); });
    pendingFrame = activeFrame = null;
  });
  return app;
}

describe("nursery: workbench", function () {
  it("fills the six editors with the starter component", function () {
    startNursery();
    expect(document.querySelector("#js-editor").value).toBe(DEFAULTS.js);
    expect(document.querySelector("#css-editor").value).toBe(DEFAULTS.css);
    expect(document.querySelector("#actions-editor").value).toBe(DEFAULTS.actions);
    expect(document.querySelector("#readme-editor").value).toBe(DEFAULTS.readme);
    expect(document.querySelector("#tests-editor").value).toBe(DEFAULTS.tests);
    expect(JSON.parse(document.querySelector("#props-editor").value)).toEqual(DEFAULTS.props);
  });

  it("orders the editors as a workflow: data, render, interaction, tests, style, docs", function () {
    startNursery();
    var tabs = Array.prototype.map.call(document.querySelectorAll("[data-editor-tab]"), function (b) { return b.dataset.editorTab; });
    var panels = Array.prototype.map.call(document.querySelectorAll("[data-editor-panel]"), function (p) { return p.dataset.editorPanel; });
    expect(tabs).toEqual(["props", "js", "actions", "tests", "css", "readme"]);
    expect(panels).toEqual(tabs);
    expect(document.querySelector('[data-editor-panel="props"]').classList.contains("active-editor")).toBe(true);
  });

  it("has a cheat-sheet button next to every format button", function () {
    startNursery();
    Array.prototype.forEach.call(document.querySelectorAll("[data-format-editor]"), function (f) {
      var name = f.dataset.formatEditor;
      expect(f.parentNode.querySelector('[data-cheat-editor="' + name + '"]')).toBeTruthy();
    });
    expect(document.querySelectorAll("[data-cheat-editor]")).toHaveLength(6);
  });

  it("opens and closes a cheat sheet in a modal", function () {
    startNursery();
    click(document.querySelector('[data-cheat-editor="css"]'));
    var modal = document.querySelector("#cheat-modal");
    expect(modal.classList.contains("open")).toBe(true);
    expect(document.querySelector("#cheat-title").textContent).toContain("CSS");
    click(document.querySelector("[data-cheat-close]"));
    expect(modal.classList.contains("open")).toBe(false);
  });

  it("shows the paint pots of the active palette and follows palette changes", function () {
    var app = startNursery();
    var value = function () { return document.querySelector('.paint-pot[data-token="--primary"] .paint-value').textContent; };
    expect(document.querySelectorAll(".paint-pot").length).toBeGreaterThan(5);
    var before = value();
    expect(before).toBeTruthy();
    var select = document.querySelector("#palette");
    select.value = "sky";
    select.dispatchEvent(new Event("change", {bubbles: true}));
    expect(document.querySelector("#paint-pots-theme").textContent).toContain("sky");
    expect(value()).not.toBe(before);
  });

  it("switches editor tabs", function () {
    startNursery();
    click(document.querySelector('[data-editor-tab="css"]'));
    expect(document.querySelector('[data-editor-panel="css"]').classList.contains("active-editor")).toBe(true);
    expect(document.querySelector('[data-editor-panel="js"]').classList.contains("active-editor")).toBe(false);
  });

  it("shows the Nursery logo in the header", function () {
    startNursery();
    expect(document.querySelector(".brand-mark svg")).toBeTruthy();
  });

  it("gives the preview the framework CSS, and only that", function () {
    var css = frameworkCss();
    expect(css).toContain(".cl-btn");
    expect(css).toContain("data-palette");
    expect(css).not.toContain(".nursery-header");
  });

  it("restores the starter code with nursery.reset", function () {
    startNursery();
    var js = document.querySelector("#js-editor");
    js.value = "// changed";
    click(document.querySelector('[data-action="nursery.reset"]'));
    expect(js.value).toBe(DEFAULTS.js);
  });
});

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
  it("fills the five editors with the starter component", function () {
    startNursery();
    expect(document.querySelector("#js-editor").value).toBe(DEFAULTS.js);
    expect(document.querySelector("#css-editor").value).toBe(DEFAULTS.css);
    expect(document.querySelector("#actions-editor").value).toBe(DEFAULTS.actions);
    expect(document.querySelector("#readme-editor").value).toBe(DEFAULTS.readme);
    expect(JSON.parse(document.querySelector("#props-editor").value)).toEqual(DEFAULTS.props);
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
    expect(css).not.toContain(".studio-header");
  });

  it("restores the starter code with studio.reset", function () {
    startNursery();
    var js = document.querySelector("#js-editor");
    js.value = "// changed";
    click(document.querySelector('[data-action="studio.reset"]'));
    expect(js.value).toBe(DEFAULTS.js);
  });
});

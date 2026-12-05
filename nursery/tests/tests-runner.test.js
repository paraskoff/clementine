/* The Tests editor: Sour runs the user's tests inside a sandboxed frame and the results appear under the editor. */

function startForTests() {
  var app = startNursery();
  Sour.cleanup(clearTestResults);
  return app;
}
function resultsText() { return document.querySelector("#test-results").textContent; }
function resultsReady() { return !document.querySelector("#test-results").hidden; }

describe("nursery: tests editor", function () {
  it("runs the starter tests and all of them pass", async function () {
    startForTests();
    runTests();
    await waitFor(resultsReady, 7000);
    expect(document.querySelector(".test-summary").classList.contains("is-pass")).toBe(true);
    expect(resultsText()).toContain("5 of 5 passed");
  }, undefined, 9000);

  it("reports a failing test with its message", async function () {
    startForTests();
    document.querySelector("#tests-editor").value = 'it("is wrong", function () { expect(1).toBe(2); });';
    runTests();
    await waitFor(resultsReady, 7000);
    expect(document.querySelector(".test-summary").classList.contains("is-fail")).toBe(true);
    expect(document.querySelectorAll(".test-row.is-fail")).toHaveLength(1);
  }, undefined, 9000);

  it("shows a syntax error as a diagnostic and does not run anything", function () {
    startForTests();
    document.querySelector("#tests-editor").value = "it(";
    runTests();
    expect(document.querySelector("#tests-diagnostics").hidden).toBe(false);
    expect(document.querySelector("#test-results").hidden).toBe(true);
  });
});

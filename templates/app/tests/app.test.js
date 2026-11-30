// Run:  ./build.sh apps/__ID__ --tests && ./sour/sour.sh --headless out/__ID__.test.html
function start() {
  fakeStorage();                                   // never touch the real localStorage
  const app = Clementine.lastApp;
  app.start(mount(""));                            // renders the app into an isolated sandbox
  Sour.cleanup(app.destroy);
  return app;
}

describe("__NAME__", () => {
  it("starts empty", () => {
    const app = start();
    expect(app.$(".cl-empty").textContent).toContain("Nothing to do");
  });

  it("adds, completes and removes a to-do", async () => {
    const app = start();
    type(app.$("#todo-text"), "Buy milk");
    submit(app.$("form"));
    await tick();
    expect(app.$$(".cl-item-title").map((n) => n.textContent)).toEqual(["Buy milk"]);
    expect(app.$("#todo-text").value).toBe("");     // the form was reset

    click(app.$('[data-action="todo.toggle"]'));
    await tick();
    expect(app.state.todos[0].done).toBe(true);

    click(app.$('[data-action="todo.remove"]'));
    await tick();
    expect(app.state.todos).toHaveLength(0);
  });

  it("keeps its data across a restart", async () => {
    const app = start();
    app.state.todos.push({ id: "1", text: "Persist me", done: false });
    await tick();
    app.destroy();
    app.start(mount(""));
    expect(app.state.todos[0].text).toBe("Persist me");
  });
});

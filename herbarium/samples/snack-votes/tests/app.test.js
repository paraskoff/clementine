function start() {
  fakeStorage();                        // don't touch the real saved data
  const app = Clementine.lastApp;
  app.start(mount(""));                 // run the app in a safe sandbox
  Sour.cleanup(app.destroy);
  return app;
}

describe("Snack Votes", () => {
  it("starts empty", () => {
    expect(start().$(".cl-empty").textContent).toContain("No snacks yet");
  });

  it("adds snacks and votes", async () => {
    const app = start();
    for (const n of ["Apple", "Cookie"]) {
      type(app.$("#snack-name"), n);    // pretend to type
      submit(app.$("form"));            // pretend to press Add
      await tick();                     // wait for the redraw
    }
    click(app.$$('[data-action="snack.vote"]')[1]);   // vote for Cookie
    await tick();
    expect(app.$$(".cl-item-title").map((x) => x.textContent)).toEqual(["Cookie", "Apple"]);
  });
});

describe("Snack Votes: languages", () => {
  it("is English until the user picks another language", () => {
    const app = start();
    expect(app.i18n.locale()).toBe("en");
    expect(app.$("h1").textContent).toBe("Snack Votes");
    expect(app.$("label[for=snack-name]").textContent).toBe("Snack");
  });

  it("switches to Bulgarian at once, without touching the saved data", async () => {
    const app = start();
    const saved = JSON.stringify(app.snapshot());
    app.i18n.setLocale("bg");
    await tick();
    expect(app.$(".cl-empty").textContent).toContain("Още няма снаксове");
    expect(app.$("h1").textContent).toBe("Гласуване за снаксове");
    expect(document.documentElement.lang).toBe("bg");
    expect(JSON.stringify(app.snapshot())).toBe(saved);
  });

  it("a language change keeps half-typed text in the box", async () => {
    const app = start();
    const box = app.$("#snack-name");
    type(box, "Chocola");
    app.i18n.setLocale("bg");
    await tick();
    expect(app.$("#snack-name")).toBe(box);
    expect(app.$("#snack-name").value).toBe("Chocola");
    expect(app.$("label[for=snack-name]").textContent).toBe("Снакс");
    expect(app.$("[data-region=formadd]").textContent).toBe("Добави");
  });

  it("picks the plural form that fits the number", async () => {
    const app = start();
    app.i18n.setLocale("bg");
    app.state.snacks = [{ id: "a", name: "Apple", votes: 1 }, { id: "b", name: "Cookie", votes: 2 }];
    await tick();
    expect(app.$$(".cl-badge").map((x) => x.textContent)).toEqual(["2 гласа", "1 глас"]);
  });

  it("says \"1 vote\" in English, not \"1 votes\"", async () => {
    const app = start();
    app.state.snacks = [{ id: "a", name: "Apple", votes: 1 }, { id: "b", name: "Cookie", votes: 0 }];
    await tick();
    expect(app.$$(".cl-badge").map((x) => x.textContent)).toEqual(["1 vote", "0 votes"]);
  });

  it("offers the language in Settings and remembers it for the next start", async () => {
    const app = start();
    click(app.$('[data-action="settings.open"]'));
    await tick();
    const select = document.querySelector("#lang-select");
    expect(select.options.length).toBe(3);        // System default, English, Български
    select.value = "bg";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    await tick();
    expect(document.querySelector(".cl-modal-head h2").textContent).toBe("Настройки");
    app.destroy();
    const again = Clementine.lastApp;
    again.start(mount(""));
    Sour.cleanup(again.destroy);
    expect(again.i18n.locale()).toBe("bg");
    expect(again.$(".cl-empty").textContent).toContain("Още няма снаксове");
  });
});

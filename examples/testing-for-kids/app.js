/* Clementine Testing for Kids: an interactive guide to testing Clementine apps with Sour.
   This guide is shipped as a Clementine *test build*, so the real Sour is on the page and the Playground
   runs genuine tests with Sour.isolated(). tests/app.test.js starts the guide (and tests it: see there).
   All the state is device-local ("ephemeral"). */

/* ==================================================================================================
   The app the Playground's examples test: Snack Votes from the first guide (plus an optional Reset)
   ================================================================================================== */

const pgApps = [];   // every app a playground run creates, so they can be cleaned up afterwards

function snackApp(options) {
  const withReset = !!(options && options.reset);
  const app = Clementine.createApp({
    id: "snack-votes",
    name: "Snack Votes",
    shell: false,
    sync: false,
    autoStart: false,
    body: [
      '<form class="cl-row" data-action="snack.add">',
      '  <div class="cl-field cl-grow"><label class="cl-sr-only" for="snack-name">Snack</label>',
      '  <input id="snack-name" name="name" placeholder="Add a snack..." required autocomplete="off"></div>',
      '  <button class="cl-btn cl-btn-primary" type="submit">Add</button>',
      '</form>',
      withReset ? '<button type="button" class="cl-btn cl-mt" id="reset" data-action="snack.reset">Reset votes</button>' : '',
      '<div data-region="main" class="cl-mt"></div>'
    ].join("\n"),
    state: { snacks: [] },
    render({ state, html }) {
      if (!state.snacks.length) return html`<div class="cl-empty">No snacks yet. Add one!</div>`;
      return html`<ul class="cl-list">${state.snacks.map((s) => html`
        <li class="cl-item"><span class="cl-item-title cl-grow">${s.name}</span>
          <span class="cl-badge cl-badge-primary">${s.votes} votes</span>
          <button type="button" class="cl-btn cl-btn-sm" data-action="snack.vote" data-id="${s.id}">+1</button>
          <button type="button" class="cl-btn cl-btn-sm cl-btn-danger" data-action="snack.remove" data-id="${s.id}">Remove</button></li>`)}</ul>`;
    },
    actions: Object.assign({
      "snack.add": ({ state, form, formEl }) => {
        const name = form.name.trim();
        if (!name) return;
        state.snacks.push({ id: Clementine.uid("snack"), name, votes: 0 });
        formEl.reset();
      },
      "snack.vote": ({ state, id }) => { const s = state.snacks.find((x) => x.id === id); if (s) s.votes += 1; },
      "snack.remove": ({ state, id }) => { state.snacks = state.snacks.filter((s) => s.id !== id); }
    }, withReset ? { "snack.reset": ({ state }) => { state.snacks.forEach((s) => { s.votes = 0; }); } } : {})
  });
  pgApps.push(app);
  return app;
}

/* ==================================================================================================
   Playground examples (each one is checked by tests/app.test.js, so what the text promises is true)
   ================================================================================================== */

const L = (...a) => a.join("\n");

const EXAMPLES = {
  hello: {
    label: "Hello, Sour", expect: { pass: 4, fail: 0 },
    hint: "Four tiny tests with no app at all. Change a number so one fails, and read the message.",
    code: L(
      'describe("maths", () => {',
      '  it("adds up", () => {',
      '    expect(1 + 2).toBe(3);',
      '  });',
      '  it("compares lists", () => {',
      '    expect([1, 2, 3]).toEqual([1, 2, 3]);',
      '  });',
      '  it("knows what is inside", () => {',
      '    expect("snack votes").toContain("votes");',
      '  });',
      '  it("can say not", () => {',
      '    expect(5).not.toBe(6);',
      '  });',
      '});')
  },
  app: {
    label: "Tap a button", expect: { pass: 1, fail: 0 },
    hint: "The robot types a snack, presses Add, taps +1, and checks both the state and the screen. Try removing the line with await tick() and run it again!",
    code: L(
      'describe("snack votes", () => {',
      '  it("votes for a snack", async () => {',
      '    fakeStorage();                          // pretend storage: real data stays safe',
      '    const app = snackApp();                 // the Snack Votes app (made for this page)',
      '    app.start(mount(""));                   // run it in an invisible sandbox',
      '    Sour.cleanup(app.destroy);              // shut it down after the test',
      '',
      '    type(app.$("#snack-name"), "Apple");    // pretend to type',
      '    submit(app.$("form"));                  // pretend to press Add',
      '    await tick();                           // wait for the screen to repaint',
      '',
      '    click(app.$(\'[data-action="snack.vote"]\'));',
      '    await tick();',
      '',
      '    expect(app.state.snacks[0].votes).toBe(1);               // check the notebook',
      '    expect(app.$(".cl-badge").textContent).toContain("1");   // check the screen',
      '  });',
      '});')
  },
  fail: {
    label: "Break it on purpose", expect: { pass: 1, fail: 1 },
    hint: "One test passes and one fails. Read the red message: it says what was expected and what really happened. Then fix the wrong number.",
    code: L(
      'describe("a test that fails", () => {',
      '  it("adds a snack", async () => {',
      '    fakeStorage();',
      '    const app = snackApp();',
      '    app.start(mount(""));',
      '    Sour.cleanup(app.destroy);',
      '    type(app.$("#snack-name"), "Apple");',
      '    submit(app.$("form"));',
      '    await tick();',
      '    expect(app.state.snacks).toHaveLength(2);   // oops: we only added ONE snack',
      '  });',
      '  it("this one is fine", () => {',
      '    expect("pass").toBe("pass");',
      '  });',
      '});')
  },
  first: {
    label: "Test first", expect: { pass: 0, fail: 1 },
    hint: "Red! There is no Reset button yet, so the test cannot click it. Change snackApp() to snackApp({ reset: true }) and run again: green!",
    code: L(
      'describe("reset votes (we wrote the test BEFORE the feature)", () => {',
      '  it("sets every snack back to 0", async () => {',
      '    fakeStorage();',
      '    const app = snackApp();                 // <-- change me to snackApp({ reset: true })',
      '    app.start(mount(""));',
      '    Sour.cleanup(app.destroy);',
      '',
      '    app.state.snacks.push({ id: "1", name: "Apple", votes: 3 });',
      '    await tick();',
      '    click(app.$("#reset"));                 // tap the Reset button',
      '    await tick();',
      '',
      '    expect(app.state.snacks[0].votes).toBe(0);',
      '  });',
      '});')
  },
  spies: {
    label: "Spies", expect: { pass: 2, fail: 0 },
    hint: "A spy is a function that remembers every call. Change \"Bob\" in the check to \"Zed\" to see it fail.",
    code: L(
      'describe("spies", () => {',
      '  it("remembers how it was called", () => {',
      '    const greet = spy();',
      '    greet("Ada");',
      '    greet("Bob");',
      '    expect(greet).toHaveBeenCalledTimes(2);',
      '    expect(greet).toHaveBeenCalledWith("Bob");',
      '  });',
      '  it("can pretend to return something", () => {',
      '    const roll = spy().returns(4);          // a dice that always rolls 4',
      '    expect(roll()).toBe(4);',
      '    expect(roll.calls).toHaveLength(1);',
      '  });',
      '});')
  },
  time: {
    label: "Fake time", expect: { pass: 1, fail: 0 },
    hint: "No waiting 5 seconds: you wind the clock yourself. Change 5000 in advance() to 4999 and see it fail.",
    code: L(
      'describe("fake time", () => {',
      '  it("jumps 5 seconds instantly", () => {',
      '    const clock = fakeTimers();',
      '    const done = spy();',
      '    setTimeout(done, 5000);                 // "call me in 5 seconds"',
      '    expect(done).not.toHaveBeenCalled();',
      '    clock.advance(5000);                    // wind the clock',
      '    expect(done).toHaveBeenCalledTimes(1);',
      '  });',
      '});')
  },
  net: {
    label: "Pretend internet", expect: { pass: 2, fail: 0 },
    hint: "You decide what the pretend website answers. Anything you did not list fails like a real network error.",
    code: L(
      'describe("pretend internet", () => {',
      '  it("answers like we told it to", async () => {',
      '    fakeFetch({ "GET https://example.com/price": { json: { price: 42 } } });',
      '    const res = await fetch("https://example.com/price");',
      '    const data = await res.json();',
      '    expect(data.price).toBe(42);',
      '  });',
      '  it("fails like a real network when nothing matches", async () => {',
      '    fakeFetch({});',
      '    await expect(fetch("https://nope.example/")).rejects.toThrow();',
      '  });',
      '});')
  },
  save: {
    label: "Restart the app", expect: { pass: 1, fail: 0 },
    hint: "Does the app remember its data after being closed and opened again? destroy() closes it, start() opens it.",
    code: L(
      'describe("saving", () => {',
      '  it("remembers snacks after a restart", async () => {',
      '    fakeStorage();',
      '    const app = snackApp();',
      '    app.start(mount(""));',
      '    Sour.cleanup(app.destroy);',
      '    app.state.snacks.push({ id: "1", name: "Apple", votes: 2 });',
      '    await tick();',
      '',
      '    app.destroy();                          // close the app',
      '    app.start(mount(""));                   // open it again',
      '',
      '    expect(app.state.snacks[0].name).toBe("Apple");',
      '    expect(app.state.snacks[0].votes).toBe(2);',
      '  });',
      '});')
  }
};
const EXAMPLE_ORDER = ["hello", "app", "fail", "first", "spies", "time", "net", "save"];

/* Run the text of a test file with the real Sour, in a throw-away registry, and clean up the apps it made. */
async function runPlayground(code) {
  pgApps.length = 0;
  try {
    const define = new Function(code);                            // a syntax error is thrown here
    const results = await Sour.isolated(() => { define(); });     // tests run now
    return {
      error: "",
      results: results.map((r) => ({
        status: r.status, name: r.name, fullName: r.fullName, ms: r.ms,
        error: r.error ? String(r.error.message || r.error) : ""
      }))
    };
  } catch (e) {
    return { error: String((e && e.message) || e), results: [] };
  } finally {
    pgApps.forEach((a) => { try { a.destroy(); } catch (e) { /* already closed */ } });
  }
}

/* ==================================================================================================
   Quiz
   ================================================================================================== */

const QUIZ = [
  { q: "A test clicks a button and then, right away, expects the new text on the screen. It fails, but the app works when you tap by hand. What did the test forget?",
    options: ["await tick() to let the screen repaint", "to call fakeStorage()", "to use .not", "to restart the browser"], answer: 0,
    why: "The screen repaints a moment after the notebook changes. tick() waits for that moment." },
  { q: "Why do app tests call fakeStorage()?",
    options: ["It makes the app faster", "So the test never touches real saved data, and every test starts empty", "It saves the test results", "It is needed to click buttons"], answer: 1,
    why: "A pretend, empty localStorage keeps your real data safe and tests independent." },
  { q: "Which test name is the most helpful?",
    options: ["test 1", "stuff", "adds a snack and shows it in the list", "asdf"], answer: 2,
    why: "A name that reads like a sentence tells you what broke when it fails." },
  { q: "A test fails with \"click(): element not found\". What is the most likely cause?",
    options: ["The selector matches nothing (typo, or not on screen yet)", "The computer is too slow", "expect() is broken", "Sour is not installed"], answer: 0,
    why: "click() could not find the element you pointed at. Check the selector, and whether you need await tick()." },
  { q: "./sour/sour.sh --headless ends with exit code 2. What does it mean?",
    options: ["All tests passed", "Some tests failed", "No result: the page crashed, timed out or hit a script error before the tests ran", "No browser was found"], answer: 2,
    why: "0 = passed, 1 = failed, 2 = no result, 3 = no browser. For 2, open the test page and read the console." },
  { q: "When should a test use fakeFetch()?",
    options: ["Never", "When the code talks to the network: tests become fast and need no internet", "Only on phones", "To make the app prettier"], answer: 1,
    why: "A pretend internet gives the same answer every time, including failures you could never cause on purpose." },
  { q: "In \"test first\", what does a RED test tell you?",
    options: ["Something is badly wrong with Sour", "The feature does not exist yet. Now you can build it!", "You should delete the test", "The test is finished"], answer: 1,
    why: "Red means the test describes something the app cannot do yet. Make it green, then you know the feature works." }
];

/* ================================================================================================== */

const GUIDE = Clementine.createApp({
  id: "testing-for-kids",
  name: "Clementine Testing for Kids",
  shell: { logo: "🍊", version: "tests" },
  sync: false,

  state: { example: "hello", pg: { ran: false, error: "", results: [] }, quiz: {} },
  persist: { ephemeral: ["example", "pg", "quiz"] },

  render: {
    themebar({ html, app }) {
      const t = app.theme.get();
      return html`<div class="cl-row cl-between">
        <div class="cl-seg" role="group" aria-label="Colour mode">
          ${["auto", "light", "dark"].map((m) => html`<button type="button" data-action="kid.mode" data-mode="${m}" aria-pressed="${String(t.mode === m)}">${m}</button>`)}
        </div>
        <div class="cl-chips" role="group" aria-label="Palette">
          ${Clementine.paletteNames.map((p) => html`<button type="button" class="cl-chip" data-action="kid.palette" data-name="${p}" aria-pressed="${String(t.palette === p)}">${p}</button>`)}
        </div>
      </div>`;
    },

    examples({ state, html }) {
      return html`<div class="cl-chips" role="group" aria-label="Examples">
        ${EXAMPLE_ORDER.map((k) => html`<button type="button" class="cl-chip" data-action="kid.example" data-name="${k}" aria-pressed="${String(k === state.example)}">${EXAMPLES[k].label}</button>`)}
      </div>`;
    },

    hint({ state, html }) {
      return html`<div class="cl-notice"><b>💡 About this example:</b> ${EXAMPLES[state.example].hint}</div>`;
    },

    report({ state, html }) {
      const pg = state.pg;
      if (!pg.ran) return html`<p class="cl-muted">Press <b>Run tests</b> to see the report.</p>`;
      if (pg.error) return html`<div class="pg-report is-bad"><b>The code could not run:</b><div class="pg-err">${pg.error}</div></div>`;
      const n = (s) => pg.results.filter((r) => r.status === s).length;
      const bad = n("fail") > 0;
      let last = null;
      return html`<div class="pg-report ${bad ? "is-bad" : "is-good"}" role="status">
        <b>${n("pass")} passed, ${n("fail")} failed${n("skip") ? `, ${n("skip")} skipped` : ""}</b> ${bad ? "😢" : "🎉"}
        ${pg.results.map((r) => {
          const parts = r.fullName.split(" › "), suite = parts.slice(0, -1).join(" › ");
          const head = suite !== last ? html`<div class="pg-suite">${suite || "(top level)"}</div>` : "";
          last = suite;
          return html`${head}<div class="pg-row pg-${r.status}"><span class="pg-mark">${r.status === "pass" ? "✓" : r.status === "fail" ? "✗" : "–"}</span><span>${r.name}</span><span class="pg-ms">${r.status === "skip" ? "" : r.ms + "ms"}</span></div>${r.error ? html`<div class="pg-err">${r.error}</div>` : ""}`;
        })}
      </div>`;
    },

    quiz({ state, html }) {
      const answered = Object.keys(state.quiz).length, right = QUIZ.filter((q, i) => state.quiz[i] === q.answer).length;
      return html`${QUIZ.map((q, i) => {
        const chosen = state.quiz[i], done = chosen !== undefined;
        return html`<section class="cl-card"><div class="cl-card-body kid-prose">
          <b>${i + 1}. ${q.q}</b>
          <div class="cl-stack" style="gap:8px">
            ${q.options.map((o, j) => html`<button type="button" class="cl-btn quiz-opt${done && j === q.answer ? " is-right" : done && j === chosen ? " is-wrong" : ""}" data-action="kid.answer" data-q="${i}" data-opt="${j}" ${done ? "disabled" : ""}>${done && j === q.answer ? "✅ " : done && j === chosen ? "❌ " : ""}${o}</button>`)}
          </div>
          ${done ? html`<div class="cl-notice ${chosen === q.answer ? "is-ok" : "is-warn"}"><b>${chosen === q.answer ? "Correct!" : "Not quite."}</b> ${q.why}</div>` : ""}
        </div></section>`;
      })}
      <div class="cl-notice ${answered === QUIZ.length ? "is-ok" : ""}"><b>Score: ${right} / ${QUIZ.length}</b> ${answered === QUIZ.length ? (right === QUIZ.length ? "🏆 Perfect! You are a test builder." : "Read the explanations and try again with Reset.") : `(${answered} answered)`}
        ${answered ? html`<button type="button" class="cl-btn cl-btn-sm" style="margin-left:8px" data-action="kid.quiz.reset">Reset quiz</button>` : ""}</div>`;
    }
  },

  actions: {
    "kid.mode": ({ app, data }) => app.theme.set({ mode: data.mode }),
    "kid.palette": ({ app, data }) => app.theme.set({ palette: data.name }),

    "kid.example": ({ app, state, data }) => {
      state.example = data.name;
      app.$("#pg-code").value = EXAMPLES[data.name].code;
      state.pg = { ran: false, error: "", results: [] };
    },
    "kid.reset": ({ app, state }) => {
      app.$("#pg-code").value = EXAMPLES[state.example].code;
      state.pg = { ran: false, error: "", results: [] };
    },
    "kid.run": async ({ app, state }) => {
      const out = await runPlayground(app.$("#pg-code").value);
      state.pg = { ran: true, error: out.error, results: out.results };
    },

    "kid.answer": ({ state, data }) => { state.quiz[data.q] = Number(data.opt); },
    "kid.quiz.reset": ({ state }) => { state.quiz = {}; }
  },

  onStart(app) {
    app.theme.subscribe(() => app.render());                       // the palette bar follows the theme
    app.$("#pg-code").value = EXAMPLES[app.state.example].code;    // the text area is static: fill it once
  }
});

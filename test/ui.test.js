var C = Clementine;

describe("toast", function () {
  beforeEach(function () { Sour.cleanup(C.toast.clear); });
  it("shows a message with polite live-region semantics and removes it later", function () {
    var t = fakeTimers();
    C.toast("Saved");
    var box = document.querySelector(".cl-toasts");
    expect(box.getAttribute("aria-live")).toBe("polite");
    expect(box.textContent).toBe("Saved");
    t.advance(3000);
    expect(box.children).toHaveLength(0);
  });
  it("treats the message as text, not markup", function () {
    C.toast("<img src=x onerror=alert(1)>");
    expect(document.querySelector(".cl-toast img")).toBeNull();
  });
  it("supports a danger tone and keeps at most four toasts", function () {
    C.toast("bad", { tone: "danger" });
    expect(document.querySelector(".cl-toast").className).toContain("is-danger");
    for (var i = 0; i < 6; i++) C.toast("n" + i);
    expect(document.querySelectorAll(".cl-toast").length).toBe(4);
  });
});

describe("modal", function () {
  function setup() {
    var m = mount('<button id="opener">Open</button><div class="cl-backdrop" id="m1"><section class="cl-modal">' +
      '<form><input id="name" name="name" value="x"><button type="button" id="inner">in</button></form></section></div>');
    Sour.cleanup(C.modal.closeAll);
    return m;
  }

  it("opens and closes, toggling .open, aria-hidden and the page scroll lock", function () {
    setup();
    var el = C.modal.open("m1");
    expect(el.classList.contains("open")).toBe(true);
    expect(el.getAttribute("aria-hidden")).toBe("false");
    expect(document.documentElement.classList.contains("cl-lock")).toBe(true);
    expect(C.modal.isOpen("m1")).toBe(true);
    C.modal.close("m1");
    expect(el.classList.contains("open")).toBe(false);
    expect(document.documentElement.classList.contains("cl-lock")).toBe(false);
  });

  it("focuses the first field on open and restores focus on close", async function () {
    var m = setup(), opener = m.querySelector("#opener");
    opener.focus(); C.modal.open("m1");
    await tick();
    expect(document.activeElement.id).toBe("name");
    C.modal.close("m1");
    expect(document.activeElement).toBe(opener);
  });

  it("scrolls a focused field into view after the keyboard has had time to appear", async function () {
    var m = setup(), calls = [], input = m.querySelector("#name");
    input.scrollIntoView = function (opts) { calls.push(opts && opts.block); };
    C.modal.open("m1");
    await tick();                                          // the open() itself focuses the field once
    calls.length = 0;
    input.focus();                                         // a tap on the field (focusin is dispatched by hand: a headless page may lack window focus)
    input.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    expect(calls.length).toBe(0);                          // not immediately: the keyboard is still animating
    await sleep(320);
    expect(calls.length > 0).toBe(true);                   // (more than one if the real focusin also fired)
    expect(calls.every(function (b) { return b === "center"; })).toBe(true);
  });

  it("does not scroll for focus outside an open modal", async function () {
    var m = setup(), calls = [], opener = m.querySelector("#opener");
    opener.scrollIntoView = function () { calls.push(1); };
    opener.focus();
    opener.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    await sleep(320);
    expect(calls.length).toBe(0);
  });

  it("closes on Escape and on a tap on the backdrop, but not on a tap inside", function () {
    var m = setup();
    C.modal.open("m1"); press(document.activeElement, "Escape");
    expect(C.modal.isOpen("m1")).toBe(false);
    C.modal.open("m1"); click(m.querySelector("#inner"));
    expect(C.modal.isOpen("m1")).toBe(true);
    click(m.querySelector("#m1"));
    expect(C.modal.isOpen("m1")).toBe(false);
  });

  it("data-static modals ignore Escape and backdrop taps", function () {
    var m = setup(); m.querySelector("#m1").setAttribute("data-static", "");
    C.modal.open("m1"); press(document.body, "Escape"); click(m.querySelector("#m1"));
    expect(C.modal.isOpen("m1")).toBe(true);
  });

  it("resets forms on close unless data-keep-form is set", function () {
    var m = setup(); var input = m.querySelector("#name");
    C.modal.open("m1"); input.value = "typed"; C.modal.close("m1");
    expect(input.value).toBe("x");
    m.querySelector("#m1").setAttribute("data-keep-form", "");
    C.modal.open("m1"); input.value = "kept"; C.modal.close("m1");
    expect(input.value).toBe("kept");
  });

  it("keeps Tab inside the open modal", function () {
    var m = setup(); C.modal.open("m1");
    var last = m.querySelector("#inner"); last.focus();
    press(last, "Tab");
    // the keydown default (leaving the modal) is prevented and focus wraps to the first control
    expect(document.activeElement.id).toBe("name");
  });

  it("stacks: closing the top one leaves the lock on until the last closes", function () {
    var m = mount('<div class="cl-backdrop" id="a"><section class="cl-modal"></section></div><div class="cl-backdrop" id="b"><section class="cl-modal"></section></div>');
    Sour.cleanup(C.modal.closeAll);
    C.modal.open("a"); C.modal.open("b");
    expect(C.modal.count()).toBe(2);
    press(document.body, "Escape");
    expect(C.modal.isOpen("a")).toBe(true);
    expect(document.documentElement.classList.contains("cl-lock")).toBe(true);
    C.modal.close("a");
    expect(document.documentElement.classList.contains("cl-lock")).toBe(false);
  });

  it("throws a clear error for an unknown id", function () {
    expect(function () { C.modal.open("nope"); }).toThrow("modal.open");
  });
});

describe("dialog and confirm", function () {
  beforeEach(function () { Sour.cleanup(C.modal.closeAll); });

  it("resolves with the clicked button's value and removes itself", async function () {
    var p = C.dialog({ title: "Pick", body: C.html`<p>Body</p>`, buttons: [{ label: "A", value: "a" }, { label: "B", value: "b" }] });
    expect(p.el.querySelector("h2").textContent).toBe("Pick");
    click(p.el.querySelectorAll(".cl-modal-foot button")[1]);
    expect(await p).toBe("b");
    expect(document.body.contains(p.el)).toBe(false);
  });

  it("resolves undefined when dismissed with Escape or the close button", async function () {
    var p = C.dialog({ title: "x", body: "", buttons: [{ label: "ok", value: 1 }] });
    press(document.body, "Escape");
    expect(await p).toBeUndefined();
    var q = C.dialog({ title: "x", body: "" });
    click(q.el.querySelector('[data-dialog-index="-1"]'));
    expect(await q).toBeUndefined();
  });

  it("confirm resolves true/false and treats dismissal as false", async function () {
    var p = C.confirm("Sure?");
    click(p.el ? p.el.querySelector(".cl-btn-primary") : document.querySelector(".cl-btn-primary"));
    expect(await p).toBe(true);
    var q = C.confirm("Sure?"); press(document.body, "Escape");
    expect(await q).toBe(false);
  });

  it("confirm escapes its message and focuses Cancel for dangerous actions", async function () {
    var p = C.confirm("<b>boom</b>", { danger: true });
    var dlg = document.querySelector(".cl-backdrop.open");
    expect(dlg.querySelector("b")).toBeNull();
    await tick();
    expect(document.activeElement.textContent).toBe("Cancel");
    expect(dlg.querySelector(".cl-btn-danger").textContent).toBe("Delete");
    press(document.body, "Escape"); await p;
  });

  it("alert shows one button", async function () {
    var p = C.alert("Heads up");
    var dlg = document.querySelector(".cl-backdrop.open");
    expect(dlg.querySelectorAll(".cl-modal-foot button")).toHaveLength(1);
    click(dlg.querySelector(".cl-modal-foot button"));
    await p;
  });
});

describe("forms", function () {
  var F = C.forms;
  it("field() renders label, hint and error with accessible wiring and escapes values", function () {
    var m = mount("<form>" + F.field({ label: "Title", name: "title", value: 'a"b<c', required: true, hint: "Hint", error: "Bad" }) + "</form>");
    var input = m.querySelector("input");
    expect(input.value).toBe('a"b<c');
    expect(input.required).toBe(true);
    expect(m.querySelector("label").getAttribute("for")).toBe(input.id);
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(m.querySelector(".cl-field").className).toContain("has-error");
    expect(m.querySelector(".cl-field-error").textContent).toBe("Bad");
    expect(input.getAttribute("aria-describedby")).toContain(m.querySelector(".cl-field-hint").id);
  });
  it("field() supports textarea, select and checkbox", function () {
    var m = mount("<form>" + F.field({ label: "N", name: "n", type: "textarea", value: "x<y" }) +
      F.field({ label: "S", name: "s", type: "select", value: "b", options: ["a", { value: "b", label: "Bee" }] }) +
      F.field({ label: "C", name: "c", type: "checkbox", value: true }) + "</form>");
    expect(m.querySelector("textarea").value).toBe("x<y");
    expect(m.querySelector("select").value).toBe("b");
    expect(m.querySelector("option[value=b]").textContent).toBe("Bee");
    expect(m.querySelector("input[type=checkbox]").checked).toBe(true);
  });
  it("fill() sets inputs, selects, checkboxes and radios by name", function () {
    var m = mount("<form><input name='a'><select name='s'><option>x</option><option>y</option></select><input type='checkbox' name='c'>" +
      "<input type='radio' name='r' value='1'><input type='radio' name='r' value='2'></form>");
    var form = m.querySelector("form");
    F.fill(form, { a: "hi", s: "y", c: true, r: "2" });
    expect(C.formData(form)).toEqual({ a: "hi", s: "y", c: true, r: "2" });
    F.fill(form, { a: null });
    expect(form.elements.a.value).toBe("");
  });
  it("validate() uses native validity, marks fields and focuses the first bad one", function () {
    var m = mount("<form><div class='cl-field'><input name='a' required><input name='b' type='email' value='nope'></div></form>");
    var res = F.validate(m.querySelector("form"));
    expect(res.ok).toBe(false);
    expect(Object.keys(res.errors)).toEqual(["a", "b"]);
    expect(m.querySelector(".cl-field").className).toContain("has-error");
    expect(m.querySelector(".cl-field-error")).not.toBeNull();
    expect(document.activeElement.name).toBe("a");
    m.querySelector("[name=a]").value = "x"; m.querySelector("[name=b]").value = "a@b.co";
    expect(F.validate(m.querySelector("form")).ok).toBe(true);
    expect(m.querySelector(".cl-field-error")).toBeNull();
  });
});

describe("theme", function () {
  var d = document.documentElement, fs, saved;
  beforeEach(function () {
    fs = fakeStorage();
    saved = { t: d.getAttribute("data-theme"), p: d.getAttribute("data-palette") };
  });
  function make(defaults) { var th = C.createTheme("t-app", defaults); Sour.cleanup(th.destroy); return th; }

  it("defaults to auto mode and the build's palette, resolving to light or dark", function () {
    var th = make();
    expect(th.get().mode).toBe("auto");
    expect(["light", "dark"]).toContain(th.get().resolved);
    expect(d.getAttribute("data-theme")).toBe(th.get().resolved);
    expect(d.getAttribute("data-palette")).toBe(th.get().palette);
  });

  it("set() changes attributes, persists, and survives a restart", function () {
    var th = make();
    th.set({ mode: "dark", palette: "mint" });
    expect(d.getAttribute("data-theme")).toBe("dark");
    expect(d.getAttribute("data-palette")).toBe("mint");
    expect(JSON.parse(fs.getItem("t-app:clementine:theme"))).toEqual({ mode: "dark", palette: "mint" });
    th.destroy();
    var again = make();
    expect(again.get()).toEqual({ mode: "dark", palette: "mint", resolved: "dark" });
  });

  it("ignores unknown modes and palettes", function () {
    var th = make();
    th.set({ mode: "light", palette: "mint" });
    th.set({ mode: "neon", palette: "does-not-exist" });
    expect(th.get().mode).toBe("light");
    expect(th.get().palette).toBe("mint");
  });

  it("toggle() flips between light and dark, leaving auto", function () {
    var th = make({ mode: "light" });
    th.toggle(); expect(th.get().mode).toBe("dark");
    th.toggle(); expect(th.get().mode).toBe("light");
  });

  it("follows the system setting in auto mode and reacts to changes", function () {
    var listeners = [], mq = { matches: true, addEventListener: function (t, f) { listeners.push(f); }, removeEventListener: function () {} };
    var old = window.matchMedia; window.matchMedia = function () { return mq; };
    Sour.cleanup(function () { window.matchMedia = old; });
    var th = make();
    expect(d.getAttribute("data-theme")).toBe("dark");
    mq.matches = false; listeners.forEach(function (f) { f(); });
    expect(d.getAttribute("data-theme")).toBe("light");
  });

  it("updates meta theme-color from the palette's --bg and notifies subscribers", function () {
    var meta = document.createElement("meta"); meta.name = "theme-color"; meta.content = "#000"; document.head.appendChild(meta);
    Sour.cleanup(function () { meta.remove(); });
    var th = make({ mode: "light" }), seen = [];
    th.subscribe(function (t) { seen.push(t.palette); });
    th.set({ palette: "sky" });
    expect(meta.content).toBe(readTokens("sky", "light").bg);
    expect(seen).toEqual(["sky"]);
  });

  it("tells the Crate hub about the system bar colours when the bridge supports it", function () {
    var hub = fakeHub({ setSystemBars: spy() });
    var th = make({ mode: "dark" });
    expect(hub.setSystemBars).toHaveBeenCalled();
    var args = hub.setSystemBars.calls[hub.setSystemBars.calls.length - 1];
    expect(args[1]).toBe(true);
    expect(args[0]).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it("swatch() reads the palette's primary colour from the real CSS", function () {
    var th = make({ mode: "light" });
    expect(th.swatch("mint")).toBe(readTokens("mint", "light").primary);
  });

  it("destroy() restores the attributes that were there before", function () {
    d.setAttribute("data-theme", "light"); d.setAttribute("data-palette", "rose");
    var th = C.createTheme("t-app", { mode: "dark", palette: "mint" });
    th.destroy();
    expect(d.getAttribute("data-theme")).toBe("light");
    expect(d.getAttribute("data-palette")).toBe("rose");
    if (saved.t === null) d.removeAttribute("data-theme"); else d.setAttribute("data-theme", saved.t);
    if (saved.p === null) d.removeAttribute("data-palette"); else d.setAttribute("data-palette", saved.p);
  });
});

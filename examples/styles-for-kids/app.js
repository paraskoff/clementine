/* Clementine Styles for Kids: an interactive guide to Clementine's CSS and components.
   It is itself a Clementine app, built with the classes it explains. The static text is in body.html;
   the live parts (palette bar, sticker lab, paint pots, component tour, layout lab, Snack Votes makeover)
   are rendered regions. All its state is device-local ("ephemeral"), so nothing is saved or synced. */

const ic = (name) => String(Clementine.icon(name));

/* ---------- the component tour: one entry per component ---------- */
// `demo` is real markup. It is shown live AND printed (escaped) as the code, so the two can never disagree.
// `code` replaces the printed code for components you create from JavaScript.
const TOUR = [
  {
    emoji: "🔘", title: "Buttons",
    kid: "Things you tap. Start with cl-btn, then add a sticker to make it louder, quieter or smaller.",
    classes: ["cl-btn", "cl-btn-primary", "cl-btn-danger", "cl-btn-ghost", "cl-btn-sm", "cl-btn-icon", "cl-btn-block"],
    demo: [
      '<div class="cl-row">',
      '  <button class="cl-btn">Plain</button>',
      '  <button class="cl-btn cl-btn-primary">Primary</button>',
      '  <button class="cl-btn cl-btn-danger">Danger</button>',
      '  <button class="cl-btn cl-btn-ghost">Ghost</button>',
      '  <button class="cl-btn" disabled>Disabled</button>',
      '</div>',
      '<div class="cl-row">',
      '  <button class="cl-btn cl-btn-sm">Small</button>',
      '  <button class="cl-btn cl-btn-icon" aria-label="Add">' + ic("plus") + '</button>',
      '  <button class="cl-btn cl-btn-primary">' + ic("check") + ' With icon</button>',
      '</div>',
      '<button class="cl-btn cl-btn-block">Block: as wide as its box</button>'
    ].join("\n"),
    tip: "Primary = the one main thing to do. Danger = careful, this deletes. An icon-only button needs aria-label so screen readers can say what it does."
  },
  {
    emoji: "🪪", title: "Cards",
    kid: "A card is a white paper (a \"surface\") with round corners and a soft shadow. Put things on it so they feel together.",
    classes: ["cl-card", "cl-card-head", "cl-card-body", "is-alert"],
    demo: [
      '<div class="cl-card">',
      '  <div class="cl-card-head"><h3>Card with a header</h3><span class="cl-badge cl-badge-primary">3</span></div>',
      '  <div class="cl-card-body"><p>The body of the card.</p><p class="cl-muted">Quieter text.</p></div>',
      '</div>',
      '<div class="cl-card is-alert">',
      '  <div class="cl-card-body"><b>Alert card</b><p class="cl-muted">For things that need attention.</p></div>',
      '</div>'
    ].join("\n")
  },
  {
    emoji: "📋", title: "Lists",
    kid: "A cl-list is a tidy column. Each cl-item is one row. Two special states: is-done fades a row out and crosses it off, is-flash makes it glow.",
    classes: ["cl-list", "cl-item", "cl-item-main", "cl-item-title", "cl-item-meta", "is-done", "is-flash", "cl-empty"],
    demo: [
      '<ul class="cl-list">',
      '  <li class="cl-item">',
      '    <div class="cl-item-main"><div class="cl-item-title">A normal row</div><div class="cl-item-meta">Small print under it</div></div>',
      '    <button class="cl-btn cl-btn-sm">Edit</button>',
      '  </li>',
      '  <li class="cl-item is-done"><div class="cl-item-main"><div class="cl-item-title">A finished row</div></div></li>',
      '  <li class="cl-item is-flash"><div class="cl-item-main"><div class="cl-item-title">A glowing row</div></div></li>',
      '</ul>',
      '<div class="cl-empty">cl-empty: nothing here yet</div>'
    ].join("\n")
  },
  {
    emoji: "📝", title: "Forms",
    kid: "Wrap each box in a cl-field. It gives you a label on top, a roomy box, and room for hints and errors. You do not need to style the input itself.",
    classes: ["cl-field", "has-error", "cl-field-hint", "cl-field-error", "cl-check"],
    demo: [
      '<form class="cl-stack">',
      '  <div class="cl-field">',
      '    <label for="k-name">Your name</label>',
      '    <input id="k-name" placeholder="Type here">',
      '    <div class="cl-field-hint">A hint sits under the box.</div>',
      '  </div>',
      '  <div class="cl-field has-error">',
      '    <label for="k-age">With an error</label>',
      '    <input id="k-age" value="oops">',
      '    <div class="cl-field-error" role="alert">That is not a number.</div>',
      '  </div>',
      '  <div class="cl-field">',
      '    <label for="k-pick">A drop-down</label>',
      '    <select id="k-pick"><option>One</option><option>Two</option></select>',
      '  </div>',
      '  <label class="cl-check"><input type="checkbox" checked> A tick box</label>',
      '</form>'
    ].join("\n"),
    tip: "Text is 16px on purpose: smaller text makes some phones zoom in when you tap the box."
  },
  {
    emoji: "💊", title: "Chips and segmented buttons",
    kid: "Chips are little pills you can switch on and off. A segmented control is a row where only one can be on. Both use aria-pressed=\"true\" to say \"I'm on\".",
    classes: ["cl-chips", "cl-chip", "cl-seg"],
    demo: [
      '<div class="cl-chips">',
      '  <button class="cl-chip" aria-pressed="true" data-action="kid.toggle">Selected</button>',
      '  <button class="cl-chip" aria-pressed="false" data-action="kid.toggle">Not selected</button>',
      '</div>',
      '<div class="cl-seg" role="group" aria-label="Pick one">',
      '  <button aria-pressed="true" data-action="kid.seg">Day</button>',
      '  <button aria-pressed="false" data-action="kid.seg">Week</button>',
      '  <button aria-pressed="false" data-action="kid.seg">Month</button>',
      '</div>'
    ].join("\n"),
    tip: "The look comes from aria-pressed, so one attribute does two jobs: it tells screen readers the state AND it picks the colour."
  },
  {
    emoji: "🏷️", title: "Badges, dots and notices",
    kid: "Small signals. Badges are tiny labels, dots show a status light, and notices are boxes with a message.",
    classes: ["cl-badge", "cl-badge-primary", "cl-badge-ok", "cl-badge-warn", "cl-badge-danger", "cl-dot", "cl-notice"],
    demo: [
      '<div class="cl-row">',
      '  <span class="cl-badge">Neutral</span>',
      '  <span class="cl-badge cl-badge-primary">Primary</span>',
      '  <span class="cl-badge cl-badge-ok">Done</span>',
      '  <span class="cl-badge cl-badge-warn">Due today</span>',
      '  <span class="cl-badge cl-badge-danger">Overdue</span>',
      '</div>',
      '<div class="cl-row">',
      '  <span class="cl-dot"></span> idle',
      '  <span class="cl-dot is-ok"></span> ok',
      '  <span class="cl-dot is-busy"></span> busy',
      '  <span class="cl-dot is-error"></span> error',
      '</div>',
      '<div class="cl-notice">A plain notice.</div>',
      '<div class="cl-notice is-ok">Good news!</div>',
      '<div class="cl-notice is-warn">Careful.</div>',
      '<div class="cl-notice is-danger">Something broke.</div>'
    ].join("\n"),
    tip: "Green / amber / red are the traffic lights from the paint pots: --ok, --warn and --danger."
  },
  {
    emoji: "💬", title: "Toasts, questions and modals",
    kid: "Pop-ups! You do not write HTML for these (except for modals). You call a function, and Clementine shows them. A toast is a little message that disappears by itself.",
    classes: ["cl-toast", "cl-backdrop", "cl-modal", "cl-modal-head", "cl-modal-body", "cl-modal-foot"],
    demo: [
      '<div class="cl-row">',
      '  <button class="cl-btn" data-action="kid.toast">Toast</button>',
      '  <button class="cl-btn" data-action="kid.toast.bad">Error toast</button>',
      '  <button class="cl-btn" data-action="kid.confirm">Ask</button>',
      '  <button class="cl-btn cl-btn-danger" data-action="kid.confirm.danger">Ask (danger)</button>',
      '  <button class="cl-btn" data-action="kid.alert">Tell</button>',
      '  <button class="cl-btn cl-btn-primary" data-action="kid.modal">Open modal</button>',
      '</div>'
    ].join("\n"),
    code: [
      'Clementine.toast("Saved!");                                  // disappears by itself',
      'Clementine.toast("Oops.", { tone: "danger" });               // a red one',
      'Clementine.confirm("Apply this change?").then((ok) => { ... });',
      'Clementine.confirm("Cannot undo!", { danger: true });        // red OK button',
      'Clementine.alert("Just so you know.");',
      '',
      '// A modal is HTML in body.html (see the Deadlines example),',
      '// opened with  app.modal.open("my-modal-id")'
    ].join("\n"),
    tip: "Inside an action, toast and confirm are handed to you: ({ toast, confirm }) => ... A button can also ask by itself: data-confirm=\"Sure?\"."
  },
  {
    emoji: "🎨", title: "Icons",
    kid: "Little pictures drawn with lines. They take the colour of the text around them, so they follow the palette too.",
    classes: ["cl-icon"],
    demo: '<div class="kid-icons">' + Object.keys(Clementine.icons).map((n) => '<span>' + ic(n) + n + '</span>').join("") + '</div>',
    code: [
      '// in JavaScript, inside html`...`:',
      'html`<button class="cl-btn">${Clementine.icon("plus")} Add</button>`'
    ].join("\n")
  }
];

/* ---------- the paint pots ---------- */
const POTS = [
  ["Backgrounds", [["bg", "the wall"], ["surface", "paper that cards sit on"], ["surface-2", "a slightly darker paper"]]],
  ["Words", [["text", "main words"], ["text-2", "quieter, still readable"], ["text-3", "faint: placeholders only"]]],
  ["The star colour", [["primary", "buttons, links, highlights"], ["primary-soft", "a pale tint of it"], ["primary-soft-b", "the tint's border"]]],
  ["Traffic lights", [["danger", "red: errors"], ["warn", "amber: careful"], ["ok", "green: good"]]]
];

/* ---------- the Snack Votes makeover (the same code as the real Snack Votes app) ---------- */
const SNACKS = [{ id: "a", name: "Cookie", votes: 5 }, { id: "b", name: "Apple", votes: 3 }, { id: "c", name: "Banana", votes: 1 }];

const SNACK_CSS = [
  '/* app.css: the one thing Clementine does not have, so we paint it ourselves */',
  '.vote-bar { height: 8px; margin-top: 6px; border-radius: var(--r-pill); background: var(--primary-soft); overflow: hidden; }',
  '.vote-bar > i { display: block; height: 100%; background: var(--primary); border-radius: var(--r-pill); }'
].join("\n");

const SNACK_JS = [
  'const total  = sorted.reduce((n, s) => n + s.votes, 0);',
  'const leader = total > 0 ? sorted[0].id : null;',
  '',
  'return html`',
  '  <div class="cl-notice cl-mb">${total} votes so far</div>',
  '  <ul class="cl-list">',
  '    ${sorted.map((s) => html`',
  '      <li class="cl-item${s.id === leader ? " is-flash" : ""}">',
  '        <div class="cl-item-main">',
  '          <div class="cl-item-title">${s.name}</div>',
  '          <div class="vote-bar"><i style="width: ${Math.round((s.votes / total) * 100)}%"></i></div>',
  '        </div>',
  '        ${s.id === leader ? html`<span class="cl-badge cl-badge-warn">leader</span>` : ""}',
  '        <span class="cl-badge cl-badge-primary">${s.votes} votes</span>',
  '        ... the +1 and Remove buttons, as before ...',
  '      </li>`)}',
  '  </ul>`;'
].join("\n");

/* ---------- layout lab ---------- */
const LAYOUTS = [
  ["cl-row", "Side by side. They wrap to the next line when there is no more room."],
  ["cl-stack", "Piled up top to bottom, with an even gap."],
  ["cl-grid", "A grid. It fits as many columns as there is room for."],
  ["cl-row cl-between", "Spread out: the first box goes left, the last goes right, the rest share the space."]
];

const shownCode = (demo) => demo
  .replace(/<svg class="cl-icon"[\s\S]*?<\/svg>/g, "<!-- icon -->")
  .replace(/ data-action="kid\.[a-z.]+"/g, "");

Clementine.createApp({
  id: "styles-for-kids",
  name: "Clementine Styles for Kids",
  shell: { logo: "🍊", version: "guide" },
  sync: false,

  state: {
    lab: { primary: false, danger: false, ghost: false, sm: false, block: false },
    layout: "cl-row",
    grow: false,
    pretty: true
  },
  persist: { ephemeral: ["lab", "layout", "grow", "pretty"] },

  render: {
    /* The palette bar. It reads the theme, which is not part of "state", so it is repainted by onStart's subscription. */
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

    lab({ state, html }) {
      const on = state.lab, names = { primary: "cl-btn-primary", danger: "cl-btn-danger", ghost: "cl-btn-ghost", sm: "cl-btn-sm", block: "cl-btn-block" };
      const cls = ["cl-btn"].concat(Object.keys(names).filter((k) => on[k]).map((k) => names[k])).join(" ");
      return html`<div class="kid-demo">
        <div class="cl-row">
          ${Object.keys(names).map((k) => html`<label class="cl-check"><input type="checkbox" data-action="kid.lab" data-key="${k}" ${on[k] ? "checked" : ""}> ${names[k]}</label>`)}
        </div>
        <div><button type="button" class="${cls}">Tap me</button></div>
        <pre class="kid-code">&lt;button class="${cls}"&gt;Tap me&lt;/button&gt;</pre>
        ${on.primary && on.danger ? html`<div class="cl-notice is-warn">Both <code>primary</code> and <code>danger</code> are on, and they fight over the colour! The one written <b>later</b> in the CSS file wins, and that is <code>danger</code>.</div>` : ""}
      </div>`;
    },

    tokens({ html }) {
      const root = getComputedStyle(document.documentElement);
      const hex = (n) => root.getPropertyValue("--" + n).trim();
      return html`${POTS.map(([title, pots]) => html`
        <div class="kid-group-title">${title}</div>
        <div class="kid-pots">${pots.map(([n, what]) => html`
          <div class="kid-pot"><i style="background: var(--${n})"></i><div><code>--${n}</code><br>${hex(n)}<br><span class="cl-muted">${what}</span></div></div>`)}
        </div>`)}`;
    },

    tour({ html }) {
      return html`${TOUR.map((c) => html`
        <section class="cl-card">
          <div class="cl-card-head"><h3>${c.emoji} ${c.title}</h3></div>
          <div class="cl-card-body kid-prose">
            <p>${c.kid}</p>
            <div class="kid-demo">${html.raw(c.demo)}</div>
            <div class="kid-classes">${c.classes.map((k) => html`<span class="cl-badge cl-badge-primary">${k}</span>`)}</div>
            <pre class="kid-code">${c.code || shownCode(c.demo)}</pre>
            ${c.tip ? html`<div class="cl-notice"><b>Good to know:</b> ${c.tip}</div>` : ""}
          </div>
        </section>`)}`;
    },

    layout({ state, html }) {
      const cls = state.layout, hint = LAYOUTS.filter((l) => l[0] === cls)[0][1];
      const box = (txt, extra) => html`<div class="kid-box${extra ? " cl-grow" : ""}">${txt}</div>`;
      return html`<div class="cl-stack">
        <div class="cl-chips" role="group" aria-label="Layout">
          ${LAYOUTS.map(([c]) => html`<button type="button" class="cl-chip" data-action="kid.layout" data-name="${c}" aria-pressed="${String(c === cls)}">${c}</button>`)}
        </div>
        <label class="cl-check"><input type="checkbox" data-action="kid.grow" ${state.grow ? "checked" : ""}> Give box 2 the <code>cl-grow</code> sticker (it takes all the spare room)</label>
        <div class="kid-boxes"><div class="${cls}">${box("1")}${box("Box 2", state.grow)}${box("3")}${box("4")}</div></div>
        <div class="cl-notice">${hint}</div>
        <pre class="kid-code">&lt;div class="${cls}"&gt;
  &lt;div&gt;1&lt;/div&gt; &lt;div${state.grow ? ' class="cl-grow"' : ""}&gt;Box 2&lt;/div&gt; &lt;div&gt;3&lt;/div&gt; &lt;div&gt;4&lt;/div&gt;
&lt;/div&gt;</pre>
      </div>`;
    },

    snackdemo({ state, html }) {
      const sorted = SNACKS.slice().sort((a, b) => b.votes - a.votes);
      const total = sorted.reduce((n, s) => n + s.votes, 0), leader = sorted[0].id;
      const buttons = html`<button type="button" class="cl-btn cl-btn-sm">+1</button><button type="button" class="cl-btn cl-btn-sm cl-btn-danger">Remove</button>`;
      const plain = html`<ul class="cl-list">${sorted.map((s) => html`
        <li class="cl-item"><span class="cl-item-title cl-grow">${s.name}</span><span class="cl-badge cl-badge-primary">${s.votes} votes</span>${buttons}</li>`)}</ul>`;
      const pretty = html`<div class="cl-notice cl-mb">${total} votes so far</div>
        <ul class="cl-list">${sorted.map((s) => html`
          <li class="cl-item${s.id === leader ? " is-flash" : ""}">
            <div class="cl-item-main"><div class="cl-item-title">${s.name}</div><div class="vote-bar"><i style="width: ${Math.round((s.votes / total) * 100)}%"></i></div></div>
            ${s.id === leader ? html`<span class="cl-badge cl-badge-warn">leader</span>` : ""}
            <span class="cl-badge cl-badge-primary">${s.votes} votes</span>${buttons}
          </li>`)}</ul>`;
      return html`<div class="cl-stack">
        <label class="cl-check"><input type="checkbox" data-action="kid.pretty" ${state.pretty ? "checked" : ""}> Dress it up!</label>
        <div class="kid-demo">${state.pretty ? pretty : plain}</div>
        <p class="cl-muted">(The buttons are just for show here. Try the real thing in the first guide.)</p>
        <h3>The code</h3>
        <p>Inside <code>render</code> in <code>app.js</code>:</p>
        <pre class="kid-code">${SNACK_JS}</pre>
        <p>And the only new CSS, in <code>app.css</code>. See how it dips into the pots? <b>Switch palette at the top</b>: the bars follow!</p>
        <pre class="kid-code">${SNACK_CSS}</pre>
      </div>`;
    }
  },

  actions: {
    "kid.mode": ({ app, data }) => app.theme.set({ mode: data.mode }),
    "kid.palette": ({ app, data }) => app.theme.set({ palette: data.name }),
    "kid.lab": ({ state, data, value }) => { state.lab[data.key] = !!value; },
    "kid.layout": ({ state, data }) => { state.layout = data.name; },
    "kid.grow": ({ state, value }) => { state.grow = !!value; },
    "kid.pretty": ({ state, value }) => { state.pretty = !!value; },

    // chips and segmented buttons in the tour: flip aria-pressed right on the element
    "kid.toggle": ({ el }) => { el.setAttribute("aria-pressed", String(el.getAttribute("aria-pressed") !== "true")); },
    "kid.seg": ({ el }) => { Array.prototype.forEach.call(el.parentNode.children, (b) => b.setAttribute("aria-pressed", String(b === el))); },

    "kid.toast": ({ toast }) => { toast("Saved. This is a toast."); },
    "kid.toast.bad": ({ toast }) => { toast("Something went wrong.", { tone: "danger" }); },
    "kid.confirm": ({ confirm, toast }) => confirm("Apply this change?").then((ok) => toast(ok ? "Confirmed" : "Cancelled")),
    "kid.confirm.danger": ({ confirm, toast }) => confirm("This cannot be undone.", { danger: true }).then((ok) => toast(ok ? "Deleted" : "Kept")),
    "kid.alert": () => Clementine.alert("Just so you know."),
    "kid.modal": ({ app }) => { app.modal.open("demo-modal"); }
  },

  onStart(app) {
    // The palette bar and the paint pots depend on the theme, which is not in state: repaint when it changes.
    app.theme.subscribe(() => app.render());
  }
});

/* Clementine Herbarium, Looks. The static text is in body.html. The live parts (sticker lab, paint pots,
   tour of ready-made looks, layout lab, Snack Votes makeover) are frames painted below. All their state is
   ephemeral (stays on this device), so nothing is saved or synced. */

const ic = (name) => String(Clementine.icon(name));

/* ---------- the component tour: one entry per component ---------- */
// `demo` is real markup. It is shown live AND printed (escaped) as the code, so the two can never disagree.
// `code` replaces the printed code for components you create from JavaScript.
const TOUR = [
  {
    title: "Buttons",
    kid: "Buttons are things you tap. Start with cl-btn. Add another sticker to make it louder, quieter or smaller.",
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
    tip: "Primary is the one main thing to do. Danger means careful, this deletes. An icon-only button needs an aria-label (chapter 7)."
  },
  {
    title: "Cards",
    kid: "A card is a piece of paper with round corners and a soft shadow. Put things on it so they feel like one group.",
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
    title: "Lists",
    kid: "A cl-list is a tidy column. Each cl-item is one row. Two special rows: is-done crosses a row off, and is-flash makes it glow.",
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
    title: "Forms",
    kid: "Wrap each box in a cl-field. You get a label on top, a roomy box, and room for hints and errors. You do not style the box yourself. (A bare <input> outside a cl-field, with no cl-input, stays unstyled.)",
    demo: [
      '<div class="cl-stack">',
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
      '  <label class="cl-check"><input type="checkbox" checked> A check box</label>',
      '</div>'
    ].join("\n"),
    tip: "Text in a box is 16px on purpose. Smaller text makes some phones zoom in when you tap the box."
  },
  {
    title: "Chips and segmented buttons",
    kid: "Chips are little pills that switch on and off. A segmented control is a row of joined buttons for picking one. Both look \"on\" when they have aria-pressed=\"true\".",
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
    tip: "Clementine only paints the \"on\" look. You write the action that flips aria-pressed. Day, Week and Month allow only one because this page has an action that switches the others off."
  },
  {
    title: "Badges, dots and notices",
    kid: "Small signals. A badge is a tiny label. A dot is a status light. A notice is a box with a message.",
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
    ].join("\n")
  },
  {
    title: "Icons",
    kid: "Icons are little pictures drawn with lines. They take the colour of the text around them, so they follow the palette too.",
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

/* ---------- the Snack Votes makeover ---------- */
const SNACKS = [{ id: "a", name: "Cookie", votes: 5 }, { id: "b", name: "Apple", votes: 3 }, { id: "c", name: "Banana", votes: 1 }];

// the same two rules as app.css, so what the guide prints is what the guide uses
const SNACK_CSS = [
  '/* a vote bar: Clementine has none, so paint your own from the paint pots */',
  '.vote-bar { height: 8px; margin-top: 6px; border-radius: var(--r-pill); background: var(--primary-soft); overflow: hidden; }',
  '.vote-bar > i { display: block; height: 100%; background: var(--primary); border-radius: var(--r-pill); transition: width 0.25s; }'
].join("\n");

// replaces the last return of render in apps/snack-votes/app.js. `sorted` and `html` come from Basics.
const SNACK_JS = [
  '    const total = sorted.reduce((n, s) => n + s.votes, 0);   // reduce adds the votes up',
  '    const leader = total > 0 ? sorted[0].id : null;   // nobody leads at 0 votes',
  '',
  '    return html`',
  '      <div class="cl-notice cl-mb">${total} votes so far</div>',
  '      <ul class="cl-list">',
  '        ${sorted.map((s) => html`',
  '          <li class="cl-item${s.id === leader ? " is-flash" : ""}">',
  '            <div class="cl-item-main">',
  '              <div class="cl-item-title">${s.name}</div>',
  '              <div class="vote-bar"><i style="width: ${total ? Math.round((s.votes / total) * 100) : 0}%"></i></div>',
  '            </div>',
  '            ${s.id === leader ? html`<span class="cl-badge cl-badge-warn">leader</span>` : ""}',
  '            <span class="cl-badge cl-badge-primary">${s.votes} votes</span>',
  '            <button type="button" class="cl-btn cl-btn-sm"',
  '                    data-action="snack.vote" data-id="${s.id}">+1</button>',
  '            <button type="button" class="cl-btn cl-btn-sm cl-btn-danger"',
  '                    data-action="snack.remove" data-id="${s.id}"',
  '                    aria-label="Remove ${s.name}">Remove</button>',
  '          </li>`)}',
  '      </ul>`;'
].join("\n");

/* ---------- layout lab ---------- */
const LAYOUTS = [
  ["cl-row", "Side by side. They wrap to the next line when there is no more room."],
  ["cl-stack", "Piled up top to bottom, with an even gap."],
  ["cl-grid", "A grid. It fits as many columns as there is room for."],
  ["cl-row cl-between", "Spread out: the first box goes left, the last goes right, and the rest share the space. (cl-grow works here too.)"]
];

const shownCode = (demo) => demo
  .replace(/<svg class="cl-icon"[\s\S]*?<\/svg>/g, "<!-- icon -->")
  .replace(/ data-action="kid\.[a-z.]+"/g, "");

herbariumApp({
  guide: 2,

  state: {
    lab: { primary: false, danger: false, ghost: false, sm: false, block: false },
    layout: "cl-row",
    grow: false,
    pretty: true,
    zero: false,
    panel: { box: false, round: false, clip: false, flex: false, tint: false }
  },
  persist: { ephemeral: ["lab", "layout", "grow", "pretty", "zero", "panel"] },

  render: {
    lab({ state, html }) {
      const on = state.lab, names = { primary: "cl-btn-primary", danger: "cl-btn-danger", ghost: "cl-btn-ghost", sm: "cl-btn-sm", block: "cl-btn-block" };
      const cls = ["cl-btn"].concat(Object.keys(names).filter((k) => on[k]).map((k) => names[k])).join(" ");
      // the colour stickers in the order they are written in Clementine's CSS
      const colours = ["primary", "danger", "ghost"].filter((k) => on[k]);
      return html`<div class="kid-demo">
        <div class="cl-row">
          ${Object.keys(names).map((k) => html`<label class="cl-check"><input type="checkbox" data-action="kid.lab" data-key="${k}" ${on[k] ? "checked" : ""}> ${names[k]}</label>`)}
        </div>
        <div><button type="button" class="${cls}">Tap me</button></div>
        <pre class="kid-code">&lt;button class="${cls}"&gt;Tap me&lt;/button&gt;</pre>
        ${colours.length > 1 ? html`<div class="cl-notice is-warn">${colours.length} colour stickers are on, and they overlap! Each sticker wins only the things it <b>sets</b>. <code>primary</code> and <code>danger</code> both set the background and the text colour, so the later one in Clementine's CSS wins both (it does not matter which you tick first or write first in class). <code>ghost</code> sets only the background, border and shadow, so with <code>primary</code> you get white text on a see-through background: switch on <code>ghost</code> and <code>primary</code> and see.</div>` : ""}
      </div>`;
    },

    pots({ html }) {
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
          <div class="cl-card-head"><h3>${c.title}</h3></div>
          <div class="cl-card-body kid-prose">
            <p>${c.kid}</p>
            <div class="kid-demo">${html.raw(c.demo)}</div>
            <pre class="kid-code">${c.code || shownCode(c.demo)}</pre>
            ${c.tip ? html`<div class="cl-notice is-ok"><b>Good to know.</b> ${c.tip}</div>` : ""}
          </div>
        </section>`)}`;
    },

    layout({ state, html }) {
      const cls = state.layout, hint = LAYOUTS.filter((l) => l[0] === cls)[0][1];
      const canGrow = cls === "cl-row" || cls === "cl-row cl-between", grow = canGrow && state.grow;     // cl-grow works in any row, but not in cl-stack or cl-grid
      const box = (txt, extra) => html`<div class="kid-box${extra ? " cl-grow" : ""}">${txt}</div>`;
      return html`<div class="cl-stack">
        <div class="cl-chips" role="group" aria-label="Layout">
          ${LAYOUTS.map(([c]) => html`<button type="button" class="cl-chip" data-action="kid.layout" data-name="${c}" aria-pressed="${String(c === cls)}">${c}</button>`)}
        </div>
        <label class="cl-check"><input type="checkbox" data-action="kid.grow" ${grow ? "checked" : ""} ${canGrow ? "" : "disabled"}> Give box 2 the <code>cl-grow</code> sticker</label>
        <div class="kid-boxes"><div class="${cls}">${box("1")}${box("Box 2", grow)}${box("3")}${box("4")}</div></div>
        <div class="cl-notice">${hint}${canGrow ? " With cl-grow, box 2 takes all the spare room." : " cl-grow does nothing in a cl-stack or a cl-grid, so pick one of the rows to try it."}</div>
        <pre class="kid-code">&lt;div class="${cls}"&gt;
  &lt;div&gt;1&lt;/div&gt; &lt;div${grow ? ' class="cl-grow"' : ""}&gt;Box 2&lt;/div&gt; &lt;div&gt;3&lt;/div&gt; &lt;div&gt;4&lt;/div&gt;
&lt;/div&gt;</pre>
      </div>`;
    },

    "panel-lab"({ state, html }) {
      const f = state.panel;
      const on = Object.keys(f).filter((k) => f[k]);
      const cls = "pl" + on.map((k) => " pl-" + k).join("");
      const item = (key, label) => html`<label class="cl-check"><input type="checkbox" data-action="kid.pl" data-key="${key}" ${f[key] ? "checked" : ""}> <span>${label}</span></label>`;
      const panel = ["  background: var(--surface);"];
      if (f.box) panel.push("  border: 1px solid var(--border);");
      if (f.round) panel.push("  border-radius: var(--r-md);");
      if (f.clip) panel.push("  overflow: hidden;");
      const head = ["  padding: 10px 12px;"];
      if (f.flex) head.push("  display: flex;", "  align-items: center;", "  justify-content: space-between;", "  gap: 8px;");
      if (f.tint) head.push("  background: var(--primary-soft);", "  border-bottom: 1px solid var(--primary-soft-b);");
      const css = ".panel {\n" + panel.join("\n") + "\n}\n.panel-head {\n" + head.join("\n") + "\n}";
      const corners = f.round && f.tint && !f.clip;
      return html`<div class="cl-stack">
        <div class="cl-row">
          ${item("box", "Border")} ${item("round", "Rounded corners")} ${item("clip", "Clip (overflow: hidden)")} ${item("flex", "Row (flexbox)")} ${item("tint", "Header colour")}
        </div>
        <div class="kid-demo"><div class="${cls}">
          <div class="pl-head"><h4 class="pl-title">Vitals</h4><button type="button" class="cl-btn cl-btn-sm">Fold</button></div>
          <div class="pl-body">Pulse 62, temperature 36.6.</div>
        </div></div>
        ${corners ? html`<div class="cl-notice is-warn"><b>Look at the top corners.</b> The header colour pokes out over the rounded corners. Switch on <b>Clip</b> to trim it.</div>` : ""}
        <pre class="kid-code">${css}</pre>
      </div>`;
    },

    snackdemo({ state, html }) {
      // pretend nobody has voted: the vote bars must stay empty, not full
      const snacks = SNACKS.map((s) => Object.assign({}, s, { votes: state.zero ? 0 : s.votes }));
      const sorted = snacks.sort((a, b) => b.votes - a.votes);
      const total = sorted.reduce((n, s) => n + s.votes, 0), leader = total > 0 ? sorted[0].id : null;
      const buttons = html`<button type="button" class="cl-btn cl-btn-sm">+1</button><button type="button" class="cl-btn cl-btn-sm cl-btn-danger">Remove</button>`;
      const plain = html`<ul class="cl-list">${sorted.map((s) => html`
        <li class="cl-item"><span class="cl-item-title cl-grow">${s.name}</span><span class="cl-badge cl-badge-primary">${s.votes} votes</span>${buttons}</li>`)}</ul>`;
      const pretty = html`<div class="cl-notice cl-mb">${total} votes so far</div>
        <ul class="cl-list">${sorted.map((s) => html`
          <li class="cl-item${s.id === leader ? " is-flash" : ""}">
            <div class="cl-item-main"><div class="cl-item-title">${s.name}</div><div class="vote-bar"><i style="width: ${total ? Math.round((s.votes / total) * 100) : 0}%"></i></div></div>
            ${s.id === leader ? html`<span class="cl-badge cl-badge-warn">leader</span>` : ""}
            <span class="cl-badge cl-badge-primary">${s.votes} votes</span>${buttons}
          </li>`)}</ul>`;
      return html`<div class="cl-stack">
        <div class="cl-row">
          <label class="cl-check"><input type="checkbox" data-action="kid.pretty" ${state.pretty ? "checked" : ""}> Dress it up</label>
          <label class="cl-check"><input type="checkbox" data-action="kid.zero" ${state.zero ? "checked" : ""}> Pretend nobody has voted yet</label>
        </div>
        <div class="kid-demo">${state.pretty ? pretty : plain}</div>
        <p class="cl-muted">The buttons do nothing here. Try the real ones in Basics.</p>
        <h3>The code</h3>
        <p>First, the artist. In <code>apps/snack-votes/app.js</code>, <b>replace the last <code>return</code></b> of <code>render</code> with this. Keep the <code>sorted</code> line above it.</p>
        <p class="kid-file">apps/snack-votes/app.js</p>
        <pre class="kid-code">${SNACK_JS}</pre>
        <div class="cl-notice is-warn"><b>⚠️ Careful.</b> With no votes the total is 0, and 0 divided by 0 is not a number (<code>NaN</code>). The bar would fill up. The <code>total ? ... : 0</code> guard keeps it empty.</div>
        <p>Then the only new CSS. <b>Add it to the end</b> of <code>apps/snack-votes/app.css</code>. It dips into the pots, so the bars follow the palette.</p>
        <p class="kid-file">apps/snack-votes/app.css</p>
        <pre class="kid-code">${SNACK_CSS}</pre>
      </div>`;
    }
  },

  actions: {
    "kid.lab": ({ state, data, value }) => { state.lab[data.key] = !!value; },
    "kid.layout": ({ state, data }) => { state.layout = data.name; },
    "kid.grow": ({ state, value }) => { state.grow = !!value; },
    "kid.pretty": ({ state, value }) => { state.pretty = !!value; },
    "kid.zero": ({ state, value }) => { state.zero = !!value; },
    "kid.pl": ({ state, data, value }) => { state.panel[data.key] = !!value; },

    // chips and segmented buttons in the tour: flip aria-pressed right on the element. Clementine only paints the look.
    "kid.toggle": ({ el }) => { el.setAttribute("aria-pressed", String(el.getAttribute("aria-pressed") !== "true")); },
    "kid.seg": ({ el }) => { Array.prototype.forEach.call(el.parentNode.children, (b) => b.setAttribute("aria-pressed", String(b === el))); }
  }
});

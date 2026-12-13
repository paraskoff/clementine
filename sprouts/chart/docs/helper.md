# The `el(tag, attrs, children)` helper

Companion to [chart-bugs.md](chart-bugs.md) ([A3](chart-bugs.md#a3-string-concatenation-is-the-only-intermediate-form), [#3](chart-bugs.md#3-text-is-not-escaped), [#4](chart-bugs.md#4-attribute-values-are-unquoted), [#14](chart-bugs.md#14-float-noise-and-tests)), [axis.md](axis.md) and [layout.md](layout.md). The code is a design sketch and has not been run.

## 1. Where it stands today

[js/specs/helper.js](clementine/sprouts/chart/js/specs/helper.js) already has a placeholder:

```js
function svgEl(tag, attrs, children) {
    return ``;
}
```

Nothing calls it yet. The renderers still build strings by hand. `sprout.json` loads `helper.js` before every spec and renderer file, so anything defined there is already visible to all of them (the files share one global scope).

Two naming notes:

- The documents call it `el()` as shorthand. In the code it is `svgEl`. **Keep the longer name.** With a shared global scope, a function called `el` or `text` is easy to collide with another file's variable (this is the [A7](chart-bugs.md#a7-script-order-loading-and-shared-names) concern).
- `chart.old.js` also has a variable called `el` (line 182). It is a different file, so there is no clash, but it is another reason to avoid the short name.

## 2. What problem it solves

All of these bugs have one cause: output is built by pasting values into template strings, and nothing sits between the value and the markup.

| Symptom | Today | With the helper |
|---------|-------|-----------------|
| Dash pattern broken (#4) | `stroke-dasharray=${d}` gives `stroke-dasharray=5 3` | Always `stroke-dasharray="5 3"` |
| Markup injection (#3) | Title `A < B & <script>` is pasted as is | Written as `A &lt; B &amp; &lt;script&gt;` |
| Rendered text "null" (#9) | `${null}` | `null` / `undefined` children are skipped |
| `NaN` or `undefined` in coordinates (#6) | `y1=undefined` written silently | Throws, naming the attribute |
| `143.33333333333334` (#14) | Raw floats | `143.33` |
| Class typo `class"chart"` (prototype) | A missing `=` is invisible | Impossible: the helper writes the syntax |

So the helper has four jobs: **quote, escape, format numbers, and refuse bad values.** Because every renderer calls it, the rules exist in one place.

## 3. The central design choice: what does it return?

### Option A: return a string right away (matches the stub)

```js
svgEl("g", {}, [svgEl("line", {...}), svgEl("text", {}, "hello <b>")])
```

The problem is **children**. By the time a child reaches the parent it is just a string, and the parent cannot tell whether it is already-built markup (`<line .../>`, must not be escaped again) or plain text (`hello <b>`, must be escaped). Either text is left unescaped, which is the original bug, or markup is escaped twice and shows up as literal `&lt;line`. The usual workaround is a "safe string" wrapper class, which is a node type under another name.

### Option B: return a plain node object, serialize once (recommended)

```js
{ tag: "line", attrs: { x1: 0, ... }, children: [] }
```

- A child that is an object is markup. A child that is a string or number is text and is always escaped. There is no ambiguity.
- Renderers (layers) return arrays of nodes. `SvgSynthesizer` calls `serialize(root)` **once** at the end. All escaping happens in that one function.
- Tests can assert on structure (`layer(spec, layout)` returns nodes; check `tag` and `attrs.x1`) without parsing strings.
- The same tree can later be turned into real DOM nodes (`toDom(node)` using `document.createElementNS`) if `render()` should return an element. That is the decision flagged in [#13](chart-bugs.md#13-api-clutter), and Option B leaves it open.

The cost is a second function (`serialize`) and a few extra lines. It is still far from a scene graph: a node is three fields with no methods.

### Option C: build DOM directly

`document.createElementNS` plus `setAttribute` and `textContent` escape automatically. It needs a DOM, so pure-JS tests and server-side rendering stop working, and `render()` would have to return an element. Not recommended while `render()` returns a string.

The rest of this note assumes Option B.

## 4. The behavior, rule by rule

### Tag names

Allow only `[A-Za-z][A-Za-z0-9-]*` (or a fixed set: `svg g rect line path circle text title desc clipPath defs`). Throw otherwise. The tag is always written by code, never by the user, so this is cheap protection against a typo or a bad variable.

### Attributes

| Value | Result |
|-------|--------|
| `undefined`, `null`, `false` | Attribute is skipped. This is what makes `transform: g.rotateTitle ? "rotate(...)" : undefined` in [axis.md](axis.md) work without an `if`. |
| number | Must be finite, otherwise throws (`Attribute "y1" on <line> is NaN`). Rounded to 2 decimals, trailing zeros removed, `-0` written as `0`. |
| string | Escaped, then always wrapped in double quotes. |
| `true` | Throws. SVG has almost no boolean attributes; write the string you mean. |
| array on `class` | Joined with spaces after dropping falsy entries: `class: ["cl-chart-axis", horizontal && "cl-chart-axis--bottom"]`. |
| object on `style` | Becomes `name: value;` pairs. See below. |

Attribute **names** are checked against `^[A-Za-z_:][-A-Za-z0-9_:.]*$`. A key from outside the code (for example a column name from data) cannot then close the tag or add an `onload`.

**Do not convert camelCase to kebab-case.** It looks convenient (`strokeWidth` → `stroke-width`), but SVG has camelCase attributes of its own (`viewBox`, `clipPath` is an element). Pass names exactly as SVG spells them and quote the hyphenated ones: `{ "stroke-width": 2, viewBox: "0 0 360 180" }`.

Attribute order is insertion order. That keeps the output stable for golden-SVG tests.

### Escaping

| Context | Characters replaced |
|---------|---------------------|
| Attribute value | `& < > " '` |
| Text node | `& < >` |

One function per context, both private to the helper:

```js
const escapeAttr = s => String(s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const escapeText = s => String(s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
```

`&` must be replaced first, or the `&` in the other replacements gets escaped again.

Also remove control characters that are illegal in XML (`\u0000`–`\u0008`, `\u000B`, `\u000C`, `\u000E`–`\u001F`): they make the whole SVG fail to parse, and a title copied from a document can contain them.

### Numbers

```js
function formatNumber(n, attr) {
    if (!Number.isFinite(n)) throw new TypeError(`Attribute "${attr}" must be a finite number, got ${n}`);
    const r = Math.round(n * 100) / 100;
    return String(r === 0 ? 0 : r);      // r === 0 also catches -0
}
```

`String(1.5)` is `"1.5"` and `String(2)` is `"2"`, so trailing zeros need no extra work. Large or tiny values could give exponent notation (`1e-7`); with rounding to 2 decimals that only happens above `1e21`, so it is not a concern for pixel coordinates.

Throwing on `NaN` is a deliberate design point: today a level on a chart without a Y axis writes `y1=undefined` into the SVG with no error ([#6](chart-bugs.md#6-missing-or-invalid-input-fails-confusingly)). With the helper, the same mistake fails at the first bad attribute and names it. If a message that points at the layer is wanted, the layer can catch and rethrow.

Rounding applies to **every numeric attribute**, including `stroke-width` and `opacity`. 2 decimals is fine for those. For a path's `d` string the numbers are inside a string, so the `toPath(points)` helper must call `formatNumber` itself; document that next to it.

### The `style` attribute and CSS custom properties

[A10](chart-bugs.md#a10-css-organization) proposes writing data colors as `style="--series-color: #2563eb"`. Accept an object so the helper builds and checks the string:

```js
svgEl("path", { class: "cl-chart-series-line", style: { "--series-color": s.color } })
// → <path class="cl-chart-series-line" style="--series-color: #2563eb"/>
```

Escaping for XML is not enough here. A color value of `red; background: url(//evil/x)` is legal inside the quotes and adds a second declaration. So for style values, **reject** `;`, `{`, `}`, `<`, `>` and `url(` and throw. Better still, validate colors once in the normalize step ([A5](chart-bugs.md#a5-two-configuration-paths-and-scattered-defaults)), so the helper check is the second line of defense and not the only one.

### Children

Accepts a single child or an array, nested arrays allowed (they are flattened, so `[line, ticks.map(...)]` works without `.flat()`).

| Child | Result |
|-------|--------|
| node object | Serialized as markup |
| string | Text, escaped |
| number | Text, formatted with `formatNumber` |
| `null`, `undefined`, `false` | Skipped. `cond && svgEl(...)` works. |
| anything else (a function, a bare `true`) | Throws |

There is **no raw-markup escape hatch.** If a case appears that really needs one, add an explicit `rawMarkup(str)` then, so each use is easy to find with a search.

A bare string being "text" makes the separate `text()` helper from the earlier notes unnecessary: `svgEl("text", { x, y }, label)` already escapes `label`. Where `text(label)` appears in the other documents, read it as just `label`.

### Serialization

```js
function serialize(node) {
    if (typeof node === "string") return escapeText(node);
    const attrs = Object.entries(node.attrs).map(([k, v]) => ` ${k}="${escapeAttr(v)}"`).join("");  // svgEl stored checked values; escaping happens only here
    if (node.children.length === 0) return `<${node.tag}${attrs}/>`;
    return `<${node.tag}${attrs}>${node.children.map(serialize).join("")}</${node.tag}>`;
}
```

Validation and escaping can happen in `svgEl` (when the node is built, so errors point at the line that built it) or in `serialize` (a single place). Doing the **checks at build time and the escaping at serialize time** is a good split: a bad value fails where it was created, and escaping stays in exactly one function. In this variant `svgEl` stores the cleaned attribute values (numbers already formatted, `undefined` removed) and `serialize` calls `escapeAttr` / `escapeText`.

## 5. A sketch of the whole helper

```js
const SVG_TAG = /^[A-Za-z][A-Za-z0-9-]*$/;
const ATTR_NAME = /^[A-Za-z_:][-A-Za-z0-9_:.]*$/;
const UNSAFE_CSS = /[;{}<>]|url\(/i;

function svgEl(tag, attrs = {}, children = []) {
    if (!SVG_TAG.test(tag)) throw new TypeError(`Invalid tag name: ${tag}`);
    const clean = {};
    for (const [name, value] of Object.entries(attrs)) {
        if (!ATTR_NAME.test(name)) throw new TypeError(`Invalid attribute name on <${tag}>: ${name}`);
        if (value === undefined || value === null || value === false) continue;
        clean[name] = attrValue(tag, name, value);
    }
    return { tag, attrs: clean, children: normalizeChildren(tag, children) };
}

function attrValue(tag, name, v) {
    if (typeof v === "number") return formatNumber(v, `${name} on <${tag}>`);
    if (typeof v === "string") return v;
    if (name === "class" && Array.isArray(v)) return v.filter(Boolean).join(" ");
    if (name === "style" && typeof v === "object") return styleString(tag, v);
    throw new TypeError(`Attribute "${name}" on <${tag}> has unsupported value: ${v}`);
}

function styleString(tag, obj) {
    return Object.entries(obj)
        .filter(([, v]) => v !== undefined && v !== null && v !== false)
        .map(([k, v]) => {
            const s = typeof v === "number" ? formatNumber(v, k) : String(v);
            if (UNSAFE_CSS.test(s) || UNSAFE_CSS.test(k)) throw new TypeError(`Unsafe style value for ${k} on <${tag}>`);
            return `${k}: ${s}`;
        }).join("; ");
}

function normalizeChildren(tag, children) {
    return [children].flat(Infinity).flatMap(c => {
        if (c === undefined || c === null || c === false) return [];
        if (typeof c === "number") return [formatNumber(c, `child of <${tag}>`)];
        if (typeof c === "string" || (typeof c === "object" && typeof c.tag === "string")) return [c];
        throw new TypeError(`Unsupported child of <${tag}>: ${c}`);
    });
}
```

About 50 lines including `serialize`, and it replaces the escaping, quoting and rounding that would otherwise be repeated in every renderer.

## 6. Before and after

**How `svgEl` and `serialize` work together (end to end):**

`svgEl` runs while the tree is built. It checks values, drops empty ones, formats numbers and returns a plain node. `serialize` runs once at the end and turns the finished tree into a string, escaping as it goes.

```js
const tree = svgEl("svg", { class: "cl-chart", viewBox: "0 0 360 180" }, [
    svgEl("text", { class: "cl-chart-title", x: 180, y: 14 }, "A < B & C"),
    svgEl("line", {
        class: ["cl-chart-level", true && "cl-chart-level--dashed"],
        stroke: "#16A34A", "stroke-dasharray": "5 3",
        x1: 42, y1: 143.33333333333334, x2: 340, y2: 143.33333333333334,
        opacity: undefined
    }),
    false && svgEl("g", {})
]);
```

Step 1, what `svgEl` returned (nothing is escaped yet, numbers are already formatted, `opacity` and the `false` child are gone):

```js
{ tag: "svg", attrs: { class: "cl-chart", viewBox: "0 0 360 180" }, children: [
    { tag: "text", attrs: { class: "cl-chart-title", x: "180", y: "14" },
      children: ["A < B & C"] },                       // still raw text
    { tag: "line", attrs: { class: "cl-chart-level cl-chart-level--dashed", stroke: "#16A34A",
                            "stroke-dasharray": "5 3", x1: "42", y1: "143.33", x2: "340", y2: "143.33" },
      children: [] }
] }
```

Step 2, `serialize(tree)` walks it once. A string child goes through `escapeText`, attribute values go through `escapeAttr`, an empty `children` array gives a self-closing tag:

```html
<svg class="cl-chart" viewBox="0 0 360 180"><text class="cl-chart-title" x="180" y="14">A &lt; B &amp; C</text><line class="cl-chart-level cl-chart-level--dashed" stroke="#16A34A" stroke-dasharray="5 3" x1="42" y1="143.33" x2="340" y2="143.33"/></svg>
```

Why the split matters: the `<line>` node is an object, so `serialize` writes it as markup. The title is a string, so `serialize` escapes it. The same function cannot confuse the two, and `&` is escaped exactly once.

And a bad value fails earlier, at `svgEl`, not at `serialize`:

```js
svgEl("line", { x1: 42, y1: NaN })
// TypeError: Attribute "y1 on <line>" must be a finite number, got NaN   ← thrown here, at the line that built it
```

**The broken dash pattern (#4):**

```js
// before (level.js style)
`<line class=${cls} stroke=${color} stroke-dasharray=${dash} x1=${x1} y1=${y} x2=${x2} y2=${y}/>`
// <line class=cl-chart-level stroke=#16A34A stroke-dasharray=5 3 x1=42 ...    ← "3" is a stray attribute

// after
svgEl("line", { class: "cl-chart-level", stroke: color, "stroke-dasharray": dash, x1, y1: y, x2, y2: y })
// <line class="cl-chart-level" stroke="#16A34A" stroke-dasharray="5 3" x1="42" .../>
```

**The title (#3 and #9):**

```js
svgEl("text", { class: "cl-chart-title", x: width / 2, y: 14 }, spec.title)    // spec.title = "A < B & <script>"
// <text class="cl-chart-title" x="180" y="14">A &lt; B &amp; &lt;script&gt;</text>

svgEl("text", { ... }, null)         // title: null → <text .../>, and the layer can return [] earlier anyway
```

**A tick (using the geometry from [axis.md](axis.md)):**

```js
const a = at(plot, g, along, 0), b = at(plot, g, along, TICK_LEN);
svgEl("line", { class: "cl-chart-axis-tick", x1: a.x, y1: a.y, x2: b.x, y2: b.y })
// x = 118.5, y = 148 → <line class="cl-chart-axis-tick" x1="118.5" y1="148" x2="118.5" y2="152"/>
```

## 7. What it deliberately does not do

- **No `<style>` or script elements,** and no event-handler attributes. `on*` attribute names pass the name pattern, so add `if (/^on/i.test(name)) throw` in `svgEl`. The chart has no reason to emit them.
- **No namespace handling.** The root `<svg>` element needs `xmlns="http://www.w3.org/2000/svg"` only when the output is saved as a standalone `.svg` file. Inline in HTML it is not required. Let the root layer add it if a standalone export is wanted.
- **No id generation.** `svgEl` only validates ids; the synthesizer creates them (see [section 8](#8-ids-the-problem-and-how-to-handle-it)).
- **No shorthands** for line/rect/circle. A `line(x1, y1, x2, y2, cls)` wrapper around `svgEl` can be added later, but only after repeated use shows which ones are worth it.

## 8. Ids: the problem and how to handle it

[layout.md](layout.md) uses `id="cl-plot-clip"` for the series clip path as an example. Ids are global in the HTML page, so two charts on one page would share the id. `url(#cl-plot-clip)` resolves to the **first** element with that id, so the second chart clips against the first chart's rectangle. It fails silently: no error, just series cut off or drawn in the wrong place when the charts have different sizes. The same applies to gradients, patterns, markers and `aria-labelledby` references.

The problem is explained in full in [ids.md](ids.md). This is not an `svgEl` concern, but `svgEl` is where the fix can be made hard to get wrong.

### Step 1: avoid ids where possible

A clip path is only needed to keep series inside the plot area. A nested `<svg x y width height>` element clips its content by default (`overflow: hidden`) and needs no id:

```js
svgEl("svg", { class: "cl-chart-plot", x: plot.x, y: plot.y, width: plot.w, height: plot.h,
               viewBox: `${plot.x} ${plot.y} ${plot.w} ${plot.h}` }, seriesNodes)
```

The `viewBox` keeps the children in chart coordinates, so the series code does not change. Use this for the plot clip. Anything that really needs an id (a gradient, a marker, a title for `aria-labelledby`) uses Step 2.

### Step 2: one prefix per render, created by the synthesizer

`SvgSynthesizer` makes a prefix once at the start of `render()` and puts a small id factory on the layout object. Layers never write an id string by hand.

```js
let renderCount = 0;                      // module level, in the shared scope: pick a unique name

function makeIds(prefix) {
    return {
        id:  name => `${prefix}-${name}`,             // "cl-chart-3-clip"
        url: name => `url(#${prefix}-${name})`,       // "url(#cl-chart-3-clip)"
        href: name => `#${prefix}-${name}`            // for <use href=...>
    };
}

// in SvgSynthesizer.render(spec):
const ids = makeIds(spec.id ?? `cl-chart-${++renderCount}`);
const layout = { ...computedLayout, ids };

// in a layer:
svgEl("clipPath", { id: layout.ids.id("clip") }, svgEl("rect", { x, y, width, height }))
svgEl("g", { "clip-path": layout.ids.url("clip") }, seriesNodes)
```

The definition and the reference both go through the same `name`, so they cannot drift apart, and a typo in one of them is caught by the check below.

### Where the prefix comes from

| Source | Good | Bad |
|--------|------|-----|
| Counter (default) | Short, readable, same output every run when reset | Not unique across separately rendered SVG strings that are later put on one page (server-side rendering, saved fragments) |
| `spec.id` (optional, caller supplied) | Stable across renders, so cached or server-rendered output keeps its ids; the caller can guarantee uniqueness | The caller can pick a duplicate |
| Random / `crypto.randomUUID()` | Unique everywhere | Different on every run, so golden-SVG tests cannot compare output; ugly markup |

Recommendation: **counter by default, `spec.id` as the override.** Validate `spec.id` in the normalize step ([A5](chart-bugs.md#a5-two-configuration-paths-and-scattered-defaults)) against `^[A-Za-z][A-Za-z0-9_-]*$`, because it ends up inside `url(#...)`. For tests, expose a way to reset the counter (or always pass `spec.id`), so the snapshots stay stable. A chart re-rendered into the same container gets a new number each time; that is harmless because the old markup is replaced.

### What `svgEl` adds

Two cheap checks, so the rule is enforced and not just documented:

- An `id` attribute value must match `^[A-Za-z][A-Za-z0-9_-]*$` (no spaces, no quotes, no `)`), and
- `serialize` (or a debug-only `validateTree(root)`) collects all `id` values and throws on a duplicate inside one chart, and on any `url(#x)` / `href="#x"` whose target does not exist. This catches both a missing prefix and a mismatched name at the first render, in the chart's own tests, and not only when a second chart appears on a page.

```js
function checkIds(root) {
    const defined = new Set(), used = [];
    (function walk(n) {
        if (typeof n === "string") return;
        for (const [k, v] of Object.entries(n.attrs)) {
            if (k === "id") {
                if (defined.has(v)) throw new Error(`Duplicate id "${v}"`);
                defined.add(v);
            }
            for (const m of String(v).matchAll(/url\(#([^)]+)\)|^#(.+)$/g)) used.push(m[1] ?? m[2]);
        }
        n.children.forEach(walk);
    })(root);
    for (const id of used) if (!defined.has(id)) throw new Error(`Reference to missing id "${id}"`);
}
```

This catches duplicates only within one chart. Two charts on one page is the cross-chart case, and that is what the prefix is for; the test for it is below.

## 9. Tests worth writing first

Because the helper is pure, its tests are short and need no DOM:

1. Attribute values are always quoted: `{ "stroke-dasharray": "5 3" }` gives `stroke-dasharray="5 3"`.
2. `<`, `>`, `&`, `"`, `'` are escaped in an attribute and (all but the quotes) in text.
3. `NaN`, `Infinity` and `undefined`-as-number throw, and the message contains the attribute name.
4. `undefined`, `null` and `false` attributes and children are skipped.
5. `143.33333333333334` becomes `143.33`; `-0` becomes `0`; `2` stays `2`.
6. Nested child arrays are flattened, and a string child is escaped once (never double-escaped).
7. An invalid tag or attribute name throws, as do `onclick` and `style` values containing `;` or `url(`.
8. An empty element is self-closing; an element with children has a closing tag.
9. Attribute order matches insertion order.
10. Ids: rendering two charts in a row gives different prefixes and no id appears in both outputs; a duplicate id or a `url(#x)` to a missing id throws; an invalid `spec.id` is rejected.

## 10. Order of work

1. Implement `svgEl`, `formatNumber`, `serialize` in `helper.js` with the tests above. Nothing else changes yet.
2. Switch `Level` first (smallest, and its dash pattern is the visible bug), then `Axis` and `SvgSynthesizer`. Take a golden-SVG snapshot before starting so the only differences are quotes, escaping and rounding.
3. Make renderers return nodes instead of strings, and have the synthesizer call `serialize` once. This is the step that turns the existing classes into the `(spec, layout) => nodes` layers from [layout.md](layout.md).

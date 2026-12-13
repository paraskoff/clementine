# Scales

Companion to [arch.md](arch.md) (stage "Scales"), [chart-bugs.md](chart-bugs.md) ([A1](chart-bugs.md#a1-specs-mix-configuration-with-derived-data), [#5](chart-bugs.md#5-tick-generation-is-wrong), [#6](chart-bugs.md#6-missing-or-invalid-input-fails-confusingly)), [layout.md](layout.md) and [axis.md](axis.md). The code is a design sketch and has not been run. It is based on reading `js/scale.js`, `js/context.js`, `js/specs/axis.js` and the prototype's `niceTicks` in `chart.old.js`.

## 1. What a scale is for

A scale answers three questions about one axis, and nothing else:

1. **Where?** `map(value)` converts a data value to a pixel coordinate along the axis.
2. **Which marks?** `ticks(count)` returns the values worth labelling, with their positions and label text.
3. **What range of data?** `domain` is the data interval (or category list) the scale covers.

It does not draw, does not know about margins or the plot rectangle (it is *given* a pixel range), and does not know which side of the chart it sits on. The same scale object serves the axis line, the grid, the series, the levels and the bands, so all of them agree on where a value is.

## 2. Today

`LinearScale` ([scale.js](clementine/sprouts/chart/js/scale.js)) is 17 lines: it stores `domain`, builds a closure over `domain` and `range` in the constructor, and exposes `interpolate(value)`. Everything else that a scale should own is somewhere else:

| Concern | Where it lives now | Problem |
|---------|--------------------|---------|
| Tick values | `AxisSpec.ticks` getter | Wrong output ([#5](chart-bugs.md#5-tick-generation-is-wrong)); spec knows about scale behavior |
| Band axis | `LinearScale([0, n])` built in `Context.configureScale`, plus `labelsOffset` in the spec | A category axis is faked as a number axis; the `0.5` is patched in elsewhere |
| Pixel range | `Context.configureScale`, duplicated for linear and band | Two copies of the plot-edge formula |
| Tick labels | `fitTickLabel` in two files | Number formatting is not tied to the step |
| Validation | none | `min >= max` divides by zero; a missing axis returns `undefined` and `NaN` reaches the SVG |
| Nice step | `niceTicks` / `tickStep` in the prototype only | Already correct there, not ported |

## 3. The interface

Every scale type has the same small surface. This is what lets `axisTicks`, `axisGrid` and the series layer be written once ([A9](chart-bugs.md#a9-axis-renderer-is-duplicated-per-orientation)).

```js
scale.type                    // "linear" | "band" (later "time", "log")
scale.domain                  // linear: [min, max]; band: ["Q1", "Q2", ...]
scale.range                   // [r0, r1] in pixels; r0 > r1 is allowed (inverted Y)
scale.map(value)              // data value -> pixel. Always a finite number or it throws
scale.ticks(count)            // -> [{ value, position, label }, ...]
scale.withRange([r0, r1])     // -> a new scale with the same domain and the given range
```

Decisions behind the surface:

- **`ticks()` depends on the domain only, never on the range.** This is what breaks the layout circularity ([layout.md §2.2](layout.md)): labels are known before the plot rectangle is. So `position` is the one field that needs a range, and `ticks()` on a scale without a range returns `position: undefined` (or the layout asks `scale.ticks()` only for labels, then again after `withRange`).
- **`withRange` returns a new scale instead of mutating.** [layout.md](layout.md) (`scale.setRange(...)`, line 76) mutates scales and then freezes the layout. An immutable scale is simpler to reason about and makes "layout is frozen" literally true. Layout builds domain-only scales, computes extents, then replaces them: `scales[pos] = scales[pos].withRange(rangeFor(pos, plot))`.
- **Inverted ranges are a range concern, not a scale concern.** The Y axis uses `[plot.bottom, plot.top]` and the scale formula is the same ([axis.md](axis.md) already shows this). No `reverse` flag.
- **`ticks()` returns `{value, position, label}`.** The label is made by the scale because only the scale knows the step (see §5). The axis renderer never formats numbers.
- **One name, `map`.** Keep `interpolate` as a one-line alias during the migration ([arch.md §3.3](arch.md)), then delete it. `interpolate` is also the wrong word: it suggests mixing two values, not converting units.

## 4. LinearScale

```js
const EPS = 1e-9;   // floating-point tolerance for tick indices, see §4.2

class LinearScale {
  constructor(domain, range = null) {
    const [d0, d1] = domain;
    if (!Number.isFinite(d0) || !Number.isFinite(d1)) throw new Error(`Invalid domain [${d0}, ${d1}]`);
    if (d0 === d1) throw new Error(`Empty domain: min and max are both ${d0}`);
    this.type = "linear";
    this.domain = Object.freeze([d0, d1]);
    this.range = range && Object.freeze([...range]);
    Object.freeze(this);
  }

  withRange(range) { return new LinearScale(this.domain, range); }

  map(v) {
    if (!this.range) throw new Error("Scale has no range yet");
    const [d0, d1] = this.domain, [r0, r1] = this.range;
    return r0 + (v - d0) * (r1 - r0) / (d1 - d0);
  }

  ticks(count = 5) {
    const [lo, hi] = this.domain[0] < this.domain[1] ? this.domain : [this.domain[1], this.domain[0]];
    const step = tickStep(hi - lo, count);
    const first = Math.ceil(lo / step - EPS);
    const last  = Math.floor(hi / step + EPS);
    const decimals = Math.max(0, -Math.floor(Math.log10(step)));      // 0.25 -> 2, 5 -> 0, 200 -> 0
    const out = [];
    for (let i = first; i <= last; i++) {
      const value = Number((i * step).toFixed(decimals));              // multiply, never accumulate
      out.push({ value, position: this.range ? this.map(value) : undefined, label: formatTick(value, step) });
    }
    return out;
  }
}
```

What this changes compared with the prototype's `niceTicks`:

- **`i * step`, not `v += step`.** The prototype accumulates and then cleans up with `toPrecision(12)`. Multiplying an integer index by the step does not accumulate error, and `toFixed(decimals)` removes the last representation noise (`0.30000000000000004` becomes `0.3`).
- **Domain order is irrelevant for ticks** (`min > max` is allowed by the formula, so a reversed domain would flip an axis). Whether to allow this or reject `min >= max` is an open question (§9); the sketch rejects equality only.
- **`tickCount` is a target, not a promise.** The result has roughly `count` ticks. The old `AxisSpec.ticks` always returned `count + 1` values; callers and docs must stop assuming that.

### 4.2 What `EPS` is

`EPS` ("epsilon") is a tiny tolerance, `1e-9`, that protects the two boundary calculations in `ticks()` from floating-point error:

```js
const first = Math.ceil(lo / step - EPS);    // index of the first tick at or after lo
const last  = Math.floor(hi / step + EPS);   // index of the last tick at or before hi
```

Both lines divide a domain edge by the step and round to an integer index. Binary floating point cannot represent most decimals exactly, so a quotient that is mathematically a whole number often comes out a hair off:

| Expression | Exact result | JS result | Without `EPS` |
|------------|--------------|-----------|---------------|
| `0.3 / 0.1` | 3 | `2.9999999999999996` | `floor` gives 2: the last tick (0.3) is dropped on a `0..0.3` axis |
| `1.1 / 0.1` | 11 | `11.000000000000002` | `ceil` gives 12: the first tick (1.1) is dropped on a `1.1..2` axis |

The fix is to nudge the quotient *toward the inside of the tick range* before rounding: subtract `EPS` before `ceil` and add it before `floor`. A value that is "really" a whole number but is off by 1e-16 then rounds to the right index.

Why `1e-9`:

- **It is in index units, not data units.** The quotient `value / step` counts steps, so the tolerance means "one billionth of a step" whatever the domain is (`0.001..0.002` or `1e6..2e6`). It needs no scaling.
- **It is far larger than the error** (about 1e-16 relative per operation, so roughly 1e-15 for indices up to a few hundred) and far smaller than any real gap (a genuine fractional index is at least `1/count`-ish away from an integer).
- **Direction matters.** Using `+EPS` on `ceil` would do the opposite and could skip a tick that is within tolerance of the edge.

What it does not do: it does not fix the tick *values* (that is `i * step` plus `toFixed(decimals)`, see above), and it does not make a domain edge that is truly 1e-10 beyond a tick behave differently; such a tick is included, which is the intended outcome.

### 4.1 The step table and a mismatch in axis.md

`tickStep` snaps the rough step `range / count` to 1, 2, 5 or 10 times a power of ten. Worked out:

| Domain | `count` | Rough step | Nice step | Ticks |
|--------|---------|-----------|-----------|-------|
| 0 to 1 | 4 | 0.25 | 0.5 | 0, 0.5, 1 |
| 0 to 100 | 4 | 25 | 50 | 0, 50, 100 |
| 0 to 100 | 5 | 20 | 20 | 0, 20, 40, 60, 80, 100 |
| 0 to 100 | 10 | 10 | 10 | 0, 10, ..., 100 |

[axis.md](axis.md) line 69 shows `0..100` with step 25 and five ticks (`148, 117, 86, 55, 24`). With the 1-2-5-10 table and the default `tickCount: 4`, the result is step 50 and three ticks. Two ways to reconcile; pick one and fix the example or the table:

1. **Keep 1-2-5-10** (what the prototype does, and what readers expect: no 2.5 steps) and change the axis.md example to `count = 5`, step 20.
2. **Add 2.5** to the table (1, 2, 2.5, 5, 10). Then `0..100` with `count = 4` gives step 25 as in axis.md, at the cost of labels like 2.5, 7.5 on small ranges.

Recommendation: option 1. Steps of 25 are still reachable on a 0..100 axis by asking for a different count, and the label width stays predictable ([layout.md](layout.md) estimates extents from the label strings).

## 5. Labels belong to the scale

`formatTick(value, step)` lives in `helper.js` ([arch.md §4](arch.md)) and is called by `LinearScale.ticks()`. Passing the **step** matters: the number of decimals follows from it, so a step of 0.5 gives `0.0, 0.5, 1.0` as a consistent set, and a step of 20 gives `0, 20, 40` with no decimals. Formatting a value alone cannot do this (`1` or `1.0`?).

Rules, covering the findings in [#10](chart-bugs.md#10-duplicated-code):

- Always returns a string.
- Fixed decimals from the step, so labels in one axis have the same shape.
- Abbreviate with 1e3, 1e6, 1e9 using the absolute value, keep the sign (`-1.5K`).
- Do not abbreviate when it loses information the step needs (a step of 500 on `0..2000` is `0, 500, 1000, 1500, 2000`, not `0, 0.5K, 1K, ...`: pick one style per axis, decided from the *step*, not per label).

Levels and zone labels that show a single value use the same function with `step = undefined` (shortest accurate form).

### 5.1 Sketch of `formatTick`

The unit (`K`, `M`, `B`) and the decimals are both derived from the **step**, so every label on one axis has the same shape. With no step, the value's own magnitude picks the unit and the shortest accurate form is used.

```js
const UNITS = [[1e9, "B"], [1e6, "M"], [1e3, "K"]];

function formatTick(value, step) {
  const ref = step ?? Math.abs(value);                         // what decides the style
  const [div, suffix] = UNITS.find(([d]) => ref >= d) ?? [1, ""];
  const scaled = value / div;
  let text = step === undefined
    ? String(Number(scaled.toPrecision(12)))                   // shortest accurate: 1.5, 0.3
    : scaled.toFixed(Math.max(0, -Math.floor(Math.log10(step / div))));
  if (Object.is(Number(text), -0)) text = text.slice(1);       // "-0.0" -> "0.0"
  return text + suffix;
}
```

Examples:

| Call | Result | Why |
|------|--------|-----|
| `formatTick(5000, 1000)` | `"5K"` | step 1000 is at least 1e3, so use `K`; step/unit is 1, so 0 decimals |
| `formatTick(0, 1000)` | `"0K"` | zero follows the axis style too, so the labels read `0K, 1K, 2K, ...` |
| `formatTick(-1500, 500)` | `"-1500"` | step 500 is below 1e3, so no abbreviation; sign kept |
| `formatTick(0.25, 0.05)` | `"0.25"` | step 0.05 needs 2 decimals |
| `formatTick(0, 0.5)`, `(0.5, 0.5)`, `(1, 0.5)` | `"0.0"`, `"0.5"`, `"1.0"` | one decimal for the whole axis |
| `formatTick(40, 20)` | `"40"` | step 20 needs no decimals |
| `formatTick(1e9, 1e9)` | `"1B"` | step 1e9 uses `B` |
| `formatTick(2e6, 5e5)` | `"2000000"` | step 5e5 is below 1e6, so the whole axis stays unabbreviated rather than mixing `0.5M` and `1M` |
| `formatTick(1500)` | `"1.5K"` | no step: the value's own size picks `K`, shortest form |
| `formatTick(-1500)` | `"-1.5K"` | sign comes from the number, suffix from `abs` |
| `formatTick(0.1 + 0.2)` | `"0.3"` | `toPrecision(12)` removes `0.30000000000000004` |
| `formatTick(-0.0001, 0.5)` | `"0.0"` | rounds to negative zero; the sign is dropped |

Note the difference between `(-1500, 500)` and `(-1500)`: the same number is `-1500` on an axis with step 500 and `-1.5K` as a standalone level label, because the axis needs its labels to be consistent and a single label only needs to be short.

This is a design sketch and has not been run.

## 6. BandScale

A category axis is not a number axis, so it gets its own class. It replaces `LinearScale([0, n])` plus `labelsOffset`.

```js
class BandScale {
  constructor(categories, range = null) {
    if (!Array.isArray(categories) || categories.length === 0) throw new Error("Band axis needs at least one label");
    this.type = "band";
    this.domain = Object.freeze([...categories]);
    this.range = range && Object.freeze([...range]);
    Object.freeze(this);
  }

  withRange(range) { return new BandScale(this.domain, range); }

  get bandwidth() {
    const [r0, r1] = this.range;
    return (r1 - r0) / this.domain.length;          // negative for an inverted range
  }

  // value: a category name or an index 0..n-1. Returns the CENTER of the band.
  map(value) {
    const i = typeof value === "number" ? value : this.domain.indexOf(value);
    if (!Number.isInteger(i) || i < 0 || i >= this.domain.length) throw new Error(`Unknown category: ${value}`);
    return this.range[0] + (i + 0.5) * this.bandwidth;
  }

  // Edges of one band, for zones and band fills
  extent(value) { /* [start, end] in pixels */ }

  ticks() {
    return this.domain.map((label, i) => ({ value: i, position: this.range ? this.map(i) : undefined, label }));
  }
}
```

Behavior worth stating explicitly:

- **Exactly one tick per category** at the band center. This is the fix for [#5](chart-bugs.md#5-tick-generation-is-wrong) (`[0, 1, 1, 2]` for 3 labels). `count` is ignored.
- **`map` returns the center,** which is where both labels and series points go. `extent(i)` returns the edges, for zones and highlights.
- **Series on a band axis give an index or a category name.** The prototype's `scaleX` mapped the point index and ignored x values; here the series layer passes `point.x` when the axis is band and the value matches a category, and that decision is made once in the series layer, not in the scale.
- **The tick `value` is the index,** so the same shape (`{value, position, label}`) works for the grid and the axis renderer without a type check.
- **`bandwidth` is exposed** so a later bar series has what it needs. Nothing else has to change.

## 7. Where scales are built

Scales split into two steps, and each step lives where its inputs are known ([arch.md §3.3](arch.md)):

| Step | Input | Where |
|------|-------|-------|
| `buildScales(axes)`: domain-only scales, keyed by position | normalized axis specs | next to the scale classes (`scale.js`) |
| `scale.withRange(rangeFor(position, plot))` | the plot rectangle | layout ([layout.md §2.4](layout.md)) |

```js
function buildScale(axisSpec, data) {
  switch (axisSpec.type) {
    case AxisType.LINEAR: {
      const [min, max] = resolveDomain(axisSpec.options, data);   // §8
      return new LinearScale([min, max]);
    }
    case AxisType.BAND:   return new BandScale(axisSpec.options.labels);
    default:              throw new Error(`Unsupported axis type: ${axisSpec.type}`);
  }
}
```

The axis type enum and this `switch` are the two places a new scale type touches ([arch.md §6](arch.md)).

Dependency direction ([arch.md §3.4](arch.md)): scales import nothing from layout, spec or layers. `buildScale` takes the *normalized* axis spec as plain data. If the spec classes ever call into scales (to compute ticks for a getter, as `AxisSpec.ticks` does today), the rule is broken; the getter is removed instead.

## 8. Domain: where `min` and `max` come from

Today `AxisSpec` defaults `min` and `max` to `-1`, and that value is also used as "not set" ([#5](chart-bugs.md#5-tick-generation-is-wrong)). That is a design problem: an axis from `-1` to `-1` is a legal input to a user and an error to the scale.

Proposed rule, applied in `normalize` plus `resolveDomain`:

| `min` / `max` in the spec | Domain |
|---------------------------|--------|
| both set | exactly `[min, max]` |
| neither set | from the data of the series bound to this axis (with the series layer in place), else an error |
| one set | the set one, plus the data extent for the other |

The default is `undefined`, never `-1`. If the domain is taken from data, **extend it to the nice ticks** (`floor(min/step)*step`, `ceil(max/step)*step`) so the plot edge lands on a tick. For an explicit `min`/`max` do not extend: the user asked for exactly that.

Until series land, `Context` does not need any of this: the explicit `min`/`max` path is enough, and only the `-1` sentinel has to go.

### 8.1 `resolveDomain` in detail

`resolveDomain` turns "what the user wrote" plus "what the data contains" into the two numbers `new LinearScale([min, max])` needs. It is a **pure function of three plain values**, so it needs no layout, no plot and no scale, and it can be tested with literals.

```js
resolveDomain(options, extent, label)  ->  [min, max]
//  options: { min?, max?, tickCount? }      from the normalized AxisSpec; undefined means "not set"
//  extent:  [lo, hi] | null                 data extent for this axis (see "Where `extent` comes from")
//  label:   "left" | "bottom" | ...         used only in error messages
```

#### Where `extent` comes from

A separate function collects it, so `resolveDomain` never touches series:

```js
// every finite number that must be visible on the axis at `position`
function dataExtent(spec, position) {
  const values = [];
  for (const s of spec.series)  if (s.axes[s.valueKey(position)] === position) values.push(...s.valuesFor(position));
  for (const l of spec.levels)  if (l.axis === position) values.push(l.value);
  const finite = values.filter(Number.isFinite);                       // skip null / NaN gaps in the data
  return finite.length ? [Math.min(...finite), Math.max(...finite)] : null;
}
```

Three rules:

- **Only series bound to this axis count** (`series.axes = { x: "bottom", y: "left" }`, [layout.md](layout.md) §2.1). A series on a right axis must not stretch the left one.
- **Levels count too.** A reference line at 100 on data that peaks at 80 would otherwise be drawn outside the plot. Band bounds that are finite numbers count for the same reason; open-ended zones contribute nothing.
- **Gaps are skipped, not errors.** `null`, `NaN` and `Infinity` are filtered here, so a series with missing points still yields an extent. The scale's own `NaN` check ([§9](#9-validation-and-edge-cases)) stays strict because by then the series layer has already dropped the gaps.

`extent` depends on the spec only, never on the plot rectangle, so it does not reintroduce the layout circularity ([layout.md](layout.md) §2.2).

#### The algorithm

```js
function resolveDomain({ min, max, tickCount = 4 }, extent, label) {
  const hasMin = min !== undefined, hasMax = max !== undefined;

  // 1. The user fixed both ends: nothing to derive, nothing to extend.
  if (hasMin && hasMax) return [min, max];          // validity (NaN, min === max) is the scale constructor's job

  // 2. Otherwise the data must supply the missing side(s).
  if (!extent) throw new Error(`Axis "${label}": min/max not set and no data is bound to it`);
  let lo = hasMin ? min : extent[0];
  let hi = hasMax ? max : extent[1];

  // 3. Constant data (lo === hi) cannot form a domain. Pad only the sides that came from data.
  if (lo === hi) {
    const pad = lo === 0 ? 1 : Math.abs(lo) * 0.1;
    if (!hasMin) lo -= pad;
    if (!hasMax) hi += pad;
  }
  if (lo >= hi) throw new Error(`Axis "${label}": data ${hasMin ? "max" : "min"} lies beyond the fixed ${hasMin ? "min" : "max"}`);

  // 4. Extend data-derived sides to tick values, until the step stops changing.
  for (let i = 0; i < 10; i++) {
    const step = tickStep(hi - lo, tickCount);
    const decimals = Math.max(0, -Math.floor(Math.log10(step)));
    const snap = k => Number((k * step).toFixed(decimals));
    const nlo = hasMin ? lo : snap(Math.floor(lo / step + EPS));
    const nhi = hasMax ? hi : snap(Math.ceil(hi / step - EPS));
    if (nlo === lo && nhi === hi) break;
    lo = nlo; hi = nhi;
  }
  return [lo, hi];
}
```

Step by step:

1. **Both fixed: return as is.** "The user asked for exactly that" (§8). No extension, even if the ends are not on ticks.
2. **No data and not both fixed: throw**, naming the axis. This replaces `-1` silently becoming a domain.
3. **Constant data.** `min === max` is rejected by the scale ([§9](#9-validation-and-edge-cases)), but a flat series is legal input, so the domain is widened by 10 % of the value (by 1 around zero). This replaces the earlier "pad by 1" idea, because a flat series at `1000000` would otherwise get a domain of `999999..1000001` and labels like `1000000.5`. Only sides that came from data move; a user-fixed side never does.
4. **Check the order** (`lo >= hi`) with a message that says which side is at fault, e.g. `min: 100` with data that tops out at 80.
5. **Extend to ticks, repeatedly.** `floor(lo/step)*step` and `ceil(hi/step)*step` use the same `EPS` guard as `ticks()` (§4.2), so data lying exactly on a tick (`0.3` computed as `0.2999999`) does not grow another step. `snap` removes float noise the same way `ticks()` does (`k * step` then `toFixed`).

#### Why step 5 loops

Extending the domain changes `hi - lo`, and a larger range can choose a larger step. A single pass can produce a domain whose edges are *not* ticks of the final scale, which is exactly what the extension was meant to prevent. Example with `tickCount: 5`, data `-3..42`:

| Pass | Domain going in | Range | Step chosen | Domain coming out |
|------|-----------------|-------|-------------|-------------------|
| 1 | `[-3, 42]` | 45 | 10 | `[-10, 50]` |
| 2 | `[-10, 50]` | 60 | 20 | `[-20, 60]` |
| 3 | `[-20, 60]` | 80 | 20 | `[-20, 60]` (unchanged, stop) |

After one pass the scale would build ticks with step 20 on `[-10, 50]`: `0, 20, 40`, and neither plot edge would be labelled. After the loop, the ticks are `-20, 0, 20, 40, 60` and both edges are ticks. It converges within a few passes because each pass only moves an edge outward to a multiple of a step, and the step can only grow to the next 1-2-5 value; the cap of 10 is a safety net, and hitting it still returns a valid domain.

#### Examples (`tickCount: 5` unless noted)

| `min` | `max` | data extent | Result | Why |
|-------|-------|-------------|--------|-----|
| 0 | 100 | anything or `null` | `[0, 100]` | both fixed |
| unset | unset | `[3, 97]` | `[0, 100]` | step 20, both edges extended |
| unset | unset | `[0.12, 0.87]` | `[0, 1]` | step 0.2, edges snapped to `0` and `1` |
| unset | unset | `[-3, 42]` | `[-20, 60]` | needs two passes (above) |
| unset | unset | `[5, 5]` | `[4, 6]` | constant: padded to `[4.5, 5.5]`, then extended (pass 1 step 0.2 gives `[4.4, 5.6]`, pass 2 step 0.5 gives `[4, 6]`) |
| unset | unset | `[0, 0]` | `[-1, 1]` | constant at zero |
| 0 | unset | `[12, 87]` | `[0, 100]` | min fixed, only max extended |
| unset | 50 | `[12, 87]` | `[10, 50]` | max fixed below the data: the series is cut off, which is allowed (the series layer clips to the plot); only min is extended |
| 100 | unset | `[12, 80]` | throws | `lo >= hi`: data max 80 is below fixed min 100 |
| unset | unset | `null` | throws | nothing to derive from |

Fixed edges may hide data, by design. Only a fixed edge that crosses the other side (`lo >= hi`) is an error.

#### What it deliberately does not do

- **No "include zero" rule.** Line charts should not start at zero by default, bar charts should. That is a per-series-type policy; if added, it is an option (`includeZero`) that widens `extent` *before* `resolveDomain`, not logic inside it.
- **No band handling.** `buildScale` sends band axes straight to `new BandScale(labels)`; `resolveDomain` is linear-only (and would be shared by a future log or time scale only through the `extent` and padding steps).
- **No reading of the plot size.** Domain does not depend on pixels. The one pixel-dependent decision, tick count that fits, is a later refinement (`tickCount` from `plot.height`), and it would be passed in as `tickCount`.

#### Tests

- Both fixed returns the inputs untouched, including non-tick values (`[3, 87]`).
- Table above, one assertion per row.
- Property: for random data extents and counts, `resolveDomain` followed by `LinearScale.ticks(count)` yields a first tick equal to `lo` and a last tick equal to `hi` whenever the corresponding side was not fixed. This is the guarantee the loop exists for.
- Idempotence: `resolveDomain({min: lo, max: hi}, ...)` on its own output returns it unchanged.
- Gaps: an extent built from `[1, null, NaN, 5]` equals `[1, 5]`.

## 9. Validation and edge cases

Scales are the last place bad input can be stopped before `NaN` reaches the output ([#6](chart-bugs.md#6-missing-or-invalid-input-fails-confusingly)), so they validate in the constructor and in `map`:

| Case | Behavior |
|------|----------|
| `min === max` | Error in the constructor, with the value in the message. (A constant series is padded by `resolveDomain`, [§8.1](#81-resolvedomain-in-detail), or the user sets `min`/`max`.) |
| `min > max` | Open question: reject, or allow as a reversed axis. Rejecting is safer; `range` already covers inverted drawing. |
| `NaN` / `Infinity` in the domain | Error. |
| `tickCount` of 0 or negative | `normalize` rejects it. The scale clamps `count` to at least 1 so `range / count` never divides by zero. |
| Value outside the domain | `map` extrapolates (a point beyond `max` is drawn beyond the plot). The series layer clips to the plot ([layout.md](layout.md)), the scale does not. No `clamp` option for now. |
| `map(NaN)` or `map(undefined)` | Throws, with the axis position in the message when the caller adds it. A missing data value is the series layer's job to skip, not the scale's job to hide. |
| Band: unknown category | Throws. |
| Band: empty or duplicate labels | Empty throws; duplicates make `indexOf` ambiguous, so `normalize` rejects them. |
| Axis position with no scale | `layout.scales[pos]` is absent; normalize has already rejected a level or series that names it ([arch.md §3.2](arch.md)). Scales do not return `undefined`. |

## 10. Later: time and log

Neither is implemented. They fit the interface, which is the point of defining it now.

- **TimeScale** (`time` is in the prototype's props and is rejected today): domain is two timestamps, `map` is linear on milliseconds, `ticks` picks a calendar step (hour, day, week, month, year) instead of 1-2-5-10, and the label format follows the step. The prototype's zones used point indices where months were meant, which is what a time scale fixes.
- **LogScale**: domain must be strictly positive; `map` uses `log10`; ticks are powers of ten, with 2 and 5 as minor ticks. Error on `min <= 0`.

Neither changes the renderers. A new scale type needs the class, one `case` in `buildScale`, and a value in `AxisType`.

## 11. Migration

Matches [chart-bugs.md "Migration approach"](chart-bugs.md#migration-approach) step 2 and keeps each step small:

1. **Port `tickStep` / `niceTicks` into `scale.js`** as plain functions and add tests for them (§12). Nothing else changes yet.
2. **Add `ticks()` to `LinearScale`**, plus `map` as the new name with `interpolate` as an alias. Change `axis.js` to ask the scale for ticks and stop using `AxisSpec.ticks`. This alone fixes [#5](chart-bugs.md#5-tick-generation-is-wrong) for linear axes.
3. **Add `BandScale`** and use it in `Context.configureScale` instead of `LinearScale([0, n])`. Delete `labelsOffset` and the band branch from `AxisSpec.ticks`; the getter is now unused and goes.
4. **Constructor validation and `withRange`.** Switch `Context` to build domain-only scales, then `withRange`, which is the shape [layout.md](layout.md) needs.
5. **Key scales by position** when layout replaces `Context`.
6. **Remove the `-1` sentinels** with `normalize`; add `resolveDomain` when series land.

After steps 1 to 3 the visible output of the existing example charts changes in exactly two ways: linear ticks are correct, and band labels are drawn once each. That makes them easy to confirm by eye before the structural work.

## 12. Tests

Pure functions with numeric output are the cheapest tests in the project, and they cover most of what [#5](chart-bugs.md#5-tick-generation-is-wrong) and [#10](chart-bugs.md#10-duplicated-code) got wrong. Minimum set:

- `tickStep`: ranges `1`, `0.3`, `100`, `7000`, `1e-6`, `1e9` with several counts; always one of 1, 2, 5 times a power of ten.
- `LinearScale.ticks`: `0..1`, `0..100`, `-50..50`, `0.1..0.35`, a large offset such as `1000000..1000100`; no duplicates, strictly increasing, all inside the domain, labels of equal decimals.
- `LinearScale.map`: both ends of the domain hit both ends of the range; inverted range; value outside the domain extrapolates; the midpoint is the midpoint.
- `LinearScale` constructor: `min === max`, `NaN` and `Infinity` throw.
- `BandScale`: 1, 2, 3 and 7 categories give n ticks, increasing, with equal gaps of `bandwidth`; the first and last are half a band inside the range edges; unknown category throws.
- `formatTick`: `5000` with step 1000, `-1500` with step 500, `0.25` with step 0.05, `1e9`.
- Property check against the prototype ([chart-bugs.md migration step 5](chart-bugs.md#migration-approach)): for random `min`, `max`, `count`, `LinearScale.ticks()` returns the same values as the prototype's `niceTicks`.

## 13. Open decisions

1. **Nice step table:** 1-2-5-10 or with 2.5 (§4.1). Fixes an inconsistency in [axis.md](axis.md) either way.
2. **Reversed domain** (`min > max`): reject or allow (§9).
3. **Extend an auto domain to nice ticks** or leave it tight (§8). Extending is the common expectation; tight domains look more like the data.
4. **Scale mutability:** this note assumes `withRange` returns a new scale. [layout.md](layout.md) currently has `setRange`. They should be made consistent.
5. **Clamping:** whether series beyond the domain are clipped by the plot clip path (assumed) or by the scale.
6. **Label style per axis** (abbreviated or full) is chosen from the step in §5. A user-supplied `tickFormat` is not covered; it would be a spec option passed into `ticks()`.

## 14. Review notes on the other documents

Findings from reading [arch.md](arch.md) and [chart-bugs.md](chart-bugs.md) while writing this note, relevant to scales:

- **Inconsistent tick examples.** [axis.md](axis.md) line 69 (step 25 for `0..100`) does not match the `tickStep` in the prototype that [#5](chart-bugs.md#5-tick-generation-is-wrong) tells us to port (§4.1).
- **Mutable scales vs. frozen layout.** [layout.md](layout.md) line 76 calls `scale.setRange` and then freezes the layout; [arch.md](arch.md) says layers "do not change the layout". Both are only consistent with immutable scales (`withRange`) or an explicit rule that scales are the one mutable part until `computeLayout` returns.
- **Fixed in the design but not in the findings list:** band axes treat `max` as `labels.length - 1` for ticks but `labels.length` for the scale domain (`specs/axis.js` vs `context.js`). That is the root of the `0.5` patch, and [A1](chart-bugs.md#a1-specs-mix-configuration-with-derived-data) mentions the symptom only. A `BandScale` removes both numbers.
- **`-1` sentinel for `min`/`max`** is listed under #5 as a guard problem, but it is also a domain problem (§8): a chart whose real minimum is `-1` cannot be expressed.
- **`tickCount` meaning changes.** [#5](chart-bugs.md#5-tick-generation-is-wrong) proposes `niceTicks`, which treats count as approximate. Anything that relied on `tickCount + 1` ticks (grid density, `axisExtent` label estimates) should use `ticks().length` instead; this is not mentioned in the notes.
- **Not read:** the series spec, which will decide which axis binds the data-driven domain (§8). The sections on domains from data are therefore sketches.

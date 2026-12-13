const SVG_TAG = /^[A-Za-z][A-Za-z0-9-]*$/;
const ATTR_NAME = /^[A-Za-z_:][-A-Za-z0-9_:.]*$/;
const UNSAFE_CSS = /[;{}<>]|url\(/i;

/**
 * @typedef {Object} SvgNode
 * @property {string} tag Validated element name.
 * @property {Object<string, string>} attrs Validated attributes with string values.
 * @property {Array<SvgNode|string>} children Normalized child nodes and text.
 */

/**
 * Creates a validated SVG element description (a plain object, not a DOM node).
 * Attributes whose value is `undefined`, `null` or `false` are omitted.
 * Escaping is not done here; see {@link serialize}.
 *
 * @param {string} tag Element name, e.g. "rect". Must match {@link SVG_TAG}.
 * @param {Object<string, *>} [attrs={}] Attribute map. Values may be strings,
 *   finite numbers, an array for `class`, or an object for `style`.
 * @param {*} [children=[]] Child nodes, strings, numbers, or arbitrarily nested
 *   arrays of these. Empty values (`undefined`, `null`, `false`) are dropped.
 * @returns {SvgNode} The element description.
 * @throws {TypeError} If the tag or an attribute name is invalid, or a value or
 *   child has an unsupported type.
 */
function svgEl(tag, attrs = {}, children = []) {
    if (!SVG_TAG.test(tag)) {
        throw new TypeError(`Invalid tag name: ${tag}`);
    }

    /** @type {Object<string, string>} */
    const clean = {};
    for (const [name, value] of Object.entries(attrs)) {
        if (!ATTR_NAME.test(name)) {
            throw new TypeError(`Invalid attribute name on <${tag}>: ${name}`);
        }

        if (value === undefined || value === null || value === false) {
            continue;
        }

        clean[name] = attrValue(tag, name, value);
    }

    return { tag, attrs: clean, children: normalizeChildren(tag, children) };
}

/**
 * Converts an attribute value to its string form.
 * Numbers are rounded via {@link formatNumber}; `class` accepts an array of
 * class names (falsy entries are skipped); `style` accepts an object of
 * CSS properties.
 *
 * @param {string} tag Element name, used in error messages.
 * @param {string} name Attribute name.
 * @param {string|number|Array|Object} v Raw attribute value.
 * @returns {string} The attribute value as a string.
 * @throws {TypeError} If the value type is unsupported for the attribute, or
 *   a number is not finite, or a style value is unsafe.
 */
function attrValue(tag, name, v) {
    if (typeof v === "number") {
        return formatNumber(v, `${name} on <${tag}>`);
    }

    if (typeof v === "string") {
        return v;
    }

    if (name === "class" && Array.isArray(v)) {
        return v.filter(Boolean).join(" ");
    }

    if (name === "style" && typeof v === "object") {
        return styleString(tag, v);
    }

    throw new TypeError(`Attribute "${name}" on <${tag}> has unsupported value: ${v}`);
}

/**
 * Formats a number for output, rounded to two decimal places.
 * Negative zero is normalized to "0".
 *
 * @param {number} n Number to format.
 * @param {string} attr Description of where the number is used, for error messages.
 * @returns {string} The rounded number as a string.
 * @throws {TypeError} If `n` is NaN or infinite.
 */
function formatNumber(n, attr) {
    if (!Number.isFinite(n)) {
        throw new TypeError(`Attribute "${attr}" must be a finite number, got ${n}`);
    }
    const r = Math.round(n * 100) / 100;
    return String(r === 0 ? 0 : r);      // r === 0 also catches -0
}

/**
 * Builds an inline CSS declaration string from a style object.
 * Entries with `undefined`, `null` or `false` values are skipped; numbers are
 * formatted via {@link formatNumber}.
 *
 * @param {string} tag Element name, used in error messages.
 * @param {Object<string, string|number|boolean|null|undefined>} obj Map of CSS
 *   property names to values.
 * @returns {string} Declarations joined as "prop: value; prop: value".
 * @throws {TypeError} If a property name or value contains `;`, `{`, `}`, `<`,
 *   `>` or `url(`, or a numeric value is not finite.
 */
function styleString(tag, obj) {
    return Object.entries(obj)
        .filter(([, v]) => v !== undefined && v !== null && v !== false)
        .map(([k, v]) => {
            const s = typeof v === "number" ? formatNumber(v, k) : String(v);

            if (UNSAFE_CSS.test(s) || UNSAFE_CSS.test(k)) {
                throw new TypeError(`Unsafe style value for ${k} on <${tag}>`);
            }

            return `${k}: ${s}`;
        }).join("; ");
}

/**
 * Flattens and validates a children argument.
 * Nested arrays are flattened, empty values are dropped, and numbers are
 * converted to strings via {@link formatNumber}.
 *
 * @param {string} tag Parent element name, used in error messages.
 * @param {*} children A child or arbitrarily nested array of children.
 * @returns {Array<SvgNode|string>} Flat list of element nodes and text strings.
 * @throws {TypeError} If a child is not a string, number, or {@link SvgNode}.
 */
function normalizeChildren(tag, children) {
    return [children].flat(Infinity).flatMap(c => {
        if (c === undefined || c === null || c === false) {
            return [];
        }

        if (typeof c === "number") {
            return [formatNumber(c, `child of <${tag}>`)];
        }

        if (typeof c === "string" || (typeof c === "object" && typeof c.tag === "string")) {
            return [c];
        }

        throw new TypeError(`Unsupported child of <${tag}>: ${c}`);
    });
}

/**
 * Escapes a value for use inside a double- or single-quoted XML attribute.
 *
 * @param {*} s Value to escape; converted with `String()`.
 * @returns {string} Text with `&`, `<`, `>`, `"` and `'` replaced by entities.
 */
const escapeAttr = s => {
    return String(s).replace(/&/g, "&amp;")
             .replace(/</g, "&lt;")
             .replace(/>/g, "&gt;")
             .replace(/"/g, "&quot;")
             .replace(/'/g, "&#39;");
};

/**
 * Escapes a value for use as XML text content.
 *
 * @param {*} s Value to escape; converted with `String()`.
 * @returns {string} Text with `&`, `<` and `>` replaced by entities.
 */
const escapeText = s => {
    return String(s).replace(/&/g, "&amp;")
             .replace(/</g, "&lt;")
             .replace(/>/g, "&gt;");
}

/**
 * Serializes a node tree produced by {@link svgEl} to an SVG/XML string.
 * Text and attribute values are escaped here. Elements without children are
 * emitted self-closing.
 *
 * @param {SvgNode|string} node Element node, or a text string.
 * @returns {string} The markup.
 */
function serialize(node) {
    if (typeof node === "string") {
        return escapeText(node);
    }
    const attrs = Object.entries(node.attrs).map(([k, v]) => ` ${k}="${escapeAttr(v)}"`).join("");  // svgEl stored checked values; escaping happens only here
    if (node.children.length === 0) {
        return `<${node.tag}${attrs}/>`;
    }
    return `<${node.tag}${attrs}>${node.children.map(serialize).join("")}</${node.tag}>`;
}

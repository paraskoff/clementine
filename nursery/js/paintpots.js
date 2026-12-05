/* Sprouts Nursery: the "paint pots" strip of the CSS editor: the colour tokens of the active palette and mode. */
"use strict";
const PAINT_POTS = ["--primary", "--primary-soft", "--primary-contrast", "--bg", "--surface", "--surface-2", "--border", "--text", "--text-2", "--danger", "--warn", "--ok"];

function renderPaintPots() {
  const row = $("#paint-pots-row");
  if (!row) return;
  const label = $("#paint-pots-theme");
  const rootStyle = getComputedStyle(document.documentElement);
  if (label && app) label.textContent = app.state.palette + " · " + app.state.mode;
  row.replaceChildren();
  PAINT_POTS.forEach(token => {
    const value = rootStyle.getPropertyValue(token).trim();
    const pot = document.createElement("button");
    pot.type = "button"; pot.className = "paint-pot"; pot.dataset.token = token;
    pot.title = "Copy var(" + token + ")"; pot.setAttribute("aria-label", token + " " + value + ": copy var(" + token + ")");
    const swatch = document.createElement("span"); swatch.className = "paint-swatch"; swatch.style.background = "var(" + token + ")";
    const name = document.createElement("span"); name.className = "paint-name"; name.textContent = token;
    const val = document.createElement("span"); val.className = "paint-value"; val.textContent = value;
    pot.append(swatch, name, val);
    pot.addEventListener("click", () => copyPaintPot(token));
    row.append(pot);
  });
}
function copyPaintPot(token) {
  const text = "var(" + token + ")";
  const done = () => Clementine.toast("Copied " + text);
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => insertPaintPot(text));
  else insertPaintPot(text);
}
// No clipboard access (some WebViews): put the token into the CSS editor at the cursor instead.
function insertPaintPot(text) {
  const editor = $("#css-editor");
  editor.focus();
  editor.setRangeText(text, editor.selectionStart, editor.selectionEnd, "end");
  editor.dispatchEvent(new Event("input", {bubbles: true}));
}

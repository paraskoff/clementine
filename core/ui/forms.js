/* Clementine UI: form helpers.
     Clementine.forms.field({ label: "Title", name: "title", required: true, hint: "Shown in the list" })
     Clementine.forms.fill(form, { title: "x", done: true })      set controls by name
     Clementine.forms.validate(form)                              -> { ok, errors } and marks fields */
(function (global) {
  "use strict";
  var C = global.Clementine, html = C.html;

  function attrs(map) {
    return html.raw(Object.keys(map || {}).map(function (k) {
      var v = map[k];
      if (v === false || v == null) return "";
      return " " + k + (v === true ? "" : '="' + C.esc(v) + '"');
    }).join(""));
  }

  function field(o) {
    var id = o.id || "f-" + o.name, type = o.type || "text", hintId = id + "-hint", errId = id + "-err";
    var common = { id: id, name: o.name, required: !!o.required, placeholder: o.placeholder, maxlength: o.maxlength, autofocus: !!o.autofocus,
                   autocomplete: o.autocomplete, inputmode: o.inputmode, "data-action": o.action, "data-on": o.on,
                   "aria-describedby": (o.hint ? hintId + " " : "") + (o.error ? errId : "") || false, "aria-invalid": o.error ? "true" : false };
    var extra = Object.assign({}, common, o.attrs);
    var control;
    if (type === "textarea") control = html`<textarea${attrs(Object.assign({ rows: o.rows || 4 }, extra))}>${o.value == null ? "" : o.value}</textarea>`;
    else if (type === "select") {
      control = html`<select${attrs(extra)}>${(o.options || []).map(function (op) {
        op = typeof op === "object" ? op : { value: op, label: op };
        return html`<option value="${op.value}"${String(op.value) === String(o.value) ? " selected" : ""}>${op.label}</option>`;
      })}</select>`;
    } else if (type === "checkbox") {
      return html`<label class="cl-check"><input type="checkbox"${attrs(Object.assign({ checked: !!o.value }, extra))}> <span>${o.label}</span></label>`;
    } else control = html`<input type="${type}"${attrs(Object.assign({ value: o.value }, extra))}>`;
    return html`<div class="cl-field${o.error ? " has-error" : ""}"><label for="${id}">${o.label}${o.required ? html` <span aria-hidden="true">*</span>` : ""}</label>${control}${o.hint ? html`<div class="cl-field-hint" id="${hintId}">${o.hint}</div>` : ""}${o.error ? html`<div class="cl-field-error" id="${errId}" role="alert">${o.error}</div>` : ""}</div>`;
  }

  function fill(form, values) {
    values = values || {};
    Array.prototype.forEach.call(form.elements, function (c) {
      if (!c.name || !Object.prototype.hasOwnProperty.call(values, c.name)) return;
      var v = values[c.name];
      if (c.type === "checkbox") c.checked = Array.isArray(v) ? v.indexOf(c.value) >= 0 : !!v;
      else if (c.type === "radio") c.checked = String(c.value) === String(v);
      else c.value = v == null ? "" : v;
    });
  }

  // Uses the browser's own validation (required, pattern, min/max, type=email ...) and shows the messages.
  function validate(form) {
    var errors = {};
    Array.prototype.forEach.call(form.elements, function (c) {
      if (!c.name || !c.willValidate) return;
      var wrap = c.closest(".cl-field"), msg = c.checkValidity() ? "" : c.validationMessage || "Invalid value";
      if (msg) errors[c.name] = msg;
      if (wrap) {
        wrap.classList.toggle("has-error", !!msg);
        var e = wrap.querySelector(".cl-field-error");
        if (msg) { if (!e) { e = document.createElement("div"); e.className = "cl-field-error"; e.setAttribute("role", "alert"); wrap.appendChild(e); } e.textContent = msg; }
        else if (e) e.parentNode.removeChild(e);
      }
    });
    var first = Object.keys(errors)[0];
    if (first && form.elements[first] && form.elements[first].focus) form.elements[first].focus();
    return { ok: !first, errors: errors };
  }

  C.forms = { field: field, fill: fill, validate: validate, data: C.formData };
})(window);

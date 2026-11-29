/* Shared helpers for Clementine's own tests (bundled via sour.include). */
var TOKENS = ["bg", "surface", "surface-2", "surface-hover", "border", "border-strong", "control", "text", "text-2", "text-3",
  "primary", "primary-hover", "primary-contrast", "primary-soft", "primary-soft-b",
  "danger", "danger-soft", "danger-b", "warn", "warn-soft", "warn-b", "ok", "ok-soft", "ok-b",
  "shadow-sm", "shadow-md", "shadow-lg", "backdrop"];

// Computed palette tokens for a palette/mode, read from a real element so the actual CSS is tested.
function readTokens(palette, mode) {
  var wrap = mount('<div class="cl-scope"' + (palette ? ' data-palette="' + palette + '"' : "") + (mode ? ' data-theme="' + mode + '"' : "") + "></div>");
  var el = wrap.firstChild, cs = getComputedStyle(el), t = { scheme: cs.colorScheme };
  TOKENS.forEach(function (k) { t[k] = cs.getPropertyValue("--" + k).trim(); });
  return t;
}

// A minimal stand-in for the app object the sync engine talks to.
function fakeApp(state, updatedAt) {
  var a = { id: "t", persistence: { key: "t:data" }, updatedAt: updatedAt || 0, state: state || { items: [] }, calls: [] };
  a.snapshot = function () { return JSON.parse(JSON.stringify(a.state)); };
  a.applyLocal = function (s) { a.state = s; a.updatedAt = Date.now(); a.calls.push(["local", s]); };
  a.applyRemote = function (s, at) { a.state = s; a.updatedAt = at; a.calls.push(["remote", s, at]); };
  return a;
}

// JSON helper for fakeFetch handlers
function jsonRes(obj, status) { return { status: status || 200, json: obj }; }

// Build an adapter directly (bypassing the engine): __adapter(provider, config, saveConfig)
Clementine.sync.__adapter = function (provider, config, saveConfig) {
  var entry = Clementine.sync._registry()[provider];
  return entry.factory(config, { appId: "t", saveConfig: saveConfig || function () {} });
};

// Start an app in an isolated sandbox root. Call fakeStorage() first so tests never touch real storage.
function startApp(def, body) {
  var app = Clementine.createApp(Object.assign({ id: "t-app", autoStart: false, body: body === undefined ? '<div data-region="main"></div>' : body }, def));
  var root = mount("");
  app.start(root);
  Sour.cleanup(app.destroy);
  return app;
}

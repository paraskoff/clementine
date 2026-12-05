/* Clementine sync adapter: one file in a (secret) GitHub Gist.
   Gists have no conditional update, so push() re-reads the gist first and refuses to overwrite a
   version it has not seen (error code "conflict"). Without a gist id the first push creates a secret gist. */
(function (global) {
  "use strict";
  var C = global.Clementine, S = C.sync;
  var API = "https://api.github.com";

  S.register("gist", function (config, ctx) {
    var filename = config.filename || "clementine-" + ctx.appId + ".json";
    function headers() {
      return { Authorization: "Bearer " + config.token, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "Content-Type": "application/json" };
    }
    function explain(status) {
      if (status === 401) return "GitHub rejected the token. Check that it is valid and is a classic token with the gist scope.";
      if (status === 403) return "GitHub refused access (the token needs the gist scope, or a rate limit applies).";
      if (status === 404) return "Gist not found. Check the id, and that the token belongs to the gist's owner.";
      return null;
    }
    function version(g) { return g.history && g.history[0] && g.history[0].version; }
    function readGist() {
      return S.http(API + "/gists/" + encodeURIComponent(config.gistId), { headers: headers() }, explain).then(function (r) { return r.json(); });
    }
    function readFile(g) { // -> text or null
      var f = g.files && g.files[filename];
      if (!f) return Promise.resolve(null);
      if (!f.truncated) return Promise.resolve(f.content);
      return S.http(f.raw_url, { headers: { Authorization: "Bearer " + config.token } }, explain).then(function (r) { return r.text(); });
    }
    return {
      validate: function () { return config.token ? null : "Enter a classic GitHub token with the gist scope."; },
      test: function () {
        if (!config.gistId) {
          return S.http(API + "/gists?per_page=1", { headers: headers() }, explain).then(function () { return "Connected. A secret gist will be created on the first sync."; });
        }
        return readGist().then(function (g) { return g.files && g.files[filename] ? "Connected. Found " + filename + "." : "Connected. " + filename + " will be added on the first sync."; });
      },
      pull: function () {
        if (!config.gistId) return Promise.resolve(null);
        return readGist().then(function (g) {
          return readFile(g).then(function (text) {
            if (!text) return { state: null, rev: version(g) };
            var doc = JSON.parse(text);
            return { state: doc.state || null, updatedAt: Number(doc.updatedAt) || 0, rev: version(g) };
          });
        });
      },
      push: function (payload, rev) {
        var doc = { clementine: C.version, app: ctx.appId, updatedAt: payload.updatedAt, state: payload.state };
        var files = {}; files[filename] = { content: JSON.stringify(doc, null, 2) };
        if (!config.gistId) {
          return S.http(API + "/gists", { method: "POST", headers: headers(), body: JSON.stringify({ description: "Clementine data for " + ctx.appId, public: false, files: files }) }, explain)
            .then(function (r) { return r.json(); })
            .then(function (g) { config.gistId = g.id; ctx.saveConfig({ gistId: g.id }); return { rev: version(g) }; });
        }
        return readGist().then(function (g) {
          if (rev && version(g) !== rev) throw S.error("conflict", "The gist changed meanwhile.");
          return S.http(API + "/gists/" + encodeURIComponent(config.gistId), { method: "PATCH", headers: headers(), body: JSON.stringify({ files: files }) }, explain)
            .then(function (r) { return r.json(); })
            .then(function (g2) { return { rev: version(g2) }; });
        });
      }
    };
  }, {
    label: "GitHub Gist",
    help: "Stores one file in a secret gist. Create a classic personal access token with only the \"gist\" scope (GitHub, Settings, Developer settings, Tokens (classic)). Leave the gist id empty to create a new gist.",
    fields: [
      { name: "gistId", label: "Gist id", placeholder: "(created automatically)", hint: "Fill this on your other devices to share the same gist." },
      { name: "token", label: "Token", type: "password", required: true, hint: "Stored only on this device. Secret gists are unlisted, not encrypted." }
    ]
  });
})(window);

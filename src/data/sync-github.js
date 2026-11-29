/* Clementine sync adapter: one JSON file in a GitHub repository (Contents API).
   Conflict detection uses the file's blob sha: a PUT with a stale sha is rejected (409/422). */
(function (global) {
  "use strict";
  var C = global.Clementine, S = C.sync;
  var API = "https://api.github.com";

  S.register("github", function (config, ctx) {
    var path = String(config.path || "clementine-" + ctx.appId + ".json").replace(/^\/+/, "");
    function url() {
      return API + "/repos/" + encodeURIComponent(config.owner) + "/" + encodeURIComponent(config.repo) + "/contents/" + path.split("/").map(encodeURIComponent).join("/");
    }
    function headers(accept) {
      return { Authorization: "Bearer " + config.token, Accept: accept || "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };
    }
    function explain(status) {
      if (status === 401) return "GitHub rejected the token. Check that it is valid and has not expired.";
      if (status === 403) return "GitHub refused access (token lacks Contents read/write on this repository, or rate limit).";
      if (status === 404) return "Repository not found. Check owner and repository name, and that the token can see it.";
      if (status === 409 || status === 422) return "The file changed on GitHub meanwhile.";
      return null;
    }
    function read() { // -> null (no file yet) | { sha, doc }
      var q = config.branch ? "?ref=" + encodeURIComponent(config.branch) : "";
      return fetch(url() + q, { headers: headers() }).then(function (res) { return res; }, function () { throw S.error("network", "Could not reach GitHub. Check your connection."); })
        .then(function (res) {
          if (res.status === 404) {
            // 404 means "no such file" only when the repo itself is readable; GitHub also uses it for a bad repo/token.
            return fetch(API + "/repos/" + encodeURIComponent(config.owner) + "/" + encodeURIComponent(config.repo), { headers: headers() })
              .then(function (r2) { if (!r2.ok) throw S.error(r2.status === 404 ? "config" : "auth", explain(r2.status === 404 ? 404 : r2.status) || "Cannot read the repository."); return null; });
          }
          if (!res.ok) throw S.error(res.status === 401 || res.status === 403 ? "auth" : res.status >= 500 ? "server" : "config", explain(res.status) || "GitHub answered with HTTP " + res.status + ".");
          return res.json().then(function (meta) {
            if (meta.content && meta.encoding === "base64") return { sha: meta.sha, doc: JSON.parse(C.base64.decode(meta.content)) };
            return S.http(url() + q, { headers: headers("application/vnd.github.raw+json") }, explain).then(function (r) { return r.text(); })
              .then(function (text) { return { sha: meta.sha, doc: JSON.parse(text) }; });
          });
        });
    }
    return {
      validate: function () {
        if (!config.token) return "Enter a GitHub token.";
        if (!config.owner || !config.repo) return "Enter the repository owner and name.";
        return null;
      },
      test: function () {
        return read().then(function (r) { return r ? "Connected. Found " + path + "." : "Connected. " + path + " will be created on the first sync."; });
      },
      pull: function () {
        return read().then(function (r) {
          if (!r || !r.doc || !r.doc.state) return r ? { state: null, rev: r.sha } : null;
          return { state: r.doc.state, updatedAt: Number(r.doc.updatedAt) || 0, rev: r.sha };
        });
      },
      push: function (payload, rev) {
        var doc = { clementine: C.version, app: ctx.appId, updatedAt: payload.updatedAt, state: payload.state };
        var body = { message: "Clementine sync: " + ctx.appId, content: C.base64.encode(JSON.stringify(doc, null, 2)) };
        if (rev) body.sha = rev;
        if (config.branch) body.branch = config.branch;
        return S.http(url(), { method: "PUT", headers: Object.assign({ "Content-Type": "application/json" }, headers()), body: JSON.stringify(body) }, explain)
          .then(function (res) { return res.json(); })
          .then(function (data) { return { rev: data && data.content && data.content.sha }; });
      }
    };
  }, {
    label: "GitHub repository file",
    help: "Stores one JSON file in a repository you own. Use a fine-grained token limited to that repository with Contents: read and write.",
    fields: [
      { name: "owner", label: "Owner", placeholder: "your-github-name", required: true },
      { name: "repo", label: "Repository", placeholder: "my-app-data", required: true },
      { name: "path", label: "File path", placeholder: "data/app.json", hint: "Created on first sync. Defaults to clementine-<app>.json." },
      { name: "branch", label: "Branch", placeholder: "main", hint: "Leave empty for the default branch." },
      { name: "token", label: "Token", type: "password", required: true, hint: "Stored only on this device. Prefer a private repository." }
    ]
  });
})(window);

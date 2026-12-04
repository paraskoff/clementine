/* Clementine sync adapter: Google Sheets through a Google Apps Script web app.
   Wire format (kept simple so the script in docs/sync-gsheets-Code.gs stays tiny):
     POST text/plain  { token, action: "pull" }                              -> { ok, state, updatedAt }
     POST text/plain  { token, action: "push", updatedAt, state }            -> { ok }
   text/plain avoids a CORS preflight, which Apps Script cannot answer. */
(function (global) {
  "use strict";
  var C = global.Clementine, S = C.sync;

  S.register("gsheets", function (config) {
    function call(body) {
      return S.http(config.url, { method: "POST", redirect: "follow", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(Object.assign({ token: config.token }, body)) },
        function (status) { return status === 401 || status === 403 ? "Apps Script refused the request. Deploy it with access set to \"Anyone\"." : null; })
        .then(function (res) { return res.text(); })
        .then(function (text) {
          var data;
          try { data = JSON.parse(text); }
          catch (e) { throw S.error("config", "Apps Script returned a web page instead of JSON. Re-deploy it as a Web app with access \"Anyone\" and use the /exec URL."); }
          if (!data.ok) throw S.error(/token/i.test(data.error || "") ? "auth" : "config", data.error || "The script reported an error.");
          return data;
        });
    }
    return {
      validate: function () {
        if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(config.url || "")) return "Enter the Apps Script web app URL (it starts with https://script.google.com/).";
        if (!config.token) return "Enter the secret token you set in the script.";
        return null;
      },
      test: function () { return call({ action: "pull" }).then(function () { return "Connected to Google Sheets."; }); },
      pull: function () {
        return call({ action: "pull" }).then(function (d) {
          return d.state && typeof d.state === "object" ? { state: d.state, updatedAt: Number(d.updatedAt) || 0, rev: Number(d.updatedAt) || 0 } : null;
        });
      },
      push: function (payload) {
        return call({ action: "push", updatedAt: payload.updatedAt, state: payload.state }).then(function () { return { rev: payload.updatedAt }; });
      }
    };
  }, {
    label: "Google Sheets",
    help: "Paste the Apps Script web app URL and the token you chose in the script (see docs/sync-gsheets-Code.gs).",
    fields: [
      { name: "url", label: "Web app URL", type: "url", placeholder: "https://script.google.com/macros/s/.../exec", required: true },
      { name: "token", label: "Secret token", type: "password", required: true, hint: "Stored only on this device." }
    ]
  });
})(window);

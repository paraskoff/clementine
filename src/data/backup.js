/* Clementine data: backup and restore as a plain JSON file.
   File format: { clementine, format: 1, app, version, exportedAt, state }
   - device-local (ephemeral) keys and sync credentials are never included
   - restore either replaces local data or merges it (by id) with the file's data */
(function (global) {
  "use strict";
  var C = global.Clementine;

  function b64(text) {
    if (global.TextEncoder) {
      var bytes = new TextEncoder().encode(text), bin = "", step = 0x8000;
      for (var i = 0; i < bytes.length; i += step) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
      return btoa(bin);
    }
    return btoa(unescape(encodeURIComponent(text)));
  }
  C.base64 = {
    encode: b64,
    decode: function (b) {
      var bin = atob(String(b).replace(/\s/g, ""));
      if (global.TextDecoder) {
        var bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return new TextDecoder().decode(bytes);
      }
      return decodeURIComponent(escape(bin));
    }
  };

  function stamp() { return new Date().toISOString().slice(0, 10); }

  var backup = C.backup = {
    snapshot: function (app) {
      return { clementine: C.version, format: 1, app: app.id, version: app.version, exportedAt: new Date().toISOString(), state: app.snapshot() };
    },
    filename: function (app) { return app.id + "-backup-" + stamp() + ".json"; },

    // Save the backup. Inside Atelier this goes through the native "save file" picker;
    // in a normal browser it is a regular download.
    download: function (app) {
      var text = JSON.stringify(backup.snapshot(app), null, 2), name = backup.filename(app);
      if (C.hub.has("saveFile")) {
        C.hub.call("saveFile", name, "application/json", b64(text));
        return { via: "hub", name: name };
      }
      var url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
      var a = document.createElement("a");
      a.href = url; a.download = name; a.style.display = "none";
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1500); // some WebViews read the blob lazily
      return { via: "download", name: name };
    },

    // Copy the backup JSON to the clipboard (with a fallback for restricted contexts).
    copy: function (app) {
      var text = JSON.stringify(backup.snapshot(app), null, 2);
      if (global.navigator && navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacyCopy(text); });
      }
      return Promise.resolve(legacyCopy(text));
    },

    // Validate a backup (text) for this app and return its state, migrated if needed. Throws friendly errors.
    parse: function (text, app) {
      var data;
      try { data = JSON.parse(text); } catch (e) { throw new Error("This file is not valid JSON."); }
      if (!C.isPlainObject(data)) throw new Error("This file does not look like a backup.");
      var state = data.state;
      if (state === undefined) {
        var keys = Object.keys(app.snapshot());
        if (keys.some(function (k) { return Object.prototype.hasOwnProperty.call(data, k); })) state = data; // bare state object
      }
      if (!C.isPlainObject(state)) throw new Error("This file does not look like a backup of this app.");
      if (data.app && data.app !== app.id) throw new Error('This backup belongs to "' + data.app + '", not "' + app.id + '".');
      if (data.version !== undefined && data.version !== app.version && app.def.persist && typeof app.def.persist.migrate === "function") state = app.def.persist.migrate(state, data.version);
      if (!C.isPlainObject(state)) throw new Error("The backup could not be upgraded to this app version.");
      return state;
    },

    // mode: "replace" | "merge"
    restore: function (app, text, mode) {
      var incoming = backup.parse(text, app);
      if (mode === "merge") {
        var merge = typeof app.def.merge === "function" ? app.def.merge : C.sync.mergeById;
        app.applyLocal(merge(app.snapshot(), incoming, { remoteNewer: true }));
      } else app.applyLocal(incoming);
      return incoming;
    }
  };

  function legacyCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;top:0;left:0;opacity:0";
    document.body.appendChild(ta); ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }
})(window);

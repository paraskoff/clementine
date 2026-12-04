/* Clementine core: mergeById, the default way to merge two states (used by backup "Merge" and, optionally, sync). */
(function (global) {
  "use strict";
  var C = global.Clementine;


  // Merge two states: arrays of {id} objects are united by id (newer updatedAt wins, otherwise the
  // remote copy wins when remoteNewer). Other keys come from the newer side. Deletions do not propagate.
  function time(v) { return typeof v === "number" ? v : v ? Date.parse(v) || 0 : 0; }
  function mergeById(local, remote, opts) {
    var remoteNewer = !opts || opts.remoteNewer !== false, out = {};
    var keys = Object.keys(local || {});
    Object.keys(remote || {}).forEach(function (k) { if (keys.indexOf(k) < 0) keys.push(k); });
    keys.forEach(function (k) {
      var a = local && local[k], b = remote && remote[k];
      if (a === undefined) { out[k] = b; return; }
      if (b === undefined) { out[k] = a; return; }
      var idArrays = Array.isArray(a) && Array.isArray(b) && a.concat(b).every(function (x) { return C.isPlainObject(x) && x.id !== undefined; });
      if (!idArrays) { out[k] = remoteNewer ? b : a; return; }
      var byId = {}, order = [];
      a.forEach(function (x) { byId[x.id] = x; order.push(x.id); });
      b.forEach(function (x) {
        if (!Object.prototype.hasOwnProperty.call(byId, x.id)) { byId[x.id] = x; order.push(x.id); return; }
        var la = time(byId[x.id].updatedAt), lb = time(x.updatedAt);
        if (lb > la || (lb === la && remoteNewer)) byId[x.id] = x;
      });
      out[k] = order.map(function (id) { return byId[id]; });
    });
    return out;
  }

  C.mergeById = mergeById;
})(window);

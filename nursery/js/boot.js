/* Nursery: report startup errors in the diagnostics panel. Loaded first, so it also catches mistakes in the other files.
   (Errors inside Clementine itself, which loads before the app's files, are not routed here.) */
window.__SPROUTS_NURSERY_READY__ = false;

function nurseryBootError(message) {
  if (window.__SPROUTS_NURSERY_READY__) return;
  var status = document.querySelector('[data-region="status"]');
  if (status) status.textContent = "Nursery startup error";
  var box = document.querySelector("#js-diagnostics");
  if (box) {
    box.hidden = false;
    box.replaceChildren();
    var item = document.createElement("div");
    item.className = "diag-item";
    var source = document.createElement("div");
    source.className = "diag-source";
    source.textContent = "Nursery / Clementine runtime";
    var msg = document.createElement("div");
    msg.className = "diag-message";
    msg.textContent = message;
    item.append(source, msg);
    box.append(item);
  }
}

window.addEventListener("error", function (e) { nurseryBootError(e.message || "Unknown startup error"); });
window.addEventListener("unhandledrejection", function (e) { nurseryBootError(String(e.reason && e.reason.message || e.reason)); });

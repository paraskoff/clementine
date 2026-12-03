/* Nursery: report startup errors in the diagnostics panel. Loaded first, so it also catches mistakes in the other files.
   (Errors inside Clementine itself, which loads before the app's files, are not routed here.) */
window.__CLEMENTINE_STUDIO_READY__ = false;

function studioBootError(message) {
  if (window.__CLEMENTINE_STUDIO_READY__) return;
  var status = document.querySelector('[data-region="status"]');
  if (status) status.textContent = "Studio startup error";
  var box = document.querySelector("#js-diagnostics");
  if (box) {
    box.hidden = false;
    box.replaceChildren();
    var item = document.createElement("div");
    item.className = "diag-item";
    var source = document.createElement("div");
    source.className = "diag-source";
    source.textContent = "Studio / Clementine runtime";
    var msg = document.createElement("div");
    msg.className = "diag-message";
    msg.textContent = message;
    item.append(source, msg);
    box.append(item);
  }
}

window.addEventListener("error", function (e) { studioBootError(e.message || "Unknown startup error"); });
window.addEventListener("unhandledrejection", function (e) { studioBootError(String(e.reason && e.reason.message || e.reason)); });

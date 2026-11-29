/**
 * Clementine <-> Google Sheets sync backend.
 *
 * Setup (once per app):
 *   1. Create a Google Sheet. Open Extensions > Apps Script and paste this file.
 *   2. Project Settings > Script properties > add  TOKEN = a long random secret you invent.
 *   3. Deploy > New deployment > type "Web app", Execute as: Me, Who has access: Anyone.
 *      Copy the Web app URL (it ends in /exec).
 *   4. In the app: Settings > Sync > Google Sheets, paste the URL and the same token.
 *
 * After changing this script, use Deploy > Manage deployments > Edit > New version, or the old code keeps running.
 * "Anyone" only means anyone who knows the URL AND the token can call it; requests without the right token are rejected.
 *
 * Protocol (what the app sends, as text/plain JSON so no CORS preflight is needed):
 *   { token, action: "pull" }                       -> { ok: true, state, updatedAt }   (state null when empty)
 *   { token, action: "push", updatedAt, state }     -> { ok: true }
 * Data is stored as JSON text split over rows in the sheet "ClementineData" (a single cell holds at most 50,000 characters).
 * Use one script / spreadsheet per app.
 */

var SHEET_NAME = "ClementineData";
var CHUNK = 40000;

function doPost(e) {
  try {
    var req = JSON.parse(e.postData.contents);
    var token = PropertiesService.getScriptProperties().getProperty("TOKEN");
    if (!token || req.token !== token) return reply({ ok: false, error: "Invalid token" });

    var lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      if (req.action === "pull") return reply(Object.assign({ ok: true }, read()));
      if (req.action === "push") { write(req.state, req.updatedAt); return reply({ ok: true }); }
      return reply({ ok: false, error: "Unknown action" });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return reply({ ok: false, error: String(err && err.message || err) });
  }
}

// Visiting the URL in a browser only tells you the script is deployed.
function doGet() { return reply({ ok: true, message: "Clementine sync is deployed. Use the app to sync." }); }

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function sheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
}

// Row 1: A1 = updatedAt. Rows 2..n: one chunk of the JSON text per row (column A).
function read() {
  var sh = sheet(), last = sh.getLastRow();
  if (last < 2) return { state: null, updatedAt: 0 };
  var updatedAt = Number(sh.getRange(1, 1).getValue()) || 0;
  var parts = sh.getRange(2, 1, last - 1, 1).getValues().map(function (r) { return String(r[0]); });
  var text = parts.join("");
  return { state: text ? JSON.parse(text) : null, updatedAt: updatedAt };
}

function write(state, updatedAt) {
  var sh = sheet(), text = JSON.stringify(state), rows = [];
  for (var i = 0; i < text.length; i += CHUNK) rows.push([text.substr(i, CHUNK)]);
  sh.clear();
  sh.getRange(1, 1).setValue(Number(updatedAt) || 0);
  if (rows.length) sh.getRange(2, 1, rows.length, 1).setNumberFormat("@").setValues(rows);
}

/* Clementine core: calendar-date helpers on ISO "YYYY-MM-DD" strings (local time, no timezone surprises). */
(function (global) {
  "use strict";
  var C = global.Clementine;
  var DAY = 86400000;

  function pad(n) { return String(n).padStart(2, "0"); }
  function fmt(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function today() { return fmt(new Date()); }

  // Strict parse: returns a local Date at midnight, or null for anything that is not a real date.
  function parse(iso) {
    var m = typeof iso === "string" && /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!m) return null;
    var y = +m[1], mo = +m[2] - 1, d = +m[3], dt = new Date(y, mo, d);
    return dt.getFullYear() === y && dt.getMonth() === mo && dt.getDate() === d ? dt : null;
  }

  function addDays(iso, n) {
    var d = parse(iso) || parse(today());
    d.setDate(d.getDate() + n);
    return fmt(d);
  }

  // Add months/years keeping the day of month when possible (31 Jan + 1 month -> 28/29 Feb).
  function addMonths(iso, n) {
    var d = parse(iso) || parse(today()), day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + n);
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    return fmt(d);
  }

  // add(iso, 2, "weeks"); units: days, weeks, months, years
  function add(iso, n, unit) {
    n = Number(n) || 0;
    switch (unit) {
      case "weeks": return addDays(iso, n * 7);
      case "months": return addMonths(iso, n);
      case "years": return addMonths(iso, n * 12);
      default: return addDays(iso, n);
    }
  }

  // Whole days from a to b (b - a). Both ISO strings; invalid input gives NaN.
  function diffDays(a, b) {
    var da = parse(a), db = parse(b);
    return da && db ? Math.round((db - da) / DAY) : NaN;
  }

  function relative(iso, now) {
    var n = diffDays(now || today(), iso);
    if (isNaN(n)) return "";
    if (n === 0) return C.t("cl.date.today");
    if (n === 1) return C.t("cl.date.tomorrow");
    if (n === -1) return C.t("cl.date.yesterday");
    return n > 0 ? C.t("cl.date.inDays", { count: n }) : C.t("cl.date.daysAgo", { count: Math.abs(n) });
  }

  // Date in the language in use (the browser's own when the app has no translations); the raw string when it is not a valid date.
  function human(iso, opts) {
    var d = parse(iso), loc = C.activeI18n ? C.activeI18n.intlLocale() : undefined;
    return d ? d.toLocaleDateString(loc, opts || { month: "short", day: "numeric", year: "numeric" }) : (iso || "");
  }

  C.dates = { fmt: fmt, today: today, parse: parse, addDays: addDays, addMonths: addMonths, add: add, diffDays: diffDays, relative: relative, human: human };
})(window);

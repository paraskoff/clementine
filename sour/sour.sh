#!/bin/sh
# sour.sh - build a Sour test runner page and (optionally) run it headless.
#
#   sour/sour.sh [--headless] [--verbose] [--grep TEXT] [--no-open] <test-dir | page.html>
#
# <test-dir>   every *.test.js below it is bundled into out/sour-<name>.html. An optional
#              <test-dir>/sour.include lists extra files (paths relative to the repo root,
#              one per line, '#' comments allowed): *.css and *.js are inlined before the tests.
# <page.html>  a ready-made page that already loads sour.js (e.g. out/<app>.test.html).
# --headless   run the page in Chromium/Chrome, print the report, exit 0 (all green),
#              1 (failures) or 2 (no result: crash/timeout) or 3 (no browser found).
#
# Strictly POSIX sh (runs under dash). No Node, no other dependencies.
set -eu

SOUR_DIR=$(cd "$(dirname "$0")" && pwd)
ROOT=$(dirname "$SOUR_DIR")
HEADLESS=0; VERBOSE=0; OPEN=1; GREP=""; TARGET=""

usage() { sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'; }

while [ $# -gt 0 ]; do
  case "$1" in
    --headless) HEADLESS=1 ;;
    --verbose|-v) VERBOSE=1 ;;
    --no-open) OPEN=0 ;;
    --grep) shift; [ $# -gt 0 ] || { echo "sour: --grep needs a value" >&2; exit 64; }; GREP=$1 ;;
    -h|--help) usage; exit 0 ;;
    -*) echo "sour: unknown option $1" >&2; usage >&2; exit 64 ;;
    *) TARGET=$1 ;;
  esac
  shift
done
[ -n "$TARGET" ] || { usage >&2; exit 64; }

TMP=$(mktemp -d "${TMPDIR:-/tmp}/sour.XXXXXX")
trap 'rm -rf "$TMP"' EXIT INT TERM

# splice TEMPLATE OUTPUT SPECFILE : every template line equal to a marker is replaced by the
# contents of the matching file (spec lines look like "<!--MARK-->=/path/to/file"). Reading files
# with getline keeps &, \ and / in the payload untouched.
splice() {
  awk -v specfile="$3" '
    BEGIN { while ((getline l < specfile) > 0) { p = index(l, "="); if (p) m[substr(l, 1, p - 1)] = substr(l, p + 1) } }
    { if ($0 in m) { f = m[$0]; while ((getline line < f) > 0) print line; close(f) } else print }
  ' "$1" > "$2"
}

cat_files() { # cat each file followed by a newline
  for f in "$@"; do cat "$f"; printf '\n'; done
}

case "$TARGET" in
  *.html)
    [ -f "$TARGET" ] || { echo "sour: no such page: $TARGET" >&2; exit 66; }
    PAGE=$(cd "$(dirname "$TARGET")" && pwd)/$(basename "$TARGET")
    ;;
  *)
    [ -d "$TARGET" ] || { echo "sour: no such directory: $TARGET" >&2; exit 66; }
    DIR=$(cd "$TARGET" && pwd)
    : > "$TMP/inc.css"; : > "$TMP/inc.js"; : > "$TMP/tests.js"
    if [ -f "$DIR/sour.include" ]; then
      while IFS= read -r line || [ -n "$line" ]; do
        case "$line" in ''|'#'*) continue ;; esac
        [ -f "$ROOT/$line" ] || { echo "sour: sour.include: missing $ROOT/$line (did you run ./build.sh --lib?)" >&2; exit 66; }
        case "$line" in
          *.css) cat_files "$ROOT/$line" >> "$TMP/inc.css" ;;
          *.js) cat_files "$ROOT/$line" >> "$TMP/inc.js" ;;
          *) echo "sour: sour.include: only .css/.js allowed: $line" >&2; exit 64 ;;
        esac
      done < "$DIR/sour.include"
    fi
    find "$DIR" -name '*.test.js' | sort > "$TMP/tests.list"
    [ -s "$TMP/tests.list" ] || { echo "sour: no *.test.js files under $DIR" >&2; exit 66; }
    # shellcheck disable=SC2046
    while IFS= read -r f; do cat_files "$f" >> "$TMP/tests.js"; done < "$TMP/tests.list"
    cat "$SOUR_DIR/sour.css" "$TMP/inc.css" > "$TMP/all.css"
    cat_files "$SOUR_DIR/sour.js" > "$TMP/sour.js"
    for f in "$TMP/all.css" "$TMP/sour.js" "$TMP/inc.js" "$TMP/tests.js"; do
      if grep -q '</script' "$f"; then echo "sour: a bundled file contains a literal </script> sequence" >&2; exit 65; fi
    done
    {
      echo "<!--SOUR:CSS-->=$TMP/all.css"
      echo "<!--SOUR:SOUR-->=$TMP/sour.js"
      echo "<!--SOUR:LIBS-->=$TMP/inc.js"
      echo "<!--SOUR:TESTS-->=$TMP/tests.js"
    } > "$TMP/spec"
    mkdir -p "$ROOT/out"
    NAME=$(printf '%s' "${DIR#"$ROOT"/}" | tr '/ ' '--')
    PAGE="$ROOT/out/sour-$NAME.html"
    splice "$SOUR_DIR/runner.template.html" "$PAGE" "$TMP/spec"
    ;;
esac

QUERY=""
if [ -n "$GREP" ]; then QUERY="?grep=$(printf '%s' "$GREP" | sed 's/%/%25/g; s/ /%20/g; s/&/%26/g; s/#/%23/g')"; fi

if [ "$HEADLESS" -eq 0 ]; then
  echo "sour: runner page: $PAGE"
  if [ "$OPEN" -eq 1 ] && [ -t 1 ] && command -v xdg-open >/dev/null 2>&1; then
    xdg-open "file://$PAGE$QUERY" >/dev/null 2>&1 || true
  fi
  exit 0
fi

BROWSER=${SOUR_BROWSER:-}
if [ -z "$BROWSER" ]; then
  for b in chromium chromium-browser google-chrome google-chrome-stable chrome; do
    if command -v "$b" >/dev/null 2>&1; then BROWSER=$b; break; fi
  done
fi
if [ -z "$BROWSER" ]; then
  echo "sour: no Chromium/Chrome found (set SOUR_BROWSER). Open this page manually: $PAGE" >&2
  exit 3
fi

BUDGET=${SOUR_BUDGET:-30000}
TIMEOUT_CMD=""
if command -v timeout >/dev/null 2>&1; then TIMEOUT_CMD="timeout 180"; fi
# shellcheck disable=SC2086
$TIMEOUT_CMD "$BROWSER" --headless=new --disable-gpu --no-first-run --disable-extensions \
  --disable-background-networking --user-data-dir="$TMP/profile" \
  --virtual-time-budget="$BUDGET" --dump-dom "file://$PAGE$QUERY" > "$TMP/dom.html" 2> "$TMP/err.txt" || true

grep '^SOUR|' "$TMP/dom.html" | sed 's/^SOUR| \{0,1\}//' > "$TMP/report.txt" || true
if ! grep -q '^RESULT ' "$TMP/report.txt"; then
  echo "sour: no result from the page (crash, timeout or a script error before tests ran)" >&2
  echo "--- browser stderr (tail) ---" >&2
  tail -n 15 "$TMP/err.txt" >&2 || true
  exit 2
fi

if [ "$VERBOSE" -eq 1 ]; then cat "$TMP/report.txt"
else grep -v '^ok   \|^skip ' "$TMP/report.txt"; fi

RESULT=$(grep '^RESULT ' "$TMP/report.txt")
case "$RESULT" in
  *" failed=0 "*) exit 0 ;;
  *) exit 1 ;;
esac

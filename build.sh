#!/bin/sh
# build.sh - assemble a Clementine app into ONE standalone HTML file.
#
#   ./build.sh <app-dir> [options]      build out/<id>.html
#   ./build.sh --lib                    (re)generate dist/clementine.css and dist/clementine.js
#   ./build.sh --kitchen-sink           (re)generate docs/kitchen-sink.html
#
# An app dir contains: app.js, body.html, [app.css], [manifest.json], [icon.png], [tests/*.test.js].
#
# Options:
#   --out DIR            output directory (default: out)
#   --palette NAME       default colour palette (default: manifest "palette" or "clementine")
#   --palettes a,b,c     only bundle these palettes (default: all; "clementine" is always included)
#   --only-sync a,b|none only bundle these sync adapters: gsheets,github,gist (default: all)
#   --shake              leave out framework modules this app does not use (dates, sync, forms); prints what was dropped
#   --min                also write out/<id>.min.html (minified: comments, blank lines and indentation removed)
#   --zip                also write out/<id>.zip (index.html + manifest.json + icon) for Crate; index.html is the
#                        minified build, so --zip implies --min
#   --tests              also write out/<id>.test.html (the app plus Sour and tests/*.test.js)
#   -h, --help           show this help
#
# Needs only a POSIX sh plus cat/awk/sed/cksum (and zip for --zip). Runs under dash.
# Output is deterministic: the same sources always give the same bytes.
set -eu

HERE=$(cd "$(dirname "$0")" && pwd)
SRC=$HERE/src
OUT=$HERE/out
APP=""; PALETTE=""; PALETTES=""; ONLY_SYNC=""; ZIP=0; TESTS=0; LIB=0; KITCHEN=0; SHAKE=0; MIN=0; SKIP=""

die() { echo "build: $*" >&2; exit 1; }
usage() { sed -n '2,25p' "$0" | sed 's/^# \{0,1\}//'; }

while [ $# -gt 0 ]; do
  case "$1" in
    --out) shift; [ $# -gt 0 ] || die "--out needs a value"; case "$1" in /*) OUT=$1 ;; *) OUT=$PWD/$1 ;; esac ;;
    --palette|--theme) shift; [ $# -gt 0 ] || die "--palette needs a value"; PALETTE=$1 ;;
    --palettes) shift; [ $# -gt 0 ] || die "--palettes needs a value"; PALETTES=$1 ;;
    --only-sync) shift; [ $# -gt 0 ] || die "--only-sync needs a value"; ONLY_SYNC=$1 ;;
    --only-sync=*) ONLY_SYNC=${1#--only-sync=} ;;
    --palettes=*) PALETTES=${1#--palettes=} ;;
    --palette=*) PALETTE=${1#--palette=} ;;
    --zip) ZIP=1 ;;
    --shake) SHAKE=1 ;;
    --min) MIN=1 ;;
    --tests) TESTS=1 ;;
    --lib) LIB=1 ;;
    --kitchen-sink) KITCHEN=1 ;;
    -h|--help) usage; exit 0 ;;
    -*) die "unknown option: $1" ;;
    *) [ -z "$APP" ] || die "only one app directory can be given"; APP=$1 ;;
  esac
  shift
done

[ "$ZIP" -eq 0 ] || MIN=1     # the Crate zip always carries the minified build
[ "$LIB" -eq 1 ] || [ "$KITCHEN" -eq 1 ] || [ -n "$APP" ] || { usage >&2; exit 64; }

TMP=$(mktemp -d "${TMPDIR:-/tmp}/clementine.XXXXXX")
trap 'rm -rf "$TMP"' EXIT INT TERM

VERSION=$(tr -d ' \n\r' < "$SRC/VERSION")

# ---------------------------------------------------------------- helpers
cat_files() { for f in "$@"; do cat "$f"; printf '\n'; done; }

# splice TEMPLATE OUTPUT SPECFILE: replace each template line equal to a marker by the contents
# of the mapped file. Spec lines: "<!--MARKER-->=/path". getline keeps &, \ and / untouched.
splice() {
  awk -v specfile="$3" '
    BEGIN { while ((getline l < specfile) > 0) { p = index(l, "="); if (p) m[substr(l, 1, p - 1)] = substr(l, p + 1) } }
    { if ($0 in m) { f = m[$0]; while ((getline line < f) > 0) print line; close(f) } else print }
  ' "$1" > "$2"
}

# json_get FILE KEY: value of a flat, single-line  "key": "value"  pair (empty if missing)
json_get() {
  [ -f "$1" ] || return 0
  sed -n 's/.*"'"$2"'"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$1" | head -n 1
}

html_escape() { printf '%s' "$1" | sed 's/&/\&amp;/g; s/</\&lt;/g; s/>/\&gt;/g; s/"/\&quot;/g'; }
js_escape() { printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g; s/<\//<\\\//g'; }

in_list() { # in_list NEEDLE "a,b,c"
  case ",$2," in *",$1,"*) return 0 ;; *) return 1 ;; esac
}

check_no_script_end() {
  if grep -q '</script' "$1"; then die "$2 contains a literal </script sequence (write <\\/script instead)"; fi
}


# ------------------------------------------------------- minifiers
# Deliberately conservative (POSIX awk only): they never change what the code means.
# CSS: strip comments, collapse whitespace, drop spaces around { } ; , and after ':'.
min_css() {
  awk '{ s = s $0 "\n" } END {
    while ((i = index(s, "/*")) > 0) { j = index(substr(s, i + 2), "*/"); if (!j) break; s = substr(s, 1, i - 1) substr(s, i + j + 3) }
    gsub(/[ \t\r\n]+/, " ", s)
    gsub(/ ?\{ ?/, "{", s); gsub(/ ?\} ?/, "}", s); gsub(/ ?; ?/, ";", s); gsub(/: /, ":", s); gsub(/, /, ",", s)
    gsub(/;\}/, "}", s)
    sub(/^ /, "", s); sub(/ $/, "", s)
    print s
  }' "$1"
}
# JS: drop whole-line // comments, whole-line /* */ blocks, blank lines and leading/trailing whitespace.
# Newlines are kept, so automatic semicolon insertion behaves exactly as before.
min_js() {
  awk '
    inblock { if (index($0, "*/")) inblock = 0; next }
    /^[ \t]*\/\// { next }
    /^[ \t]*\/\*/ { if (!index($0, "*/")) inblock = 1; next }
    { sub(/^[ \t]+/, ""); sub(/[ \t\r]+$/, ""); if ($0 != "") print }
  ' "$1"
}
# HTML (body.html): drop comments and indentation.
min_html() {
  awk '
    inc { if (index($0, "-->")) { inc = 0; sub(/^.*-->/, "") } else next }
    { while ((i = index($0, "<!--")) > 0) { j = index(substr($0, i), "-->"); if (j) $0 = substr($0, 1, i - 1) substr($0, i + j + 2); else { $0 = substr($0, 1, i - 1); inc = 1; break } }
      sub(/^[ \t]+/, ""); sub(/[ \t\r]+$/, ""); if ($0 != "") print }
  ' "$1"
}

# shake_detect APPDIR: sets SKIP to the order.txt entries this app can do without.
shake_detect() {
  SKIP=""; DROPPED=""
  text=$(cat "$1/app.js" "$1/body.html")
  # dates: only used through Clementine.dates
  if ! printf '%s' "$text" | grep -q 'dates'; then SKIP="$SKIP core/dates.js"; DROPPED="$DROPPED dates"; fi
  # sync: the app turned it off (sync: false) and never calls the sync API
  if grep -Eq 'sync:[[:space:]]*false' "$1/app.js" && ! printf '%s' "$text" | grep -Eq '(Clementine|app|C)\.sync|sync\.(register|providers|create|merge)'; then
    while IFS= read -r l; do case "$l" in data/sync*.js) SKIP="$SKIP $l" ;; esac; done < "$SRC/order.txt"
    DROPPED="$DROPPED sync"
    # the form helpers are only used by the sync settings in the framework itself
    if ! printf '%s' "$text" | grep -q 'forms'; then SKIP="$SKIP ui/forms.js"; DROPPED="$DROPPED forms"; fi
  fi
  SKIP=${SKIP# }
}

# ------------------------------------------------- framework assembly
# Reads src/order.txt, honouring --palettes and --only-sync. Produces $TMP/fw.css and $TMP/fw.js.
assemble_framework() {
  : > "$TMP/css.list"; : > "$TMP/js.list"
  [ -f "$SRC/order.txt" ] || die "missing $SRC/order.txt"
  while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in ''|'#'*) continue ;; esac
    case " $SKIP " in *" $line "*) continue ;; esac
    [ -f "$SRC/$line" ] || die "order.txt lists a missing file: src/$line"
    case "$line" in
      themes/*.css)
        name=${line#themes/}; name=${name%.css}
        if [ -n "$PALETTES" ] && [ "$name" != "clementine" ] && ! in_list "$name" "$PALETTES"; then continue; fi
        echo "$SRC/$line" >> "$TMP/css.list" ;;
      *.css) echo "$SRC/$line" >> "$TMP/css.list" ;;
      data/sync-*.js)
        name=${line#data/sync-}; name=${name%.js}
        if [ -n "$ONLY_SYNC" ] && ! in_list "$name" "$ONLY_SYNC"; then continue; fi
        echo "$SRC/$line" >> "$TMP/js.list" ;;
      *.js) echo "$SRC/$line" >> "$TMP/js.list" ;;
      *) die "order.txt: unsupported file type: $line" ;;
    esac
  done < "$SRC/order.txt"
  if [ -n "$PALETTES" ]; then
    for p in $(printf '%s' "$PALETTES" | tr ',' ' '); do
      [ -f "$SRC/themes/$p.css" ] || die "unknown palette: $p (see src/themes/)"
    done
  fi
  if [ -n "$ONLY_SYNC" ] && [ "$ONLY_SYNC" != "none" ]; then
    for p in $(printf '%s' "$ONLY_SYNC" | tr ',' ' '); do
      [ -f "$SRC/data/sync-$p.js" ] || die "unknown sync adapter: $p (gsheets, github, gist)"
    done
  fi
  : > "$TMP/fw.css"; : > "$TMP/fw.js"
  while IFS= read -r f; do cat_files "$f" >> "$TMP/fw.css"; done < "$TMP/css.list"
  while IFS= read -r f; do cat_files "$f" >> "$TMP/fw.js"; done < "$TMP/js.list"
  # tell the runtime which palettes were actually bundled (order = order.txt)
  names=""
  while IFS= read -r f; do
    case "$f" in "$SRC"/themes/*.css) n=${f##*/}; names="$names\"${n%.css}\"," ;; esac
  done < "$TMP/css.list"
  printf '/* generated by build.sh: palettes bundled in this build */\nwindow.Clementine.paletteNames = [%s];\n' "${names%,}" >> "$TMP/fw.js"
  check_no_script_end "$TMP/fw.js" "the framework JavaScript"
  BUILD_ID=$(cat "$TMP/fw.css" "$TMP/fw.js" | cksum | awk '{print $1}')
}

# ------------------------------------------------------------- --lib
if [ "$LIB" -eq 1 ]; then
  assemble_framework
  mkdir -p "$HERE/dist"
  { printf '/* Clementine %s (build %s) */\n' "$VERSION" "$BUILD_ID"; cat "$TMP/fw.css"; } > "$HERE/dist/clementine.css"
  { printf '/* Clementine %s (build %s) */\n' "$VERSION" "$BUILD_ID"; cat "$TMP/fw.js"; } > "$HERE/dist/clementine.js"
  echo "build: wrote dist/clementine.css and dist/clementine.js (version $VERSION, build $BUILD_ID)"
  [ -n "$APP" ] || [ "$KITCHEN" -eq 1 ] || exit 0
fi

# ---------------------------------------------------------- --kitchen-sink
if [ "$KITCHEN" -eq 1 ]; then
  [ -f "$HERE/docs/kitchen-sink.src.html" ] || die "missing docs/kitchen-sink.src.html"
  assemble_framework
  : > "$TMP/ks.build"
  printf 'window.__CLEMENTINE_BUILD__ = {"id":"kitchen-sink","name":"Clementine kitchen sink","version":"%s","build":"%s","palette":"clementine","test":false};\n' \
    "$VERSION" "$BUILD_ID" > "$TMP/ks.build"
  {
    echo "<!--CLEMENTINE:BUILD-->=$TMP/ks.build"
    echo "<!--CLEMENTINE:CSS-->=$TMP/fw.css"
    echo "<!--CLEMENTINE:JS-->=$TMP/fw.js"
  } > "$TMP/ks.spec"
  splice "$HERE/docs/kitchen-sink.src.html" "$HERE/docs/kitchen-sink.html" "$TMP/ks.spec"
  echo "build: wrote docs/kitchen-sink.html"
  [ -n "$APP" ] || exit 0
fi

# --------------------------------------------------------------- app build
[ -d "$APP" ] || die "no such app directory: $APP"
APP=$(cd "$APP" && pwd)
[ -f "$APP/app.js" ] || die "$APP/app.js is missing"
[ -f "$APP/body.html" ] || die "$APP/body.html is missing"
MANIFEST=$APP/manifest.json

ID=$(json_get "$MANIFEST" id)
[ -n "$ID" ] || ID=$(basename "$APP")
case "$ID" in *[!a-z0-9-]*|'') die "app id '$ID' must use only a-z, 0-9 and '-' (set \"id\" in manifest.json)" ;; esac
NAME=$(json_get "$MANIFEST" name); [ -n "$NAME" ] || NAME=$ID
if [ -z "$PALETTE" ]; then PALETTE=$(json_get "$MANIFEST" palette); fi
[ -n "$PALETTE" ] || PALETTE=clementine
[ -f "$SRC/themes/$PALETTE.css" ] || die "unknown palette: $PALETTE (see src/themes/)"
if [ -n "$PALETTES" ] && [ "$PALETTE" != "clementine" ] && ! in_list "$PALETTE" "$PALETTES"; then
  die "default palette '$PALETTE' is not in --palettes $PALETTES"
fi
grep -q "id:[[:space:]]*[\"']$ID[\"']" "$APP/app.js" ||
  echo "build: warning: app.js does not contain  id: \"$ID\"  (createApp id must match the manifest/dir id)" >&2

if [ "$SHAKE" -eq 1 ]; then shake_detect "$APP"; fi
assemble_framework
if [ "$SHAKE" -eq 1 ]; then echo "build: shake: dropped${DROPPED:- nothing (everything is used)}"; fi
check_no_script_end "$APP/app.js" "app.js"
check_no_script_end "$APP/body.html" "body.html"

make_build_file() { # $1 = test flag (true/false)
  printf 'window.__CLEMENTINE_BUILD__ = {"id":"%s","name":"%s","version":"%s","build":"%s","palette":"%s","test":%s};\n' \
    "$ID" "$(js_escape "$NAME")" "$VERSION" "$BUILD_ID" "$PALETTE" "$1"
}
printf '<title>%s</title>\n' "$(html_escape "$NAME")" > "$TMP/title.html"
printf '<!-- Built with Clementine %s (build %s) -->\n' "$VERSION" "$BUILD_ID" > "$TMP/stamp.html"
: > "$TMP/empty"
if [ -f "$APP/app.css" ]; then cp "$APP/app.css" "$TMP/app.css"; else : > "$TMP/app.css"; fi

mkdir -p "$OUT"
build_page() { # build_page OUTFILE TESTFLAG CSSFILE TESTSFILE
  make_build_file "$2" > "$TMP/build.js"
  {
    echo "<!--CLEMENTINE:TITLE-->=$TMP/title.html"
    echo "<!--CLEMENTINE:STAMP-->=$TMP/stamp.html"
    echo "<!--CLEMENTINE:BUILD-->=$TMP/build.js"
    echo "<!--CLEMENTINE:CSS-->=${FW_CSS:-$TMP/fw.css}"
    echo "<!--CLEMENTINE:APPCSS-->=$3"
    echo "<!--CLEMENTINE:BODY-->=${BODY:-$APP/body.html}"
    echo "<!--CLEMENTINE:JS-->=${FW_JS:-$TMP/fw.js}"
    echo "<!--CLEMENTINE:APPJS-->=${APP_JS:-$APP/app.js}"
    echo "<!--CLEMENTINE:TESTS-->=$4"
  } > "$TMP/spec"
  splice "$HERE/template.html" "$1" "$TMP/spec"
}

build_page "$OUT/$ID.html" false "$TMP/app.css" "$TMP/empty"
echo "build: wrote ${OUT#"$PWD"/}/$ID.html ($(wc -c < "$OUT/$ID.html" | tr -d ' ') bytes, Clementine $VERSION build $BUILD_ID)"

if [ "$TESTS" -eq 1 ]; then
  SOUR=$HERE/sour
  [ -f "$SOUR/sour.js" ] || die "sour/sour.js is missing"
  : > "$TMP/tests.js"
  if [ -d "$APP/tests" ]; then
    find "$APP/tests" -name '*.test.js' | sort > "$TMP/tests.list"
    while IFS= read -r f; do cat_files "$f" >> "$TMP/tests.js"; done < "$TMP/tests.list"
  fi
  [ -s "$TMP/tests.js" ] || die "--tests: no *.test.js files in $APP/tests"
  check_no_script_end "$TMP/tests.js" "the test files"
  cat "$TMP/app.css" "$SOUR/sour.css" > "$TMP/app-test.css"
  {
    printf '<script>\n'; cat_files "$SOUR/sour.js"; printf '</script>\n'
    printf '<script>\n'; cat "$TMP/tests.js"; printf '</script>\n'
  } > "$TMP/tests.html"
  build_page "$OUT/$ID.test.html" true "$TMP/app-test.css" "$TMP/tests.html"
  echo "build: wrote ${OUT#"$PWD"/}/$ID.test.html"
fi

if [ "$MIN" -eq 1 ]; then
  min_css "$TMP/fw.css" > "$TMP/fw.min.css"
  min_js "$TMP/fw.js" > "$TMP/fw.min.js"
  min_js "$APP/app.js" > "$TMP/app.min.js"
  min_html "$APP/body.html" > "$TMP/body.min.html"
  min_css "$TMP/app.css" > "$TMP/app.min.css"
  FW_CSS=$TMP/fw.min.css; FW_JS=$TMP/fw.min.js; APP_JS=$TMP/app.min.js; BODY=$TMP/body.min.html
  build_page "$OUT/$ID.min.html" false "$TMP/app.min.css" "$TMP/empty"
  echo "build: wrote ${OUT#"$PWD"/}/$ID.min.html ($(wc -c < "$OUT/$ID.min.html" | tr -d ' ') bytes, minified)"
  if [ "$TESTS" -eq 1 ]; then   # the same tests against the minified code: proves minifying changed nothing
    cat "$TMP/app.min.css" > "$TMP/app-test.min.css"; min_css "$SOUR/sour.css" >> "$TMP/app-test.min.css"
    build_page "$OUT/$ID.min.test.html" true "$TMP/app-test.min.css" "$TMP/tests.html"
    echo "build: wrote ${OUT#"$PWD"/}/$ID.min.test.html"
  fi
  FW_CSS=""; FW_JS=""; APP_JS=""; BODY=""
fi

if [ "$ZIP" -eq 1 ]; then
  command -v zip >/dev/null 2>&1 || die "--zip needs the 'zip' command"
  STAGE=$TMP/stage; mkdir -p "$STAGE"
  cp "$OUT/$ID.min.html" "$STAGE/index.html"
  if [ -f "$MANIFEST" ]; then cp "$MANIFEST" "$STAGE/manifest.json"
  else printf '{\n  "name": "%s",\n  "version": "1.0.0",\n  "entry": "index.html"\n}\n' "$(js_escape "$NAME")" > "$STAGE/manifest.json"; fi
  FILES="index.html manifest.json"
  if [ -f "$APP/icon.png" ]; then cp "$APP/icon.png" "$STAGE/icon.png"; FILES="$FILES icon.png"; fi
  for f in $FILES; do touch -t 202001010000 "$STAGE/$f"; done
  rm -f "$OUT/$ID.zip"
  # explicit file order + fixed timestamps keep the zip byte-identical between runs
  ( cd "$STAGE" && zip -q -X "$OUT/$ID.zip" $FILES )
  echo "build: wrote ${OUT#"$PWD"/}/$ID.zip (import into Crate; the app id comes from the file name: $ID)"
fi

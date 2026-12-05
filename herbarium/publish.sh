#!/bin/sh
# publish.sh - build every Clementine Herbarium guide and copy the pages to docs/herbarium/.
#
#   ./herbarium/publish.sh
#
# A guide is a folder herbarium/<n>-<topic>/. Its manifest.json lists the shared files it includes
# (herbarium/shared/), so there is nothing to generate first. The pages are named after the app id
# (herbarium-<n>-<topic>.html); the home page, 0-home, is published as index.html.
# The tests guide has Sour on the page, so it is published as a test build (its own tests run with --grep guide).
# The guides are also packed into ONE app for Crate (herbarium/bundle.json, see bundle.sh):
# docs/herbarium/herbarium-app.html and docs/herbarium/herbarium-app.zip.
set -eu

ROOT=$(cd "$(dirname "$0")/.." && pwd)
mkdir -p "$ROOT/docs/herbarium"
found=0
for d in "$ROOT"/herbarium/[0-9]*; do
  [ -f "$d/manifest.json" ] || continue
  found=1
  name=herbarium-$(basename "$d")
  case "$name" in
    herbarium-4-tests) "$ROOT/build.sh" "$d" --tests >/dev/null; built="$ROOT/out/$name.test.html" ;;
    *)                 "$ROOT/build.sh" "$d" >/dev/null;          built="$ROOT/out/$name.html" ;;
  esac
  case "$name" in
    herbarium-0-home) page=index.html ;;
    *)                page=$name.html ;;
  esac
  cp "$built" "$ROOT/docs/herbarium/$page"
  echo "published: docs/herbarium/$page"
done
if [ "$found" -eq 1 ]; then
  "$ROOT/bundle.sh" "$ROOT/herbarium/bundle.json" --zip >/dev/null
  cp "$ROOT/out/herbarium.html" "$ROOT/docs/herbarium/herbarium-app.html"
  cp "$ROOT/out/herbarium.zip" "$ROOT/docs/herbarium/herbarium-app.zip"
  echo "published: docs/herbarium/herbarium-app.html and herbarium-app.zip"
fi
[ "$found" -eq 1 ] || { echo "herbarium/publish.sh: no guides found in $ROOT/herbarium" >&2; exit 1; }

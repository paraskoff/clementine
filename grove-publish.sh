#!/bin/sh
# grove-publish.sh - build every Clementine Grove guide and copy the pages to docs/grove/.
#
#   ./grove-publish.sh
#
# A guide is a folder examples/grove-<n>-<topic>/. Its manifest.json lists the shared files it includes
# (examples/grove-shared/), so there is nothing to generate first.
# The tests guide has Sour on the page, so it is published as a test build (its own tests run with --grep guide).
set -eu

HERE=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$HERE/docs/grove"
found=0
for d in "$HERE"/examples/grove-[0-9]*; do
  [ -f "$d/manifest.json" ] || continue
  found=1
  name=$(basename "$d")
  case "$name" in
    grove-4-tests) "$HERE/build.sh" "$d" --tests >/dev/null; cp "$HERE/out/$name.test.html" "$HERE/docs/grove/$name.html" ;;
    *)             "$HERE/build.sh" "$d" >/dev/null;          cp "$HERE/out/$name.html" "$HERE/docs/grove/$name.html" ;;
  esac
  echo "published: docs/grove/$name.html"
done
[ "$found" -eq 1 ] || { echo "grove-publish: no guides found in $HERE/examples" >&2; exit 1; }

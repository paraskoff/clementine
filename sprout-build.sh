#!/bin/sh
# sprout-build.sh - assemble a multi-file Sprout into component.js/component.css.
# A thin wrapper: the work is done by sprout-build.py (Python 3, standard library only).
# Run ./sprout-build.sh --help for the options.
set -eu

HERE=$(cd "$(dirname "$0")" && pwd)
if ! command -v python3 >/dev/null 2>&1; then
  echo "sprout-build: python3 is needed (standard library only, no extra packages)" >&2
  exit 69
fi
exec python3 "$HERE/sprout-build.py" "$@"
#!/bin/sh
# lint.sh - check that every JavaScript file of Clementine can be read by the browser.
#
# A thin wrapper: the work is done by lint.py (Python 3, standard library only; it needs Chromium or Chrome,
# like Sour, and no Node). Run  ./lint.sh --help  for the options.
set -eu

HERE=$(cd "$(dirname "$0")" && pwd)
if ! command -v python3 >/dev/null 2>&1; then
  echo "lint: python3 is needed (standard library only, no extra packages)" >&2
  exit 69
fi
exec python3 "$HERE/lint.py" "$@"

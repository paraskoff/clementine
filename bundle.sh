#!/bin/sh
# bundle.sh - pack several Clementine apps into ONE app (one HTML file, or one Crate zip).
#
# A thin wrapper: the work is done by bundle.py (Python 3, standard library only).
# Run  ./bundle.sh --help  for the options.
set -eu

HERE=$(cd "$(dirname "$0")" && pwd)
if ! command -v python3 >/dev/null 2>&1; then
  echo "bundle: python3 is needed (standard library only, no extra packages)" >&2
  exit 69
fi
exec python3 "$HERE/bundle.py" "$@"

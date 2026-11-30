#!/bin/sh
# build.sh - assemble a Clementine app into ONE standalone HTML file.
#
# A thin wrapper: the work is done by build.py (Python 3, standard library only).
# Run  ./build.sh --help  for the options.
set -eu

HERE=$(cd "$(dirname "$0")" && pwd)
if ! command -v python3 >/dev/null 2>&1; then
  echo "build: python3 is needed (standard library only, no extra packages)" >&2
  exit 69
fi
exec python3 "$HERE/build.py" "$@"

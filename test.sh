#!/bin/sh
# test.sh - run every test suite of Clementine, headless.
#
# A thin wrapper: the work is done by test.py (Python 3, standard library only).
# Run  ./test.sh --help  for the options.
set -eu

HERE=$(cd "$(dirname "$0")" && pwd)
if ! command -v python3 >/dev/null 2>&1; then
  echo "test: python3 is needed (standard library only, no extra packages)" >&2
  exit 69
fi
exec python3 "$HERE/test.py" "$@"

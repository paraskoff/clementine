#!/bin/sh
# sour.sh - build a Sour test runner page and (optionally) run it headless.
#
# A thin wrapper: the work is done by sour.py (Python 3, standard library only).
# Run  sour/sour.sh --help  for the options.
set -eu

HERE=$(cd "$(dirname "$0")" && pwd)
if ! command -v python3 >/dev/null 2>&1; then
  echo "sour: python3 is needed (standard library only, no extra packages)" >&2
  exit 69
fi
exec python3 "$HERE/sour.py" "$@"

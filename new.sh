#!/bin/sh
# new.sh - create a new Clementine app from a small working template (a to-do list + a test).
#
# A thin wrapper: the work is done by new.py (Python 3, standard library only).
# Run  ./new.sh --help  for the options.
set -eu

HERE=$(cd "$(dirname "$0")" && pwd)
if ! command -v python3 >/dev/null 2>&1; then
  echo "new: python3 is needed (standard library only, no extra packages)" >&2
  exit 69
fi
exec python3 "$HERE/new.py" "$@"

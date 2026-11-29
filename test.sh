#!/bin/sh
# Run every Sour suite headless:  ./test.sh [--verbose] [--grep TEXT]
# Exit code 0 means everything passed. Needs Chromium or Chrome (see sour/sour.sh).
set -eu
cd "$(dirname "$0")"
sh ./build.sh --lib >/dev/null
fail=0
for suite in sour/test test; do
  echo "== $suite"
  sh ./sour/sour.sh --headless "$@" "$suite" || fail=1
done
if [ -d examples/showcase/tests ]; then
  echo "== examples/showcase"
  sh ./build.sh examples/showcase --tests >/dev/null
  sh ./sour/sour.sh --headless "$@" out/showcase.test.html || fail=1
fi
if [ -d examples/deadlines/tests ]; then
  echo "== examples/deadlines"
  sh build.sh examples/deadlines --tests --min --shake >/dev/null
  sh ./sour/sour.sh --headless "$@" out/deadlines.test.html || fail=1
  echo "== examples/deadlines (minified)"
  sh ./sour/sour.sh --headless "$@" out/deadlines.min.test.html || fail=1
fi
exit "$fail"

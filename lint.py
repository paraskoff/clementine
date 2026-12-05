#!/usr/bin/env python3
"""lint.py - check that every JavaScript file of Clementine parses, and that no test file leaves a .only behind.

  ./lint.sh [path ...]

With no path, every *.js file of the repository is checked (not out/ and not .git/). A path may be a file or a folder.
Each file is only *read* by the browser, never run: it is wrapped in a function that is never called, so a typo
such as an unescaped quote shows up as  file:line:column message  and the file is not silently skipped.
It also reports  it.only / describe.only / test.only  in *.test.js files (they skip every other test). A line that
has  lint-allow-only  in it is left alone (Sour's own tests use .only on purpose).

Exit code 0: clean. 1: problems found. 2: the browser gave no result. 3: no Chromium/Chrome found (set SOUR_BROWSER).
(lint.sh is a thin wrapper around this file. Python 3.7+, standard library only. It uses the browser Sour uses, not Node.)
"""
import sys

if sys.version_info < (3, 7):   # say it plainly instead of failing with a traceback
    sys.exit("lint: Python 3.7 or newer is needed (this is %d.%d)" % sys.version_info[:2])

import html
import json
import os
import re
import tempfile

ROOT = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(ROOT, "sour"))
import sour  # noqa: E402  (its browser helpers: find_browser, run_headless)

SKIP_DIRS = {".git", "out", "node_modules", "__pycache__"}
ONLY = re.compile(r"\b(?:it|describe|test)\.only\s*\(")

PAGE_HEAD = """<!doctype html>
<meta charset="utf-8">
<pre id="lint"></pre>
<script>
var Lint = (function () {
  var found = [], file = "", offset = 0;
  window.addEventListener("error", function (e) {
    var line = (e.lineno || 0) - offset;
    found.push(file + ":" + (line > 0 ? line : e.lineno) + ":" + (e.colno || 0) + " " + String(e.message).replace(/^Uncaught /, ""));
  });
  window.addEventListener("load", function () {
    document.getElementById("lint").textContent = found.map(function (l) { return "LINT|" + l; }).concat(["LINT|DONE %(count)d"]).join("\\n");
  });
  return { f: function (name, off) { file = name; offset = off; } };
})();
</script>
"""


def read_text(path):
    with open(path, "rb") as f:
        return f.read().decode("utf-8", "surrogateescape")


def js_files(paths):
    """The *.js files below the given files and folders (default: the whole repository), sorted."""
    found = []
    for path in paths or [ROOT]:
        path = os.path.abspath(path)
        if os.path.isfile(path):
            found.append(path)
            continue
        if not os.path.isdir(path):
            raise sour.Exit(66, "lint: no such file or folder: %s" % path)
        for root, dirs, files in os.walk(path):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            found += [os.path.join(root, f) for f in files if f.endswith(".js")]
    return sorted(set(found), key=lambda p: p.encode("utf-8", "surrogateescape"))


def shown(path):
    prefix = ROOT + os.sep
    return (path[len(prefix):] if path.startswith(prefix) else path).replace(os.sep, "/")


def lint_page(files):
    """A page that holds every file inside a function that is never called, each after a script that tells
    the page the file's name and how many page lines lie above its first line."""
    text = PAGE_HEAD % {"count": len(files)}
    for path in files:
        source = read_text(path).replace("</script", "<\\/script")   # the same text to a JavaScript parser
        name = json.dumps(shown(path)).replace("</", "<\\/")
        offset = text.count("\n") + 2          # the marker line and the <script>function line come first
        text += "<script>Lint.f(%s, %d)</script>\n<script>function lintFile() {\n%s\n}\n</script>\n" % (name, offset, source)
    return text


def only_problems(files):
    problems = []
    for path in files:
        if not path.endswith(".test.js"):
            continue
        for number, line in enumerate(read_text(path).split("\n"), 1):
            if ONLY.search(line) and not line.lstrip().startswith("//") and "lint-allow-only" not in line:
                problems.append("%s:%d: .only skips every other test; remove it" % (shown(path), number))
    return problems


def main(argv):
    if any(a in ("-h", "--help") for a in argv):
        print(__doc__.split("\n", 1)[1].strip("\n"))
        return 0
    paths = [a for a in argv if not a.startswith("-")]
    unknown = [a for a in argv if a.startswith("-")]
    if unknown:
        raise sour.Exit(64, "lint: unknown option %s\n%s" % (unknown[0], __doc__.split("\n", 1)[1].strip("\n")))
    files = js_files(paths)
    if not files:
        raise sour.Exit(66, "lint: no .js files found")

    browser = sour.find_browser()
    if not browser:
        raise sour.Exit(3, "lint: no Chromium/Chrome found (set SOUR_BROWSER)")
    with tempfile.TemporaryDirectory(prefix="lint.") as tmp:
        page = os.path.join(tmp, "lint.html")
        with open(page, "wb") as f:
            f.write(lint_page(files).encode("utf-8", "surrogateescape"))
        dom, err = sour.run_headless(browser, page, "")
    lines = []
    for m in re.finditer(r'<pre id="lint">(.*?)</pre>', dom, re.S):
        lines = [html.unescape(l[5:]) for l in m.group(1).split("\n") if l.startswith("LINT|")]
    done = [l for l in lines if l.startswith("DONE ")]
    if not done or done[0] != "DONE %d" % len(files):
        raise sour.Exit(2, "lint: no result from the page (the browser crashed or timed out)\n" + "\n".join(sour.records(err)[-10:]))
    problems = [l for l in lines if not l.startswith("DONE ")] + only_problems(files)
    for p in problems:
        print(p)
    print("lint: %d file(s) checked, %d problem(s)" % (len(files), len(problems)))
    return 1 if problems else 0


if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv[1:]))
    except sour.Exit as e:
        if e.message:
            print(e.message, file=sys.stderr)
        sys.exit(e.code)

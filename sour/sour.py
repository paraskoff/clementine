#!/usr/bin/env python3
"""sour.py - build a Sour test runner page and (optionally) run it headless.

  sour/sour.sh [--headless] [--verbose] [--grep TEXT] [--allow-empty] [--no-open] [--out DIR] <test-dir | page.html>

<test-dir>   every *.test.js below it is bundled into out/sour-<name>.html. An optional
             <test-dir>/sour.include lists extra files (paths relative to the repo root,
             one per line, '#' comments allowed): *.css and *.js are inlined before the tests.
<page.html>  a ready-made page that already loads sour.js (e.g. out/<app>.test.html).
--headless   run the page in Chromium/Chrome, print the report, exit 0 (all green),
             1 (failures) or 2 (no trustworthy result: crash/timeout, a test file that did not load,
             or no tests at all) or 3 (no browser found).
--allow-empty  with --headless: a run of 0 tests is fine (exit 0) instead of exit 2.
--out DIR    where the bundled runner page is written (default: out/ in the repo root).

(sour.sh is a thin wrapper around this file. Python 3, standard library only.)
Environment: SOUR_BROWSER (path of Chromium/Chrome), SOUR_BROWSER_ARGS (extra browser flags, for example --no-sandbox
when running as root or in a container), SOUR_BUDGET (virtual time budget in ms, default 30000).
"""
import sys

if sys.version_info < (3, 7):   # say it plainly instead of failing with a traceback
    sys.exit("sour: Python 3.7 or newer is needed (this is %d.%d)" % sys.version_info[:2])

import json
import os
import re
import shlex
import shutil
import subprocess
import tempfile

SOUR_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(SOUR_DIR)
BROWSERS = ("chromium", "chromium-browser", "google-chrome", "google-chrome-stable", "chrome")
RUN_TIMEOUT = 180   # seconds: the browser gets killed after this long


class Exit(Exception):
    """Stop with an exit code and (optionally) a message on stderr."""

    def __init__(self, code, message=""):
        super().__init__(message)
        self.code = code
        self.message = message


def usage():
    return __doc__.split("\n", 1)[1].strip("\n")


# ------------------------------------------------------------------ helpers
def read_text(path):
    with open(path, "rb") as f:
        return f.read().decode("utf-8", "surrogateescape")


def write_text(path, text):
    with open(path, "wb") as f:
        f.write(text.encode("utf-8", "surrogateescape"))


def cat_files(paths):
    """Each file followed by one newline."""
    return "".join(read_text(p) + "\n" for p in paths)


def records(text):
    lines = text.split("\n")
    if lines and lines[-1] == "":
        lines.pop()
    return lines


def splice(template_path, replacements):
    """Replace each template line that is exactly a marker by the text it maps to."""
    out = []
    for line in records(read_text(template_path)):
        if line in replacements:
            out.append("".join(l + "\n" for l in records(replacements[line])))
        else:
            out.append(line + "\n")
    return "".join(out)


def grep_query(text):
    """The ?grep=... part of the page address (only the characters that would break the address are escaped)."""
    if not text:
        return ""
    for char, code in (("%", "%25"), (" ", "%20"), ("&", "%26"), ("#", "%23")):
        text = text.replace(char, code)
    return "?grep=" + text


def report_lines(dom):
    """The test report: every line of the page that starts with 'SOUR|', without that marker."""
    out = []
    for line in dom.split("\n"):
        if line.startswith("SOUR|"):
            line = line[len("SOUR|"):]
            if line.startswith(" "):
                line = line[1:]
            out.append(line)
    return out


def shown_report(lines, verbose):
    """The quiet report hides passing and skipped tests."""
    return lines if verbose else [l for l in lines if not (l.startswith("ok   ") or l.startswith("skip "))]


def result_fields(lines):
    """The numbers of the RESULT line as a dict, e.g. {"passed": 3, "failed": 0, "total": 3, "loaderrors": 0, ...}."""
    fields = {}
    for l in lines:
        if l.startswith("RESULT "):
            for key, value in re.findall(r"(\w+)=(\d+)", l):
                fields[key] = int(value)
    return fields


def all_green(lines):
    result = "\n".join(l for l in lines if l.startswith("RESULT "))
    return " failed=0 " in result and result_fields(lines).get("loaderrors", 0) == 0


def number_test_markers(page_text):
    """Fill in the second argument of each Sour.file(name, 0): the number of page lines above the file's first line,
    so Sour can turn a page line into a line of the file (the same helper is in build.py)."""
    lines = page_text.split("\n")
    for i, line in enumerate(lines):
        if line.startswith("<script>Sour.file(") and line.endswith(", 0)</script>"):
            lines[i] = line[:-len(", 0)</script>")] + ", %d)</script>" % (i + 2)
    return "\n".join(lines)


def find_browser():
    explicit = os.environ.get("SOUR_BROWSER", "")
    if explicit:
        return explicit
    for name in BROWSERS:
        found = shutil.which(name)
        if found:
            return name
    return ""


# ------------------------------------------------------------------ the runner page
def bundle(test_dir, out_dir):
    """Bundle every *.test.js under test_dir (plus its sour.include files) into a runner page; return the page path."""
    if not os.path.isdir(test_dir):
        raise Exit(66, "sour: no such directory: %s" % test_dir)
    d = os.path.abspath(test_dir)
    inc_css, inc_js = [], []
    include = os.path.join(d, "sour.include")
    if os.path.isfile(include):
        for line in read_text(include).split("\n"):
            if line == "" or line.startswith("#"):
                continue
            path = os.path.join(ROOT, line)
            if not os.path.isfile(path):
                raise Exit(66, "sour: sour.include: missing %s (did you run ./build.sh --lib?)" % path)
            if line.endswith(".css"):
                inc_css.append(path)
            elif line.endswith(".js"):
                inc_js.append(path)
            else:
                raise Exit(64, "sour: sour.include: only .css/.js allowed: %s" % line)
    tests = []
    for root, _dirs, files in os.walk(d):
        tests += [os.path.join(root, f) for f in files if f.endswith(".test.js")]
    tests.sort(key=lambda p: p.encode("utf-8", "surrogateescape"))
    if not tests:
        raise Exit(66, "sour: no *.test.js files under %s" % d)
    parts = {
        "css": read_text(os.path.join(SOUR_DIR, "sour.css")) + cat_files(inc_css),
        "sour": cat_files([os.path.join(SOUR_DIR, "sour.js")]),
        "libs": cat_files(inc_js),
        "tests": "",
    }
    for text in list(parts.values()) + [read_text(t) for t in tests]:
        if "</script" in text:
            raise Exit(65, "sour: a bundled file contains a literal </script> sequence")
    # One <script> per test file, each after a tiny script that tells Sour the file's name, so a file that does not
    # load is reported by name and line instead of silently registering no tests.
    for t in tests:
        rel = os.path.relpath(t, ROOT if d.startswith(ROOT + os.sep) else os.path.dirname(d)).replace(os.sep, "/")
        name = json.dumps(rel)
        parts["tests"] += "<script>Sour.file(%s, 0)</script>\n<script data-test-file=%s>\n%s\n</script>\n" % (name, name, read_text(t))
    os.makedirs(out_dir, exist_ok=True)
    prefix = ROOT + os.sep
    name = (d[len(prefix):] if d.startswith(prefix) else d).replace("/", "-").replace(" ", "-")
    page = os.path.join(out_dir, "sour-%s.html" % name)
    write_text(page, number_test_markers(splice(os.path.join(SOUR_DIR, "runner.template.html"), {
        "<!--SOUR:CSS-->": parts["css"],
        "<!--SOUR:SOUR-->": parts["sour"],
        "<!--SOUR:LIBS-->": parts["libs"],
        "<!--SOUR:TESTS-->": parts["tests"],
    })))
    return page


# ------------------------------------------------------------------ running it
def run_headless(browser, page, query):
    """Open the page in a headless browser and return (its final DOM as text, its stderr as text)."""
    budget = os.environ.get("SOUR_BUDGET", "30000")
    with tempfile.TemporaryDirectory(prefix="sour.") as tmp:
        cmd = [browser, "--headless=new", "--disable-gpu", "--no-first-run", "--disable-extensions",
               "--disable-background-networking", "--user-data-dir=" + os.path.join(tmp, "profile"),
               "--virtual-time-budget=" + budget] + shlex.split(os.environ.get("SOUR_BROWSER_ARGS", "")) + [
               "--dump-dom", "file://" + page + query]
        try:
            r = subprocess.run(cmd, capture_output=True, timeout=RUN_TIMEOUT)
            out, err = r.stdout, r.stderr
        except subprocess.TimeoutExpired as e:
            out, err = e.stdout or b"", e.stderr or b""
        except OSError as e:
            out, err = b"", ("cannot start %s: %s\n" % (browser, e)).encode()
    return out.decode("utf-8", "surrogateescape"), err.decode("utf-8", "surrogateescape")


def main(argv):
    headless, verbose, opener, grep, target, allow_empty = False, False, True, "", "", False
    out_dir = os.path.join(ROOT, "out")
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == "--headless":
            headless = True
        elif a in ("--verbose", "-v"):
            verbose = True
        elif a == "--no-open":
            opener = False
        elif a == "--allow-empty":
            allow_empty = True
        elif a == "--grep":
            i += 1
            if i >= len(argv):
                raise Exit(64, "sour: --grep needs a value")
            grep = argv[i]
        elif a == "--out":
            i += 1
            if i >= len(argv):
                raise Exit(64, "sour: --out needs a value")
            out_dir = os.path.abspath(argv[i])
        elif a in ("-h", "--help"):
            print(usage())
            return 0
        elif a.startswith("-"):
            raise Exit(64, "sour: unknown option %s\n%s" % (a, usage()))
        else:
            target = a
        i += 1
    if not target:
        raise Exit(64, usage())

    if target.endswith(".html"):
        if not os.path.isfile(target):
            raise Exit(66, "sour: no such page: %s" % target)
        page = os.path.abspath(target)
    else:
        page = bundle(target, out_dir)
    query = grep_query(grep)

    if not headless:
        print("sour: runner page: %s" % page)
        if opener and sys.stdout.isatty() and shutil.which("xdg-open"):
            try:
                subprocess.Popen(["xdg-open", "file://" + page + query], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            except OSError:
                pass
        return 0

    browser = find_browser()
    if not browser:
        raise Exit(3, "sour: no Chromium/Chrome found (set SOUR_BROWSER). Open this page manually: %s" % page)
    dom, err = run_headless(browser, page, query)
    lines = report_lines(dom)
    if not any(l.startswith("RESULT ") for l in lines):
        tail = "\n".join(records(err)[-15:])
        raise Exit(2, "sour: no result from the page (crash, timeout or a script error before tests ran)\n"
                      "--- browser stderr (tail) ---" + ("\n" + tail if tail else ""))
    for line in shown_report(lines, verbose):
        print(line)
    fields = result_fields(lines)
    if fields.get("loaderrors", 0):
        raise Exit(2, "sour: %d test file(s) did not load (see LOAD ERROR above), so tests are missing from this run"
                   % fields["loaderrors"])
    if fields.get("passed", 0) + fields.get("failed", 0) == 0 and not allow_empty:
        raise Exit(2, "sour: the page ran 0 tests (a test file did not load, --grep matched nothing, or every test is skipped). "
                      "Use --allow-empty if that is expected.")
    return 0 if all_green(lines) else 1


if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv[1:]))
    except Exit as e:
        if e.message:
            print(e.message, file=sys.stderr)
        sys.exit(e.code)

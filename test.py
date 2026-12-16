#!/usr/bin/env python3
"""test.py - run every test suite of Clementine, headless.

  ./test.sh [--verbose] [--grep TEXT]

Exit code 0 means everything passed. Needs Python 3.7+ and Chromium or Chrome (see sour/sour.py).
(test.sh is a thin wrapper around this file. Python 3, standard library only.)

What runs, in this order:
  1. the framework is rebuilt (dist/), then lint.py checks that every .js file parses (and that no test file leaves a .only)
  2. the Python tests in test/*_test.py (build, test runner, scaffolding, guide code samples)
  3. Sour's own tests (sour/test) and Clementine's own tests (test)
  4. every app that has a tests/ folder: grove/<name>, docs/examples/<name>, herbarium/<n>-<topic> (the guides) and
     herbarium/samples/<name>. Deadlines, Chores and Sell Orders are
     also built shaken and minified, and the tests run against both builds.
     The scaffolds of ./new.sh (plain and --i18n) are built and tested too.
--verbose and --grep are passed on to Sour.
"""
import sys

if sys.version_info < (3, 7):   # say it plainly instead of failing with a traceback
    sys.exit("test: Python 3.7 or newer is needed (this is %d.%d)" % sys.version_info[:2])

import json
import os
import subprocess
import tempfile

ROOT = os.path.dirname(os.path.abspath(__file__))
PY = sys.executable

# Apps that are also built with --shake and --min, and tested in both builds.
SHAKEN_AND_MINIFIED = ("deadlines", "chores", "sell-orders", "signals")
# Apps whose tests run beside the page's own content, so only the tests named like this are selected.
GREP_FOR = {"herbarium-4-tests": "guide"}


class Usage(Exception):
    pass


def usage():
    return __doc__.strip()


def parse_args(argv):
    verbose, grep = False, ""
    i = 0
    while i < len(argv):
        a = argv[i]
        if a in ("--verbose", "-v"):
            verbose = True
        elif a == "--grep":
            i += 1
            if i >= len(argv):
                raise Usage("--grep needs a value")
            grep = argv[i]
        elif a in ("-h", "--help"):
            print(usage())
            sys.exit(0)
        else:
            raise Usage("unknown option: %s" % a)
        i += 1
    return verbose, grep


def sour_flags(verbose, grep):
    return (["--verbose"] if verbose else []) + (["--grep", grep] if grep else [])


def build_cmd(*args):
    return [PY, os.path.join(ROOT, "build.py")] + list(args)


def sour_cmd(target, verbose, grep, default_grep=""):
    return [PY, os.path.join(ROOT, "sour", "sour.py"), "--headless"] + sour_flags(verbose, grep or default_grep) + [target]


class Step:
    """A heading and the commands that make it pass. A command is an argv list, or ('quiet', argv) to hide its stdout."""

    def __init__(self, name, commands):
        self.name = name
        self.commands = commands


def plan(root, verbose=False, grep=""):
    """The list of steps to run for the repository at `root`."""
    steps = [
        Step("framework (dist/)", [("quiet", build_cmd("--lib"))]),
        Step("lint (every .js file parses)", [[PY, os.path.join(root, "lint.py")]]),
        Step("python (build, test runner, scaffolding, guide code samples)",
             [[PY, "-m", "unittest", "discover", "-s", "test", "-p", "*_test.py"]]),
        Step("sour/test", [sour_cmd("sour/test", verbose, grep)]),
        Step("test", [sour_cmd("test", verbose, grep)]),
    ]
    for app in app_dirs_with_tests(root):
        name = app_id(root, app)
        if name in SHAKEN_AND_MINIFIED:
            steps.append(Step(app, [("quiet", build_cmd(app, "--tests", "--min", "--shake")),
                                    sour_cmd("out/%s.test.html" % name, verbose, grep)]))
            steps.append(Step(app + " (minified)", [sour_cmd("out/%s.min.test.html" % name, verbose, grep)]))
        else:
            steps.append(Step(app, [("quiet", build_cmd(app, "--tests")),
                                    sour_cmd("out/%s.test.html" % name, verbose, grep, GREP_FOR.get(name, ""))]))
    # The Nursery is an app too, but it lives beside grove/ and its id (sprouts-nursery) is not its folder name.
    # Its Tests editor runs Sour in a sandboxed (opaque-origin) frame. Headless Chrome's virtual time never lets such a frame
    # load unless sandboxed frames share the page's process, hence the extra browser flag for this one run.
    nursery_args = (os.environ.get("SOUR_BROWSER_ARGS", "") + " --disable-features=IsolateSandboxedIframes").strip()
    steps.append(Step("nursery", [("quiet", build_cmd("nursery", "--tests")),
                                  ["env", "SOUR_BROWSER_ARGS=" + nursery_args] + sour_cmd("out/sprouts-nursery.test.html", verbose, grep)]))
    steps.append(Step("new.sh (a new app builds and passes its own tests)", [("scaffold", verbose, grep)]))
    return steps


def app_dirs_with_tests(root):
    """Relative paths of every app that has a tests/ folder: grove/*, docs/examples/*, herbarium/* (the guides) and herbarium/samples/*."""
    found = []
    for parent in ("grove", os.path.join("docs", "examples"), "herbarium", os.path.join("herbarium", "samples")):
        base = os.path.join(root, parent)
        for name in sorted(os.listdir(base)):
            if os.path.isdir(os.path.join(base, name, "tests")):
                found.append("%s/%s" % (parent.replace(os.sep, "/"), name))
    return found


def app_id(root, app):
    """The id build.py names the output after: the manifest's "id", else the folder name."""
    try:
        with open(os.path.join(root, app, "manifest.json"), encoding="utf-8") as f:
            return json.load(f).get("id") or os.path.basename(app)
    except (OSError, ValueError):
        return os.path.basename(app)


def run_command(cmd):
    """Run one command of a step and return its exit code."""
    sys.stdout.flush()
    if cmd[0] == "scaffold":
        return scaffold(verbose=cmd[1], grep=cmd[2])
    if cmd[0] == "quiet":
        return subprocess.call(cmd[1], cwd=ROOT, stdout=subprocess.DEVNULL)
    return subprocess.call(cmd, cwd=ROOT)


def scaffold(verbose=False, grep=""):
    """Create an app with new.py (plain, then with --i18n) in a temporary folder, build each with its tests and run them."""
    with tempfile.TemporaryDirectory(prefix="clementine-new.") as tmp:
        for name, flags in (("scaffold-check", []), ("scaffold-check-i18n", ["--i18n"])):
            for cmd in ([PY, os.path.join(ROOT, "new.py"), name, "--dir", tmp] + flags,
                        build_cmd(os.path.join(tmp, name), "--tests", "--out", os.path.join(tmp, "out"))):
                code = subprocess.call(cmd, cwd=ROOT, stdout=subprocess.DEVNULL)
                if code:
                    return code
            code = subprocess.call(sour_cmd(os.path.join(tmp, "out", name + ".test.html"), verbose, grep), cwd=ROOT)
            if code:
                return code
        return 0


def main(argv):
    try:
        verbose, grep = parse_args(argv)
    except Usage as e:
        print("test: %s\n%s" % (e, usage()), file=sys.stderr)
        return 64
    os.chdir(ROOT)
    failed = []
    steps = plan(ROOT, verbose, grep)
    for step in steps:
        print("== %s" % step.name)
        for cmd in step.commands:
            if run_command(cmd):
                failed.append(step.name)
                break
    sys.stdout.flush()
    if failed:
        print("\ntest: %d of %d steps FAILED:\n  %s" % (len(failed), len(steps), "\n  ".join(failed)))
        return 1
    print("\ntest: all %d steps passed" % len(steps))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv[1:]))
    except KeyboardInterrupt:
        sys.exit(130)

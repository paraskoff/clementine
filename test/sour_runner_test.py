"""Tests for sour/sour.py (the engine behind sour.sh). Standard library only, and no real browser needed:
a small fake browser prints a ready-made page instead.

    python3 -m unittest discover -s test -p '*_test.py'     (./test.sh runs this too)
"""
import os
import stat
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOUR_PY = os.path.join(ROOT, "sour", "sour.py")
sys.path.insert(0, os.path.join(ROOT, "sour"))
import sour  # noqa: E402

FAKE_BROWSER = """#!/bin/sh
# a fake Chromium: remember how it was called, print the DOM and the stderr it was told to
printf '%s\\n' "$@" > "$FAKE_ARGS"
[ -n "${FAKE_ERR:-}" ] && cat "$FAKE_ERR" >&2
[ -n "${FAKE_DOM:-}" ] && cat "$FAKE_DOM"
exit 0
"""


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write(text)


def read(path):
    with open(path, "r", encoding="utf-8", newline="") as f:
        return f.read()


class PureFunctionTests(unittest.TestCase):
    def test_grep_query_escapes_only_what_breaks_the_address(self):
        self.assertEqual(sour.grep_query(""), "")
        self.assertEqual(sour.grep_query("vote"), "?grep=vote")
        self.assertEqual(sour.grep_query("a b&c#d%e"), "?grep=a%20b%26c%23d%25e")

    def test_report_lines_keeps_only_marked_lines_without_the_marker(self):
        dom = "<html>\nSOUR| ok   one\nnoise\nSOUR|   indented\nSOUR|RESULT passed=1 failed=0 skipped=0 total=1 ms=1\n"
        self.assertEqual(sour.report_lines(dom), ["ok   one", "  indented", "RESULT passed=1 failed=0 skipped=0 total=1 ms=1"])

    def test_quiet_report_hides_passes_and_skips(self):
        lines = ["ok   a", "skip b", "FAIL c", "RESULT passed=1 failed=1 skipped=1 total=3 ms=1"]
        self.assertEqual(sour.shown_report(lines, False), ["FAIL c", "RESULT passed=1 failed=1 skipped=1 total=3 ms=1"])
        self.assertEqual(sour.shown_report(lines, True), lines)

    def test_all_green_needs_failed_zero(self):
        self.assertTrue(sour.all_green(["RESULT passed=3 failed=0 skipped=0 total=3 ms=4"]))
        self.assertFalse(sour.all_green(["RESULT passed=2 failed=1 skipped=0 total=3 ms=4"]))
        self.assertFalse(sour.all_green(["ok   a"]))


class RunnerTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.dir = self.tmp.name
        self.out = os.path.join(self.dir, "out")
        self.fake = os.path.join(self.dir, "fake-browser")
        write(self.fake, FAKE_BROWSER)
        os.chmod(self.fake, os.stat(self.fake).st_mode | stat.S_IXUSR)
        self.args = os.path.join(self.dir, "args.txt")
        self.page = os.path.join(self.dir, "page.html")
        write(self.page, "<html></html>\n")

    def run_sour(self, *args, dom=None, err=None, env=None, browser=True):
        e = dict(os.environ)
        e.pop("SOUR_BUDGET", None)
        e["FAKE_ARGS"] = self.args
        if browser:
            e["SOUR_BROWSER"] = self.fake
        else:
            e.pop("SOUR_BROWSER", None)
        if dom is not None:
            write(os.path.join(self.dir, "dom.txt"), dom)
            e["FAKE_DOM"] = os.path.join(self.dir, "dom.txt")
        if err is not None:
            write(os.path.join(self.dir, "err.txt"), err)
            e["FAKE_ERR"] = os.path.join(self.dir, "err.txt")
        e.update(env or {})
        r = subprocess.run([sys.executable, SOUR_PY, "--out", self.out] + list(args), capture_output=True, text=True, env=e)
        return r.returncode, r.stdout, r.stderr

    GREEN = "SOUR| ok   one\nSOUR| skip two\nSOUR| RESULT passed=1 failed=0 skipped=1 total=2 ms=3\n"
    RED = "SOUR| FAIL three\nSOUR|   expected 1\nSOUR| RESULT passed=0 failed=1 skipped=0 total=1 ms=3\n"

    # ---- running a page
    def test_green_run_exits_0_and_prints_only_the_result(self):
        code, out, _err = self.run_sour("--headless", self.page, dom=self.GREEN)
        self.assertEqual(code, 0)
        self.assertEqual(out, "RESULT passed=1 failed=0 skipped=1 total=2 ms=3\n")

    def test_verbose_prints_every_test(self):
        code, out, _err = self.run_sour("--headless", "--verbose", self.page, dom=self.GREEN)
        self.assertEqual(code, 0)
        self.assertIn("ok   one", out)
        self.assertIn("skip two", out)

    def test_failures_exit_1_and_are_shown(self):
        code, out, _err = self.run_sour("--headless", self.page, dom=self.RED)
        self.assertEqual(code, 1)
        self.assertIn("FAIL three", out)
        self.assertIn("  expected 1", out)

    def test_no_result_exits_2_with_the_end_of_the_browser_stderr(self):
        stderr = "".join("line %d\n" % n for n in range(1, 21))
        code, _out, err = self.run_sour("--headless", self.page, dom="<html>no report</html>\n", err=stderr)
        self.assertEqual(code, 2)
        self.assertIn("no result from the page", err)
        self.assertIn("line 20", err)
        self.assertIn("line 6", err)
        self.assertNotIn("line 5\n", err)   # only the last 15 lines

    def test_no_browser_exits_3(self):
        empty = os.path.join(self.dir, "empty-path")
        os.makedirs(empty)
        code, _out, err = self.run_sour("--headless", self.page, browser=False, env={"PATH": empty})
        self.assertEqual(code, 3)
        self.assertIn("no Chromium/Chrome found", err)
        self.assertIn(self.page, err)

    def test_the_browser_gets_the_expected_flags_and_address(self):
        self.run_sour("--headless", "--grep", "a b&c", self.page, dom=self.GREEN)
        args = read(self.args).split("\n")
        self.assertIn("--headless=new", args)
        self.assertIn("--dump-dom", args)
        self.assertIn("--virtual-time-budget=30000", args)
        self.assertIn("file://" + self.page + "?grep=a%20b%26c", args)

    def test_extra_browser_flags_come_from_the_environment(self):
        self.run_sour("--headless", self.page, dom=self.GREEN, env={"SOUR_BROWSER_ARGS": "--no-sandbox --user-agent='a b'"})
        args = read(self.args).split("\n")
        self.assertIn("--no-sandbox", args)
        self.assertIn("--user-agent=a b", args)        # quoting works like in a shell
        self.assertLess(args.index("--no-sandbox"), args.index("--dump-dom"))

    def test_the_time_budget_can_be_changed(self):
        self.run_sour("--headless", self.page, dom=self.GREEN, env={"SOUR_BUDGET": "5000"})
        self.assertIn("--virtual-time-budget=5000", read(self.args).split("\n"))

    def test_without_headless_it_only_prints_the_page_and_runs_no_browser(self):
        code, out, _err = self.run_sour(self.page, "--no-open")
        self.assertEqual(code, 0)
        self.assertEqual(out, "sour: runner page: %s\n" % self.page)
        self.assertFalse(os.path.exists(self.args))

    # ---- bundling a test folder
    def make_tests(self, files, include=None):
        d = os.path.join(self.dir, "tests")
        for name, text in files.items():
            write(os.path.join(d, name), text)
        if include is not None:
            write(os.path.join(d, "sour.include"), include)
        return d

    def bundled(self, d):
        code, out, err = self.run_sour(d, "--no-open")
        self.assertEqual(code, 0, err)
        page = out.split("sour: runner page: ")[1].strip()
        return page, read(page)

    def test_a_test_folder_is_bundled_in_name_order(self):
        d = self.make_tests({"b.test.js": "// B-TEST\n", "sub/a.test.js": "// A-TEST\n", "ignored.js": "// NOT-A-TEST\n"})
        page, html = self.bundled(d)
        self.assertTrue(os.path.basename(page).startswith("sour-"))
        self.assertEqual(os.path.dirname(page), self.out)
        self.assertTrue(html.index("// B-TEST") < html.index("// A-TEST"))   # b.test.js sorts before sub/a.test.js
        self.assertNotIn("NOT-A-TEST", html)
        self.assertIn("Sour", html)                                          # sour.js itself is inlined

    def test_includes_come_before_the_tests(self):
        d = self.make_tests({"a.test.js": "// THE-TESTS\n"}, include="# a comment\n\ntest/helpers.js\nsour/sour.css\n")
        _page, html = self.bundled(d)
        helpers = read(os.path.join(ROOT, "test", "helpers.js")).strip().split("\n")[0]
        self.assertTrue(html.index(helpers) < html.index("// THE-TESTS"))

    def test_include_errors(self):
        d = self.make_tests({"a.test.js": "x\n"}, include="no/such/file.js\n")
        code, _out, err = self.run_sour(d)
        self.assertEqual(code, 66)
        self.assertIn("missing", err)
        write(os.path.join(d, "sour.include"), "README.md\n")
        code, _out, err = self.run_sour(d)
        self.assertEqual(code, 64)
        self.assertIn("only .css/.js", err)

    def test_a_folder_without_tests_is_an_error(self):
        os.makedirs(os.path.join(self.dir, "empty"))
        code, _out, err = self.run_sour(os.path.join(self.dir, "empty"))
        self.assertEqual(code, 66)
        self.assertIn("no *.test.js", err)

    def test_a_script_end_tag_is_refused(self):
        d = self.make_tests({"a.test.js": "var s = '</script>';\n"})
        code, _out, err = self.run_sour(d)
        self.assertEqual(code, 65)
        self.assertIn("</script>", err)

    # ---- the command line
    def test_missing_page_missing_dir_and_bad_options(self):
        self.assertEqual(self.run_sour(os.path.join(self.dir, "nope.html"))[0], 66)
        self.assertEqual(self.run_sour(os.path.join(self.dir, "nope"))[0], 66)
        code, _out, err = self.run_sour("--bogus")
        self.assertEqual((code, "unknown option" in err), (64, True))
        self.assertEqual(self.run_sour("--grep")[0], 64)
        code, _out, err = self.run_sour()
        self.assertEqual(code, 64)
        self.assertIn("--headless", err)

    def test_help_exits_0(self):
        code, out, _err = self.run_sour("--help")
        self.assertEqual(code, 0)
        self.assertIn("--headless", out)

    def test_the_wrapper_runs_the_python_runner(self):
        r = subprocess.run(["sh", os.path.join(ROOT, "sour", "sour.sh"), "--help"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0)
        self.assertIn("--headless", r.stdout)


if __name__ == "__main__":
    unittest.main()

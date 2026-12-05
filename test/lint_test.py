"""Tests for lint.py (the check that every JavaScript file parses). Standard library only. The questions that need a browser
are skipped when there is none; the rest use a small fake browser.

    python3 -m unittest discover -s test -p '*_test.py'     (./test.sh runs this too)
"""
import os
import stat
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LINT_PY = os.path.join(ROOT, "lint.py")
sys.path.insert(0, ROOT)
import lint  # noqa: E402
import sour  # noqa: E402 (lint puts sour/ on the path)


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write(text)


class PureFunctionTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.dir = self.tmp.name

    def test_js_files_finds_js_below_a_folder_and_skips_out_git_and_node_modules(self):
        for name in ("a.js", "sub/b.js", "out/c.js", ".git/d.js", "node_modules/e.js", "notes.txt"):
            write(os.path.join(self.dir, name), "// x\n")
        found = [os.path.relpath(p, self.dir) for p in lint.js_files([self.dir])]
        self.assertEqual(found, ["a.js", os.path.join("sub", "b.js")])

    def test_a_missing_path_is_an_error(self):
        with self.assertRaises(sour.Exit) as cm:
            lint.js_files([os.path.join(self.dir, "nope")])
        self.assertEqual(cm.exception.code, 66)

    def test_each_file_is_wrapped_in_a_function_and_the_offset_points_at_its_first_line(self):
        a, b = os.path.join(self.dir, "a.js"), os.path.join(self.dir, "b.js")
        write(a, "// A1\n// A2\n")
        write(b, "// B1\n")
        lines = lint.lint_page([a, b]).split("\n")
        for path, first in ((a, "// A1"), (b, "// B1")):
            marker = [n for n, l in enumerate(lines) if l.startswith("<script>Lint.f(") and os.path.basename(path) in l][0]
            offset = int(lines[marker].rsplit(", ", 1)[1].split(")")[0])
            self.assertTrue(lines[marker + 1].startswith("<script>function lintFile() {"))
            self.assertEqual(lines[marker + 2], first)
            self.assertEqual(marker + 3 - offset, 1)            # the file's first line is page line marker + 3

    def test_a_script_end_tag_in_a_file_does_not_break_the_page(self):
        f = os.path.join(self.dir, "s.js")
        write(f, 'var s = "</script>";\n')
        self.assertNotIn("</script>\";", lint.lint_page([f]))

    def test_only_problems(self):
        t = os.path.join(self.dir, "x.test.js")
        write(t, "it('a', () => {});\n  it.only('b', () => {});\n// it.only('c')\ndescribe.only('d', f); // lint-allow-only\nit('e'); test.only('f')\n")
        other = os.path.join(self.dir, "helpers.js")
        write(other, "it.only('not a test file', f)\n")
        problems = lint.only_problems([t, other])
        self.assertEqual(len(problems), 2)
        self.assertIn("x.test.js:2:", problems[0])
        self.assertIn("x.test.js:5:", problems[1])


FAKE_BROWSER = """#!/bin/sh
[ -n "${FAKE_DOM:-}" ] && cat "$FAKE_DOM"
exit 0
"""


class CommandLineTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.dir = self.tmp.name
        self.fake = os.path.join(self.dir, "fake-browser")
        write(self.fake, FAKE_BROWSER)
        os.chmod(self.fake, os.stat(self.fake).st_mode | stat.S_IXUSR)
        self.src = os.path.join(self.dir, "src")
        write(os.path.join(self.src, "a.js"), "var a = 1;\n")

    def run_lint(self, *args, dom=None, browser=True, env=None):
        e = dict(os.environ)
        if browser:
            e["SOUR_BROWSER"] = self.fake
        else:
            e.pop("SOUR_BROWSER", None)
        if dom is not None:
            write(os.path.join(self.dir, "dom.txt"), dom)
            e["FAKE_DOM"] = os.path.join(self.dir, "dom.txt")
        e.update(env or {})
        r = subprocess.run([sys.executable, LINT_PY] + list(args), capture_output=True, text=True, env=e)
        return r.returncode, r.stdout, r.stderr

    def test_clean_run_exits_0(self):
        code, out, _err = self.run_lint(self.src, dom='<pre id="lint">LINT|DONE 1</pre>')
        self.assertEqual(code, 0)
        self.assertIn("1 file(s) checked, 0 problem(s)", out)

    def test_a_problem_exits_1_and_is_printed(self):
        dom = '<pre id="lint">LINT|src/a.js:3:7 SyntaxError: Unexpected token &#39;;&#39;\nLINT|DONE 1</pre>'
        code, out, _err = self.run_lint(self.src, dom=dom)
        self.assertEqual(code, 1)
        self.assertIn("src/a.js:3:7 SyntaxError: Unexpected token ';'", out)

    def test_a_page_that_did_not_finish_exits_2(self):
        code, _out, err = self.run_lint(self.src, dom="<html>nothing</html>")
        self.assertEqual(code, 2)
        self.assertIn("no result", err)
        code, _out, err = self.run_lint(self.src, dom='<pre id="lint">LINT|DONE 5</pre>')   # it saw fewer files than we gave it
        self.assertEqual(code, 2)

    def test_no_browser_exits_3(self):
        empty = os.path.join(self.dir, "empty-path")
        os.makedirs(empty)
        code, _out, err = self.run_lint(self.src, browser=False, env={"PATH": empty})
        self.assertEqual(code, 3)
        self.assertIn("no Chromium/Chrome found", err)

    def test_options_and_missing_paths(self):
        self.assertEqual(self.run_lint("--help")[0], 0)
        self.assertEqual(self.run_lint("--nope")[0], 64)
        self.assertEqual(self.run_lint(os.path.join(self.dir, "missing"))[0], 66)
        empty = os.path.join(self.dir, "no-js")
        os.makedirs(empty)
        self.assertEqual(self.run_lint(empty)[0], 66)

    def test_the_wrapper_runs_the_python_linter(self):
        r = subprocess.run(["sh", os.path.join(ROOT, "lint.sh"), "--help"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0)
        self.assertIn("lint.sh [path ...]", r.stdout)


@unittest.skipUnless(sour.find_browser(), "needs Chromium or Chrome")
class RealBrowserTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.dir = self.tmp.name

    def run_lint(self, *args):
        r = subprocess.run([sys.executable, LINT_PY] + list(args), capture_output=True, text=True)
        return r.returncode, r.stdout, r.stderr

    def test_good_files_pass_and_are_not_run(self):
        write(os.path.join(self.dir, "ok.js"), "'use strict';\nreturn 1;\nthrowIfRun();\nasync function f() { await 1; }\n")
        write(os.path.join(self.dir, "s.js"), 'var s = "</script>";\n')
        code, out, err = self.run_lint(self.dir)
        self.assertEqual(code, 0, out + err)

    def test_the_old_basics_typo_is_found_with_its_line(self):
        write(os.path.join(self.dir, "bad.test.js"), "// 1\n// 2\nit(\"x \"guide 1\" chip\", async () => {});\n// 4\n")
        code, out, _err = self.run_lint(self.dir)
        self.assertEqual(code, 1)
        self.assertIn("bad.test.js:3:", out)
        self.assertIn("SyntaxError", out)

    def test_every_bad_file_is_reported_not_only_the_first(self):
        write(os.path.join(self.dir, "a.js"), "var = ;\n")
        write(os.path.join(self.dir, "b.js"), "ok();\nfunction (\n")
        code, out, _err = self.run_lint(self.dir)
        self.assertEqual(code, 1)
        self.assertIn("a.js:1:", out)
        self.assertIn("b.js:2:", out)

    def test_the_whole_repository_is_clean(self):
        code, out, err = self.run_lint()
        self.assertEqual(code, 0, out + err)


if __name__ == "__main__":
    unittest.main()

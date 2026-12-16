"""Tests for test.py (the engine behind test.sh): which steps it plans, and its command line. It does not run the
suites itself (that would be recursion). Standard library only.

    python3 -m unittest discover -s test -p '*_test.py'     (./test.sh runs this too)
"""
import importlib.util
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# a module called "test" would clash with Python's own test package, so load the file by its path
_spec = importlib.util.spec_from_file_location("clementine_test_runner", os.path.join(ROOT, "test.py"))
runner = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(runner)


def commands(step):
    """The argv lists of a step, without the ('quiet', ...) wrapper."""
    return [c[1] if c[0] == "quiet" else c for c in step.commands]


class PlanTests(unittest.TestCase):
    def setUp(self):
        self.steps = runner.plan(ROOT)
        self.by_name = {s.name: s for s in self.steps}

    def test_every_example_with_tests_is_planned(self):
        with_tests = runner.app_dirs_with_tests(ROOT)
        self.assertGreater(len(with_tests), 10)
        for app in with_tests:
            self.assertIn(app, self.by_name, "a new app's tests would never run")

    def test_the_fixed_steps_come_first_and_the_scaffold_last(self):
        names = [s.name for s in self.steps]
        self.assertEqual(names[0], "framework (dist/)")
        self.assertEqual(names[1], "lint (every .js file parses)")
        self.assertEqual(names[3:5], ["sour/test", "test"])
        self.assertTrue(names[-1].startswith("new.sh"))

    def test_deadlines_chores_and_sell_orders_are_also_tested_shaken_and_minified(self):
        for name in ("grove/deadlines", "herbarium/samples/chores", "grove/sell-orders", "grove/signals"):
            plain, minified = self.by_name[name], self.by_name["%s (minified)" % name]
            name = name.split("/")[-1]
            build_cmd = commands(plain)[0]
            self.assertTrue(all(flag in build_cmd for flag in ("--tests", "--min", "--shake")))
            self.assertTrue(commands(minified)[0][-1].endswith("%s.min.test.html" % name))

    def test_other_examples_are_built_with_tests_only(self):
        build_cmd = commands(self.by_name["docs/examples/showcase"])[0]
        self.assertIn("--tests", build_cmd)
        self.assertNotIn("--shake", build_cmd)
        self.assertNotIn("docs/examples/showcase (minified)", self.by_name)

    def test_the_tests_guide_selects_its_own_tests(self):
        sour = commands(self.by_name["herbarium/4-tests"])[1]
        self.assertEqual(sour[sour.index("--grep") + 1], "guide")

    def test_a_grep_from_the_command_line_wins_and_verbose_is_passed_on(self):
        steps = {s.name: s for s in runner.plan(ROOT, verbose=True, grep="vote")}
        for name in ("sour/test", "herbarium/4-tests", "herbarium/samples/snack-votes"):
            sour = commands(steps[name])[-1]
            self.assertIn("--verbose", sour, name)
            self.assertEqual(sour[sour.index("--grep") + 1], "vote", name)
            self.assertEqual(sour.count("--grep"), 1, name)

    def test_the_sour_runs_are_headless(self):
        for step in self.steps:
            for cmd in commands(step):
                if any(str(part).endswith("sour.py") for part in cmd):
                    self.assertIn("--headless", cmd, step.name)


class CommandLineTests(unittest.TestCase):
    def run_test_sh(self, *args):
        r = subprocess.run(["sh", os.path.join(ROOT, "test.sh")] + list(args), capture_output=True, text=True)
        return r.returncode, r.stdout, r.stderr

    def test_help_exits_0(self):
        code, out, _err = self.run_test_sh("--help")
        self.assertEqual(code, 0)
        self.assertIn("--grep", out)

    def test_unknown_option_and_missing_value_exit_64_before_running_anything(self):
        code, out, err = self.run_test_sh("--bogus")
        self.assertEqual((code, "unknown option" in err, out), (64, True, ""))
        code, _out, err = self.run_test_sh("--grep")
        self.assertEqual((code, "needs a value" in err), (64, True))

    def test_parse_args(self):
        self.assertEqual(runner.parse_args([]), (False, ""))
        self.assertEqual(runner.parse_args(["--verbose", "--grep", "x"]), (True, "x"))
        self.assertEqual(runner.parse_args(["-v"]), (True, ""))


if __name__ == "__main__":
    unittest.main()

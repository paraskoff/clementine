"""Tests for the Nursery's tooling. Standard library only, no browser needed.

    python3 -m unittest discover -s test -p '*_test.py'     (./test.sh runs this too)

The Nursery app's own behaviour is tested in a browser: nursery/tests (./test.sh runs it as the step "nursery").
"""
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class DefaultsTests(unittest.TestCase):
    def test_generated_defaults_are_up_to_date(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "nursery", "gen-defaults.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)


if __name__ == "__main__":
    unittest.main()

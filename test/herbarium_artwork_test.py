"""The Herbarium's botanical artwork is exported to florets/herbarium/ from the one drawing in the guides.

    python3 -m unittest discover -s test -p '*_test.py'     (./test.sh runs this too)

If this fails, run: python3 herbarium/make_icons.py --svg
"""
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class ArtworkTests(unittest.TestCase):
    def test_exported_artwork_is_up_to_date(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "herbarium", "make_icons.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr + r.stdout)

    def test_every_guide_picture_is_exported_without_page_css(self):
        folder = os.path.join(ROOT, "florets", "herbarium")
        for name in ("home", "basics", "looks", "bigger-apps", "tests", "components", "sync", "tips", "sprig", "sprig-corner"):
            path = os.path.join(folder, name + ".svg")
            self.assertTrue(os.path.isfile(path), name)
            text = open(path, encoding="utf-8").read()
            self.assertIn("<svg", text, name)
            self.assertNotIn("var(--", text, name + " must not depend on the page's paint pots")
            self.assertNotIn("<style", text, name + " must not carry CSS")
            self.assertNotIn('class="gi-', text, name)


if __name__ == "__main__":
    unittest.main()

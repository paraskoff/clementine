"""Tests for bundle.py (packs several Clementine apps into one). Standard library only:

    python3 -m unittest discover -s test -p 'bundle_test.py'     (./test.sh runs this too)

They cover the manifest checks, the output (one page, a Crate zip, the same bytes every run) and the one rule that
matters for the Herbarium: every link between guides must name a file that the bundle holds.
"""
import json
import os
import re
import subprocess
import sys
import tempfile
import unittest
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import bundle  # noqa: E402


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write(text)


def make_app(base, folder, app_id, link=None):
    body = '<div data-region="main"></div>\n'
    if link:
        body += '<a href="%s">other</a>\n' % link
    write(os.path.join(base, folder, "manifest.json"), json.dumps({"id": app_id, "name": app_id}))
    write(os.path.join(base, folder, "body.html"), body)
    write(os.path.join(base, folder, "app.js"),
          'Clementine.createApp({ id: "%s", render: { main: () => "hi %s" } });\n' % (app_id, app_id))


class BundleTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.base = self.tmp.name
        make_app(self.base, "one", "app-one", link="app-two.html#part")
        make_app(self.base, "two", "app-two", link="index.html")
        self.manifest = os.path.join(self.base, "bundle.json")
        self.config = {"id": "suite", "name": "Suite <&>", "start": "app-one", "version": "2.0.0",
                       "apps": [{"dir": "one", "file": "index.html"}, {"dir": "two", "file": "app-two.html"}]}
        write(self.manifest, json.dumps(self.config))

    def tearDown(self):
        self.tmp.cleanup()

    def run_bundle(self, *args):
        p = subprocess.run([sys.executable, os.path.join(ROOT, "bundle.py"), self.manifest, "--out", os.path.join(self.base, "out"), *args],
                           stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True)
        return p.returncode, p.stdout, p.stderr

    def change(self, **values):
        self.config.update(values)
        write(self.manifest, json.dumps(self.config))

    def test_builds_one_page_that_holds_every_app(self):
        code, _out, err = self.run_bundle()
        self.assertEqual(code, 0, err)
        page = open(os.path.join(self.base, "out", "suite.html"), encoding="utf-8").read()
        self.assertIn("<title>Suite &lt;&amp;&gt;</title>", page)
        m = re.search(r'<script type="application/json" id="bundle-apps">(.*?)</script>', page, re.S)
        apps = json.loads(m.group(1))
        self.assertEqual(sorted(apps), ["app-one", "app-two"])
        self.assertIn("hi app-one", apps["app-one"])                    # the member is whole after reading it back
        self.assertIn("</script>", apps["app-one"])                     # it has script tags of its own...
        self.assertNotIn("</script", m.group(1))                        # ...and nothing in the page can end the script early
        self.assertEqual(err, "")                                       # every link names a bundled file

    def test_same_bytes_every_run(self):
        self.run_bundle("--zip")
        first = [open(os.path.join(self.base, "out", n), "rb").read() for n in ("suite.html", "suite.zip")]
        self.run_bundle("--zip")
        second = [open(os.path.join(self.base, "out", n), "rb").read() for n in ("suite.html", "suite.zip")]
        self.assertEqual(first, second)

    def test_zip_is_a_crate_package(self):
        code, _out, err = self.run_bundle("--zip")
        self.assertEqual(code, 0, err)
        with zipfile.ZipFile(os.path.join(self.base, "out", "suite.zip")) as z:
            self.assertEqual(z.namelist(), ["index.html", "manifest.json"])
            manifest = json.loads(z.read("manifest.json"))
        self.assertEqual((manifest["id"], manifest["version"], manifest["entry"]), ("suite", "2.0.0", "index.html"))
        self.assertNotIn("apps", manifest)

    def test_warns_about_a_link_the_bundle_does_not_hold(self):
        make_app(self.base, "two", "app-two", link="elsewhere.html")
        code, _out, err = self.run_bundle()
        self.assertEqual(code, 0)
        self.assertIn('link "elsewhere.html"', err)

    def test_manifest_mistakes_are_named(self):
        self.change(start="nope")
        code, _out, err = self.run_bundle()
        self.assertNotEqual(code, 0)
        self.assertIn('"start" is "nope"', err)
        self.change(start="app-one", apps=[{"dir": "one", "file": "a.html"}, {"dir": "two", "file": "a.html"}])
        self.assertIn('two apps use the link name "a.html"', self.run_bundle()[2])
        self.change(apps=[{"dir": "missing", "file": "a.html"}])
        self.assertIn("no such app folder", self.run_bundle()[2])
        self.change(id="Bad Id", apps=[{"dir": "one", "file": "a.html"}])
        self.assertIn("must use only a-z", self.run_bundle()[2])


class HerbariumBundleTests(unittest.TestCase):
    def test_every_link_between_guides_names_a_bundled_file(self):
        cfg, _base, apps = bundle.load_bundle(os.path.join(ROOT, "herbarium", "bundle.json"))
        files = {a["file"] for a in apps}
        shared = bundle.read_text(os.path.join(ROOT, "herbarium", "shared", "herbarium.js"))
        for f in re.findall(r'file: "([^"]+)"', shared):               # HERBARIUM_GUIDES: the nav, Previous / Next, the cards
            self.assertIn(f, files)
        self.assertEqual(len(files), len(re.findall(r'file: "([^"]+)"', shared)))
        for a in apps:
            text = bundle.read_text(os.path.join(a["dir"], "body.html"))
            for href in re.findall(r'href="([^"#?:]+\.html)(?:#[^"]*)?"', text):
                self.assertIn(href, files, "%s links to %s" % (os.path.basename(a["dir"]), href))
        self.assertEqual(cfg["start"], "herbarium-0-home")


if __name__ == "__main__":
    unittest.main()

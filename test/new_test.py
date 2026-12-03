"""Tests for new.py (the engine behind new.sh). Standard library only, no browser needed.

    python3 -m unittest discover -s test -p '*_test.py'     (./test.sh runs this too)

That the new app really passes its own tests in a browser is checked by the last step of ./test.sh.
"""
import os
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import new  # noqa: E402
import build  # noqa: E402


def read(path):
    with open(path, "r", encoding="utf-8", newline="") as f:
        return f.read()


def run_new(*args):
    r = subprocess.run(["sh", os.path.join(ROOT, "new.sh")] + list(args), capture_output=True, text=True)
    return r.returncode, r.stdout, r.stderr


class NameTests(unittest.TestCase):
    def test_default_name_capitalises_each_word(self):
        self.assertEqual(new.default_name("my-app"), "My App")
        self.assertEqual(new.default_name("a--b-c"), "A B C")
        self.assertEqual(new.default_name("snack-votes"), "Snack Votes")
        self.assertEqual(new.default_name("x"), "X")

    def test_ids_and_names_are_checked(self):
        new.check("ok-1", "Fine Name")
        for bad_id, text in (("Bad", "lowercase letter"), ("1abc", "lowercase letter"), ("a_b", "a-z, 0-9"), ("a b", "a-z, 0-9")):
            with self.subTest(app_id=bad_id):
                with self.assertRaises(new.Fail) as ctx:
                    new.check(bad_id, "Name")
                self.assertIn(text, ctx.exception.message)
        for bad_char in '"\\&<>/':
            with self.subTest(char=bad_char):
                with self.assertRaises(new.Fail):
                    new.check("ok", "a%sb" % bad_char)


class TemplateTests(unittest.TestCase):
    def test_the_template_holds_the_five_files_of_an_app(self):
        found = sorted(os.path.relpath(os.path.join(d, f), new.TEMPLATE).replace(os.sep, "/")
                       for d, _dirs, files in os.walk(new.TEMPLATE) for f in files)
        self.assertEqual(found, ["app.css", "app.js", "body.html", "manifest.json", "tests/app.test.js"])

    def test_only_the_two_known_placeholders_are_used(self):
        import re
        for d, _dirs, files in os.walk(new.TEMPLATE):
            for f in files:
                text = read(os.path.join(d, f))
                self.assertEqual(sorted(set(re.findall(r"__[A-Z]+__", text)) - {"__ID__", "__NAME__"}), [], f)


class CreateTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)

    def test_creates_the_app_with_the_id_and_name_filled_in(self):
        code, out, err = run_new("snack-bar", "--name", "Snack Bar", "--dir", self.tmp.name)
        self.assertEqual(code, 0, err)
        app = os.path.join(self.tmp.name, "snack-bar")
        for f in ("manifest.json", "body.html", "app.js", "app.css", "icon.png", "tests/app.test.js"):
            self.assertTrue(os.path.isfile(os.path.join(app, f)), f)
        self.assertIn('"id": "snack-bar"', read(os.path.join(app, "manifest.json")))
        self.assertIn('"name": "Snack Bar"', read(os.path.join(app, "manifest.json")))
        self.assertIn('id: "snack-bar"', read(os.path.join(app, "app.js")))
        self.assertIn('describe("Snack Bar"', read(os.path.join(app, "tests", "app.test.js")))
        for f in ("manifest.json", "app.js", "tests/app.test.js", "body.html"):
            self.assertNotIn("__ID__", read(os.path.join(app, f)))
            self.assertNotIn("__NAME__", read(os.path.join(app, f)))
        self.assertIn("new: created", out)

    def test_the_name_defaults_from_the_id(self):
        run_new("my-cool-app", "--dir", self.tmp.name)
        self.assertIn('"name": "My Cool App"', read(os.path.join(self.tmp.name, "my-cool-app", "manifest.json")))

    def test_an_existing_folder_is_never_overwritten(self):
        run_new("twice", "--dir", self.tmp.name)
        marker = os.path.join(self.tmp.name, "twice", "app.css")
        with open(marker, "w") as f:
            f.write("/* mine */")
        code, _out, err = run_new("twice", "--dir", self.tmp.name)
        self.assertEqual(code, 1)
        self.assertIn("already exists", err)
        self.assertEqual(read(marker), "/* mine */")

    def test_the_new_app_builds_with_its_tests(self):
        run_new("builds-ok", "--dir", self.tmp.name)
        out = os.path.join(self.tmp.name, "out")
        r = subprocess.run(["sh", os.path.join(ROOT, "build.sh"), os.path.join(self.tmp.name, "builds-ok"), "--tests", "--out", out],
                           capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(r.stderr, "")      # no warnings: the id in app.js matches the manifest
        self.assertTrue(os.path.isfile(os.path.join(out, "builds-ok.html")))
        self.assertTrue(os.path.isfile(os.path.join(out, "builds-ok.test.html")))

    def test_the_scaffold_has_no_stray_manifest_lists(self):
        run_new("plain", "--dir", self.tmp.name)
        app = build.App(os.path.join(self.tmp.name, "plain"))
        self.assertEqual([app.label(p) for p in app.scripts], ["app.js"])


class LanguageScaffoldTests(unittest.TestCase):
    """new.sh --i18n: the same app, ready for several languages."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)

    def test_the_plain_scaffold_is_unchanged_by_the_option(self):
        run_new("plain", "--dir", self.tmp.name)
        app = os.path.join(self.tmp.name, "plain")
        self.assertFalse(os.path.exists(os.path.join(app, "locales")))
        self.assertNotIn("i18n", read(os.path.join(app, "manifest.json")))
        self.assertNotIn('t("', read(os.path.join(app, "app.js")))

    def test_the_overlay_only_holds_files_the_plain_template_also_has_or_the_locale_files(self):
        import re
        names = sorted(os.path.relpath(os.path.join(d, f), new.TEMPLATE_I18N).replace(os.sep, "/")
                       for d, _dirs, files in os.walk(new.TEMPLATE_I18N) for f in files)
        self.assertEqual(names, ["app.js", "body.html", "locales/en.json", "manifest.json", "tests/app.test.js"])
        for n in names:
            text = read(os.path.join(new.TEMPLATE_I18N, n))
            self.assertEqual(sorted(set(re.findall(r"__[A-Z]+__", text)) - {"__ID__", "__NAME__"}), [], n)

    def test_creates_an_app_with_locales_and_the_name_filled_in(self):
        code, _out, err = run_new("talk", "--name", "Talk Box", "--i18n", "--dir", self.tmp.name)
        self.assertEqual(code, 0, err)
        app = os.path.join(self.tmp.name, "talk")
        for f in ("manifest.json", "body.html", "app.js", "app.css", "icon.png", "tests/app.test.js", "locales/en.json"):
            self.assertTrue(os.path.isfile(os.path.join(app, f)), f)
        self.assertIn('"app.title": "Talk Box"', read(os.path.join(app, "locales", "en.json")))
        self.assertIn('"i18n"', read(os.path.join(app, "manifest.json")))
        self.assertIn('id: "talk"', read(os.path.join(app, "app.js")))
        for f in ("manifest.json", "app.js", "tests/app.test.js", "body.html", "locales/en.json"):
            self.assertNotIn("__", read(os.path.join(app, f)).replace("__proto__", ""), f)

    def test_the_language_app_builds_without_warnings_and_adding_a_language_works(self):
        run_new("talk", "--i18n", "--dir", self.tmp.name)
        app = os.path.join(self.tmp.name, "talk")
        out = os.path.join(self.tmp.name, "out")

        def build_it(*flags):
            return subprocess.run(["sh", os.path.join(ROOT, "build.sh"), app, "--out", out] + list(flags), capture_output=True, text=True)

        r = build_it()
        self.assertEqual((r.returncode, r.stderr), (0, ""))
        # the steps of the comment at the top of app.js
        with open(os.path.join(app, "locales", "bg.json"), "w", encoding="utf-8") as f:
            f.write(read(os.path.join(app, "locales", "en.json")).replace('"English"', '"Български"'))
        r = build_it("--locales", "bg")
        self.assertEqual((r.returncode, r.stderr), (0, ""))
        self.assertIn("en, bg", r.stdout)


class CommandLineTests(unittest.TestCase):
    def test_errors_and_help(self):
        self.assertEqual(run_new()[0], 64)
        self.assertIn("--dir", run_new()[2])
        code, _out, err = run_new("--bogus")
        self.assertEqual((code, "unknown option" in err), (1, True))
        self.assertEqual(run_new("a", "b")[0], 1)
        self.assertEqual(run_new("--dir")[0], 1)
        self.assertEqual(run_new("--name")[0], 1)
        code, out, _err = run_new("--help")
        self.assertEqual(code, 0)
        self.assertIn("--dir", out)
        self.assertNotIn("set -eu", out)     # the shell version printed this by mistake


if __name__ == "__main__":
    unittest.main()

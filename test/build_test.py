"""Tests for build.py (the engine behind build.sh). Standard library only:

    python3 -m unittest discover -s test -p 'build_test.py'     (./test.sh runs this too)

The real apps are the best test of the build: they are rebuilt and tested by ./test.sh. These tests cover the
parts that are easy to get wrong in isolation: the checksum, the minifiers, the page splice, the manifest file
lists and the error messages.
"""
import base64
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import build  # noqa: E402


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write(text)


def read(path):
    with open(path, "r", encoding="utf-8", newline="") as f:
        return f.read()


def read_bytes(path):
    with open(path, "rb") as f:
        return f.read()


class CksumTests(unittest.TestCase):
    def test_known_values(self):
        self.assertEqual(build.cksum(b"123456789"), 930766865)   # the POSIX cksum of "123456789"
        self.assertEqual(build.cksum(b""), 4294967295)

    @unittest.skipUnless(shutil.which("cksum"), "no cksum command")
    def test_same_as_the_cksum_command(self):
        for data in (b"a", b"hello\n", os.urandom(5000), read_bytes(os.path.join(ROOT, "core", "lib", "util.js"))):
            want = subprocess.run(["cksum"], input=data, capture_output=True).stdout.split()[0].decode()
            self.assertEqual(str(build.cksum(data)), want)


class MinifierTests(unittest.TestCase):
    def test_css(self):
        self.assertEqual(build.min_css("a {\n  color: red;\n}\n/* gone */\nb , c { x: y; }\n"), "a{color:red}b ,c{x:y}\n")   # as the old awk did: a space after a comma goes, one before it stays

    def test_css_unterminated_comment_is_kept(self):
        self.assertIn("/*", build.min_css("a { }\n/* never closed\n"))

    def test_js_drops_only_whole_line_comments_and_blank_lines(self):
        src = "// header\nconst a = 1; // keep this\n\n  /* block\n  more */\nconst url = \"http://x\";\n"
        self.assertEqual(build.min_js(src), "const a = 1; // keep this\nconst url = \"http://x\";\n")

    def test_js_keeps_newlines_so_semicolon_insertion_is_unchanged(self):
        self.assertEqual(build.min_js("a\nb\n"), "a\nb\n")

    def test_html(self):
        src = "<!-- one -->\n<div>\n  <!-- two\n  three -->\n  <p>hi</p> <!-- x -->\n</div>\n"
        self.assertEqual(build.min_html(src), "<div>\n<p>hi</p>\n</div>\n")

    def test_a_missing_final_newline_is_added(self):
        self.assertEqual(build.min_js("a"), "a\n")


class SpliceTests(unittest.TestCase):
    def test_markers_are_replaced_and_other_lines_kept(self):
        with tempfile.TemporaryDirectory() as d:
            t = os.path.join(d, "t.html")
            write(t, "top\n<!--A-->\nmiddle\n<!--B-->\nend")
            out = build.splice(t, {"<!--A-->": "one\ntwo", "<!--B-->": "three\n"})
            self.assertEqual(out, "top\none\ntwo\nmiddle\nthree\nend\n")

    def test_replacement_text_is_not_interpreted(self):
        with tempfile.TemporaryDirectory() as d:
            t = os.path.join(d, "t.html")
            write(t, "<!--A-->\n")
            self.assertEqual(build.splice(t, {"<!--A-->": "a & b \\ c /d/ $1 \\1\n"}), "a & b \\ c /d/ $1 \\1\n")


FIXTURE_MANIFEST = {"id": "fixture", "name": "Fixture App"}


def make_app(root, manifest=None, files=None):
    """A tiny app in root/fixture with the given manifest and files (name -> text)."""
    app = os.path.join(root, "fixture")
    base = {"app.js": 'Clementine.createApp({ id: "fixture", name: "Fixture App", sync: false, state: {} });\n',
            "body.html": "<div data-region=\"main\"></div>\n",
            "app.css": ".fixture { color: red; }\n"}
    base.update(files or {})
    for name, text in base.items():
        write(os.path.join(app, name), text)
    m = dict(FIXTURE_MANIFEST)
    m.update(manifest or {})
    write(os.path.join(app, "manifest.json"), json.dumps(m, indent=2) + "\n")
    return app


def run_build(app, out, *flags):
    r = subprocess.run(["sh", os.path.join(ROOT, "build.sh"), app, "--out", out] + list(flags), capture_output=True, text=True)
    return r.returncode, r.stdout, r.stderr


class ManifestListTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)

    def app(self, manifest=None, files=None):
        return build.App(make_app(self.tmp.name, manifest, files))

    def names(self, app, paths):
        return [app.label(p) for p in paths]

    def test_defaults_are_the_three_classic_files(self):
        a = self.app()
        self.assertEqual(self.names(a, a.scripts), ["app.js"])
        self.assertEqual(self.names(a, a.styles), ["app.css"])
        self.assertEqual(self.names(a, a.body), ["body.html"])

    def test_styles_default_to_nothing_when_there_is_no_app_css(self):
        app = make_app(self.tmp.name)
        os.remove(os.path.join(app, "app.css"))
        self.assertEqual(build.App(app).styles, [])

    def test_lists_keep_the_order_they_are_written_in(self):
        a = self.app({"scripts": ["js/b.js", "js/a.js", "app.js"]}, {"js/a.js": "var a;\n", "js/b.js": "var b;\n"})
        self.assertEqual(self.names(a, a.scripts), ["js/b.js", "js/a.js", "app.js"])

    def test_a_list_may_point_outside_the_app_folder(self):
        write(os.path.join(self.tmp.name, "shared", "shared.js"), "var shared;\n")
        a = self.app({"scripts": ["../shared/shared.js", "app.js"]})
        self.assertEqual(self.names(a, a.scripts), [os.path.join("..", "shared", "shared.js"), "app.js"])

    def test_app_js_is_not_needed_when_it_is_not_listed(self):
        app = make_app(self.tmp.name, {"scripts": ["main.js"]}, {"main.js": "var m;\n"})
        os.remove(os.path.join(app, "app.js"))
        self.assertEqual(self.names(build.App(app), build.App(app).scripts), ["main.js"])

    def test_errors(self):
        for manifest, message in [
            ({"scripts": ["nope.js", "app.js"]}, "missing file"),
            ({"scripts": ["app.js", "app.js"]}, "twice"),
            ({"scripts": "app.js"}, "must be a list"),
            ({"scripts": [1]}, "must be a list"),
            ({"scripts": []}, "is empty"),
        ]:
            with self.subTest(manifest=manifest):
                with self.assertRaises(build.BuildError) as ctx:
                    self.app(manifest)
                self.assertIn(message, str(ctx.exception))


class BuildTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.out = os.path.join(self.tmp.name, "out")

    def multi(self, **extra):
        files = {"js/helpers.js": "function helper() { return 1; }\n", "js/parts.js": "function part() { return helper(); }\n"}
        files.update(extra.pop("files", {}))
        manifest = {"scripts": ["js/helpers.js", "js/parts.js", "app.js"]}
        manifest.update(extra)
        return make_app(self.tmp.name, manifest, files)

    def test_the_scripts_are_joined_in_the_listed_order(self):
        app = self.multi()
        code, _out, err = run_build(app, self.out)
        self.assertEqual(code, 0, err)
        page = read(os.path.join(self.out, "fixture.html"))
        a, b, c = page.index("function helper()"), page.index("function part()"), page.index("Clementine.createApp({ id: \"fixture\"")
        self.assertTrue(a < b < c)
        self.assertEqual(page.count("function helper()"), 1)

    def test_styles_and_body_lists_work_too(self):
        app = make_app(self.tmp.name, {"styles": ["one.css", "app.css"], "body": ["top.html", "body.html"]},
                       {"one.css": ".one { color: blue; }\n", "top.html": "<header>top</header>\n"})
        code, _out, err = run_build(app, self.out)
        self.assertEqual(code, 0, err)
        page = read(os.path.join(self.out, "fixture.html"))
        self.assertTrue(page.index(".one { color: blue; }") < page.index(".fixture { color: red; }"))
        self.assertTrue(page.index("<header>top</header>") < page.index('data-region="main"'))

    def test_the_same_sources_give_the_same_bytes(self):
        app = self.multi()
        run_build(app, self.out, "--min")
        first = {f: read(os.path.join(self.out, f)) for f in os.listdir(self.out)}
        run_build(app, self.out, "--min")
        self.assertEqual(first, {f: read(os.path.join(self.out, f)) for f in os.listdir(self.out)})

    def test_a_listed_default_equals_no_list(self):
        plain = make_app(os.path.join(self.tmp.name, "a"))
        listed = make_app(os.path.join(self.tmp.name, "b"), {"scripts": ["app.js"], "styles": ["app.css"], "body": ["body.html"]})
        run_build(plain, os.path.join(self.tmp.name, "oa"))
        run_build(listed, os.path.join(self.tmp.name, "ob"))
        self.assertEqual(read(os.path.join(self.tmp.name, "oa", "fixture.html")), read(os.path.join(self.tmp.name, "ob", "fixture.html")))

    def test_minify_works_per_file(self):
        app = self.multi(files={"js/helpers.js": "// comment\nfunction helper() { return 1; }\n/* open\n"})
        code, _out, _err = run_build(app, self.out, "--min")
        self.assertEqual(code, 0)
        page = read(os.path.join(self.out, "fixture.min.html"))
        self.assertIn("function part()", page)   # an unterminated comment in one file does not eat the next file

    def test_tests_build_includes_the_test_files(self):
        app = self.multi(files={"tests/one.test.js": "describe('x', () => { it('y', () => {}); });\n"})
        code, _out, err = run_build(app, self.out, "--tests")
        self.assertEqual(code, 0, err)
        self.assertIn("describe('x'", read(os.path.join(self.out, "fixture.test.html")))

    def test_every_test_file_gets_its_own_script_named_before_it(self):
        app = self.multi(files={"tests/b.test.js": "// B\nit('b', () => {});\n", "tests/a.test.js": "// A\nit('a', () => {});\n"})
        code, _out, err = run_build(app, self.out, "--tests", "--min")
        self.assertEqual(code, 0, err)
        for page_name in ("fixture.test.html", "fixture.min.test.html"):
            lines = read(os.path.join(self.out, page_name)).split("\n")
            markers = [i for i, l in enumerate(lines) if l.startswith("<script>Sour.file(")]
            self.assertEqual([lines[i].split('"')[1] for i in markers], ["tests/a.test.js", "tests/b.test.js"], page_name)
            for i in markers:
                self.assertTrue(lines[i + 1].startswith("<script data-test-file="), page_name)
                offset = int(lines[i].rsplit(", ", 1)[1].split(")")[0])
                self.assertEqual(offset, i + 2, page_name)     # the file starts on page line i + 3

    @unittest.skipUnless(shutil.which("chromium") or shutil.which("chromium-browser") or shutil.which("google-chrome")
                         or os.environ.get("SOUR_BROWSER"), "needs Chromium or Chrome")
    def test_a_test_file_that_does_not_parse_fails_the_run_and_names_the_line(self):
        app = self.multi(files={"tests/ok.test.js": "it('ok', () => {});\n",
                                "tests/typo.test.js": "// one\nit(\"a \"b\" c\", () => {});\n"})
        code, _out, err = run_build(app, self.out, "--tests")
        self.assertEqual(code, 0, err)
        r = subprocess.run([sys.executable, os.path.join(ROOT, "sour", "sour.py"), "--headless",
                            os.path.join(self.out, "fixture.test.html")], capture_output=True, text=True)
        self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
        self.assertIn("LOAD ERROR tests/typo.test.js:2:", r.stdout)

    def test_no_id_warning_when_the_id_is_in_a_later_file(self):
        app = make_app(self.tmp.name, {"scripts": ["a.js", "b.js"]},
                       {"a.js": "var a;\n", "b.js": 'Clementine.createApp({ id: "fixture" });\n'})
        os.remove(os.path.join(app, "app.js"))
        code, _out, err = run_build(app, self.out)
        self.assertEqual(code, 0, err)
        self.assertNotIn("warning", err)

    def test_id_warning_when_no_file_has_the_id(self):
        app = make_app(self.tmp.name, {}, {"app.js": 'Clementine.createApp({ id: "other" });\n'})
        code, _out, err = run_build(app, self.out)
        self.assertEqual(code, 0)
        self.assertIn("warning", err)

    def test_a_script_end_tag_names_the_file(self):
        app = self.multi(files={"js/parts.js": "var s = '</script>';\n"})
        code, _out, err = run_build(app, self.out)
        self.assertEqual(code, 1)
        self.assertIn("js/parts.js", err)
        self.assertIn("</script", err)

    def test_missing_listed_file_is_an_error(self):
        app = make_app(self.tmp.name, {"scripts": ["nope.js"]})
        code, _out, err = run_build(app, self.out)
        self.assertEqual(code, 1)
        self.assertIn("nope.js", err)

    def test_bad_id_is_an_error(self):
        app = make_app(self.tmp.name, {"id": "Bad_Id"})
        code, _out, err = run_build(app, self.out)
        self.assertEqual(code, 1)
        self.assertIn("a-z, 0-9", err)

    def test_shake_sees_every_script(self):
        # sync is turned off in a later file: the sync adapters can be dropped
        app = make_app(self.tmp.name, {"scripts": ["a.js", "b.js"]},
                       {"a.js": "var a;\n", "b.js": 'Clementine.createApp({ id: "fixture", sync: false });\n'})
        os.remove(os.path.join(app, "app.js"))
        code, out, err = run_build(app, self.out, "--shake")
        self.assertEqual(code, 0, err)
        self.assertIn("sync", out.split("shake:")[1])

    def test_zip_keeps_the_build_lists_out_of_the_manifest(self):
        app = self.multi()
        code, _out, err = run_build(app, self.out, "--zip")
        self.assertEqual(code, 0, err)
        z = zipfile.ZipFile(os.path.join(self.out, "fixture.zip"))
        self.assertEqual(z.namelist(), ["index.html", "manifest.json"])
        shipped = json.loads(z.read("manifest.json"))
        self.assertNotIn("scripts", shipped)
        self.assertEqual(shipped["id"], "fixture")

    def test_zip_is_the_same_every_time(self):
        app = self.multi()
        run_build(app, self.out, "--zip")
        first = read_bytes(os.path.join(self.out, "fixture.zip"))
        run_build(app, self.out, "--zip")
        self.assertEqual(first, read_bytes(os.path.join(self.out, "fixture.zip")))

    def test_unknown_option_and_missing_app(self):
        r = subprocess.run(["sh", os.path.join(ROOT, "build.sh"), "--nope"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 1)
        self.assertIn("unknown option", r.stderr)
        r = subprocess.run(["sh", os.path.join(ROOT, "build.sh"), os.path.join(self.tmp.name, "missing")], capture_output=True, text=True)
        self.assertEqual(r.returncode, 1)
        self.assertIn("no such app directory", r.stderr)

    def test_no_arguments_prints_the_help_and_exits_64(self):
        r = subprocess.run(["sh", os.path.join(ROOT, "build.sh")], capture_output=True, text=True)
        self.assertEqual(r.returncode, 64)
        self.assertIn("--shake", r.stderr)


def locale_file(label, **messages):
    return json.dumps({"meta": {"label": label}, "messages": messages}, ensure_ascii=False)


class InlineImageTests(unittest.TestCase):
    PNG = b"\x89PNG\r\n\x1a\nfake"

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.out = os.path.join(self.tmp.name, "out")
        with open(os.path.join(self.tmp.name, "pic.png"), "wb") as f:
            f.write(self.PNG)
        write(os.path.join(self.tmp.name, "dot.svg"), "<svg xmlns=\"http://www.w3.org/2000/svg\"/>\n")

    def build(self, body, *flags):
        app = make_app(os.path.join(self.tmp.name, "apps"), None, {"body.html": body})
        return run_build(app, self.out, *flags)

    def test_an_inline_image_becomes_a_data_uri_beside_the_app(self):
        code, _o, err = self.build('<img alt="" src="inline:../../pic.png"><img alt="" src="inline:../../dot.svg">\n', "--min")
        self.assertEqual(code, 0, err)
        want_png = "data:image/png;base64," + base64.b64encode(self.PNG).decode()
        for name in ("fixture.html", "fixture.min.html"):
            page = read(os.path.join(self.out, name))
            self.assertIn('src="%s"' % want_png, page)
            self.assertIn('src="data:image/svg+xml;base64,', page)
            self.assertNotIn("inline:", page)

    def test_css_url_inline_works_too(self):
        app = make_app(os.path.join(self.tmp.name, "apps"), None, {"app.css": ".a { background: url(inline:../../dot.svg) no-repeat; }\n"})
        code, _o, err = run_build(app, self.out, "--min")
        self.assertEqual(code, 0, err)
        for name in ("fixture.html", "fixture.min.html"):
            page = read(os.path.join(self.out, name))
            self.assertIn('url("data:image/svg+xml;base64,', page)
            self.assertNotIn("inline:", page)

    def test_a_missing_file_or_unknown_type_stops_the_build(self):
        code, _o, err = self.build('<img src="inline:../../nope.png">\n')
        self.assertNotEqual(code, 0)
        self.assertIn("no such file", err)
        write(os.path.join(self.tmp.name, "x.bmp"), "x")
        code, _o, err = self.build('<img src="inline:../../x.bmp">\n')
        self.assertNotEqual(code, 0)
        self.assertIn("known image types", err)


class LanguageTests(unittest.TestCase):
    """Apps with an "i18n" block: which languages are bundled, and what is checked."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.out = os.path.join(self.tmp.name, "out")

    def app(self, i18n=None, files=None, **manifest):
        locales = {"locales/en.json": locale_file("English", **{"a.hello": "Hello"}),
                   "locales/bg.json": locale_file("Български", **{"a.hello": "Здравей"}),
                   "locales/de.json": locale_file("Deutsch", **{"a.hello": "UNIQUE-GERMAN-MARKER"})}
        locales.update(files or {})
        if i18n is not None:
            manifest["i18n"] = i18n
        return make_app(self.tmp.name, manifest, locales)

    def built(self, *flags):
        code, out, err = run_build(self.app_dir, self.out, *flags)
        return code, out, err

    def page(self):
        return read(os.path.join(self.out, "fixture.html"))

    def payload(self):
        text = self.page()
        start = text.index("window.__CLEMENTINE_LOCALES__ = ") + len("window.__CLEMENTINE_LOCALES__ = ")
        return json.loads(text[start:text.index(";\n", start)])

    def test_an_app_without_an_i18n_block_has_no_translations_in_it(self):
        self.app_dir = self.app()
        code, _out, err = self.built()
        self.assertEqual(code, 0, err)
        self.assertNotIn("__CLEMENTINE_LOCALES__ =", self.page())

    def test_only_the_selected_languages_are_bundled_and_the_default_always(self):
        self.app_dir = self.app({"locales": ["bg"]})
        code, _out, err = self.built()
        self.assertEqual(code, 0, err)
        p = self.payload()
        self.assertEqual(p["default"], "en")
        self.assertEqual(p["available"], ["en", "bg"])
        self.assertEqual(sorted(p["app"]), ["bg", "en"])
        self.assertEqual(sorted(p["framework"]), ["bg"])          # English is part of the framework itself
        self.assertNotIn("UNIQUE-GERMAN-MARKER", self.page())     # de.json exists but was not selected
        self.assertEqual(p["meta"]["bg"]["label"], "Български")

    def test_locales_on_the_command_line_replace_the_manifest_list(self):
        self.app_dir = self.app({"locales": ["bg"]})
        code, _out, err = self.built("--locales", "en")
        self.assertEqual(code, 0, err)
        self.assertEqual(self.payload()["available"], ["en"])

    def test_the_default_language_is_added_even_when_left_out(self):
        self.app_dir = self.app({"locales": ["bg"]})
        code, _out, err = self.built("--locales", "bg")
        self.assertEqual(code, 0, err)
        self.assertEqual(self.payload()["available"], ["en", "bg"])

    def test_default_only_means_english_only(self):
        self.app_dir = self.app({"locales": []})
        code, _out, err = self.built()
        self.assertEqual(code, 0, err)
        p = self.payload()
        self.assertEqual(p["available"], ["en"])
        self.assertEqual(p["framework"], {})

    def test_locales_option_needs_an_i18n_block(self):
        self.app_dir = self.app()
        code, _out, err = self.built("--locales", "bg")
        self.assertEqual(code, 1)
        self.assertIn('needs an "i18n" block', err)

    def test_the_same_sources_give_the_same_bytes(self):
        self.app_dir = self.app({"locales": ["bg"]})
        self.built()
        first = read_bytes(os.path.join(self.out, "fixture.html"))
        self.built()
        self.assertEqual(first, read_bytes(os.path.join(self.out, "fixture.html")))

    def test_the_translations_are_in_the_minified_build_too(self):
        self.app_dir = self.app({"locales": ["bg"]})
        code, _out, err = self.built("--min")
        self.assertEqual(code, 0, err)
        self.assertIn("Здравей", read(os.path.join(self.out, "fixture.min.html")))

    def test_text_that_looks_like_a_script_end_cannot_break_the_page(self):
        self.app_dir = self.app({"locales": ["bg"]}, {"locales/bg.json": locale_file("Български", **{"a.hello": "x</script><b>"})})
        code, _out, err = self.built()
        self.assertEqual(code, 0, err)
        self.assertEqual(self.payload()["app"]["bg"]["a.hello"], "x</script><b>")
        self.assertEqual(self.page().count("</script"), self.page().count("<script"))

    def test_a_missing_locale_file_is_an_error(self):
        self.app_dir = self.app({"locales": ["bg", "fr"]})
        code, _out, err = self.built()
        self.assertEqual(code, 1)
        self.assertIn("fr.json is missing", err)

    def test_invalid_json_and_bad_ids_are_errors(self):
        self.app_dir = self.app({"locales": ["bg"]}, {"locales/bg.json": "{ not json"})
        code, _out, err = self.built()
        self.assertEqual(code, 1)
        self.assertIn("not valid JSON", err)
        self.app_dir = self.app({"locales": ["../x"]})
        code, _out, err = self.built()
        self.assertEqual(code, 1)
        self.assertIn("not a valid language id", err)

    def test_languages_must_have_the_same_keys(self):
        self.app_dir = self.app({"locales": ["bg"]}, {"locales/bg.json": locale_file("Български", **{"a.other": "x"})})
        code, _out, err = self.built()
        self.assertEqual(code, 1)
        self.assertIn('lacks "a.hello"', err)
        self.assertIn('has "a.other"', err)

    def test_lenient_turns_missing_keys_into_warnings(self):
        self.app_dir = self.app({"locales": ["bg"]}, {"locales/bg.json": locale_file("Български")})
        code, _out, err = self.built("--lenient")
        self.assertEqual(code, 0, err)
        self.assertIn("warning", err)

    def test_clementine_text_may_be_overridden_and_is_not_compared(self):
        self.app_dir = self.app({"locales": ["bg"]}, {"locales/en.json": locale_file("English", **{"a.hello": "Hi", "cl.about": "About"})})
        code, _out, err = self.built()
        self.assertEqual(code, 0, err)
        self.assertEqual(self.payload()["app"]["en"]["cl.about"], "About")

    def test_a_language_clementine_lacks_is_an_error_unless_allowed(self):
        self.app_dir = self.app({"locales": ["de"]})
        code, _out, err = self.built()
        self.assertEqual(code, 1)
        self.assertIn("Clementine has no translation for 'de'", err)
        code, _out, err = self.built("--allow-partial-framework")
        self.assertEqual(code, 0, err)
        self.assertEqual(self.payload()["available"], ["en", "de"])
        self.assertNotIn("de", self.payload()["framework"])

    def test_the_locale_folder_can_be_somewhere_else(self):
        self.app_dir = self.app({"locales": ["bg"], "dir": "../shared-text"},
                                {"../shared-text/en.json": locale_file("English", **{"a.hello": "Hello"}),
                                 "../shared-text/bg.json": locale_file("Български", **{"a.hello": "Здравей"})})
        code, _out, err = self.built()
        self.assertEqual(code, 0, err)

    def test_plural_forms_are_bundled_and_may_differ_between_languages(self):
        files = {"locales/en.json": locale_file("English", **{"a.hello": "Hello", "a.votes": {"one": "{count} vote", "other": "{count} votes"}}),
                 "locales/bg.json": locale_file("Български", **{"a.hello": "Здравей", "a.votes": {"=0": "Няма", "one": "{count} глас", "few": "x", "other": "{count} гласа"}})}
        self.app_dir = self.app({"locales": ["bg"]}, files)
        code, _out, err = self.built()
        self.assertEqual(code, 0, err)
        self.assertEqual(self.payload()["app"]["bg"]["a.votes"]["=0"], "Няма")

    def test_plural_forms_need_other_and_known_names(self):
        for forms, text in (({"one": "x"}, 'need an "other" entry'), ({"some": "x", "other": "y"}, 'named one of'),
                            ({"other": 3}, 'named one of'), ({"=x": "x", "other": "y"}, 'named one of')):
            self.app_dir = self.app({"locales": ["bg"]}, {"locales/bg.json": locale_file("Български", **{"a.hello": forms})})
            code, _out, err = self.built()
            self.assertEqual(code, 1, forms)
            self.assertIn(text, err)

    def test_a_plural_in_one_language_and_text_in_another_is_the_same_key(self):
        self.app_dir = self.app({"locales": ["bg"]}, {"locales/bg.json": locale_file("Български", **{"a.hello": {"one": "a", "other": "b"}})})
        code, _out, err = self.built()
        self.assertEqual(code, 0, err)

    def test_the_crate_manifest_does_not_carry_the_build_setting(self):
        self.app_dir = self.app({"locales": ["bg"]})
        code, _out, err = self.built("--zip")
        self.assertEqual(code, 0, err)
        shipped = json.loads(zipfile.ZipFile(os.path.join(self.out, "fixture.zip")).read("manifest.json"))
        self.assertNotIn("i18n", shipped)


if __name__ == "__main__":
    unittest.main()

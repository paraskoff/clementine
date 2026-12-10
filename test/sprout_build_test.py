"""Tests for the multi-file Sprout builder. Standard library only."""
import json
import os
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILDER = os.path.join(ROOT, "sprout-build.sh")


def write(path, content):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="") as stream:
        stream.write(content)


def read(path):
    with open(path, "r", encoding="utf-8", newline="") as stream:
        return stream.read()


class SproutBuilderTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.sprout = os.path.join(self.tmp.name, "data-grid")
        write(os.path.join(self.sprout, "src", "helpers.js"), "function sortRows(rows) { return rows.slice(); }\n")
        write(os.path.join(self.sprout, "src", "render.js"),
              "function renderComponent(props) { return sortRows(props.rows); }\n")
        write(os.path.join(self.sprout, "css", "base.css"), ".grid { display: grid; }\n")
        write(os.path.join(self.sprout, "css", "theme.css"), ".grid { gap: 1rem; }\n")
        self.manifest = {
            "name": "data-grid",
            "version": "1.0.0",
            "entry": "src/render.js",
            "scripts": ["src/helpers.js", "src/render.js"],
            "styles": ["css/base.css", "css/theme.css"],
            "output": "dist"
        }
        self.save_manifest()

    def save_manifest(self):
        write(os.path.join(self.sprout, "sprout.json"), json.dumps(self.manifest, indent=2) + "\n")

    def run_builder(self, *args):
        return subprocess.run(["sh", BUILDER, self.sprout] + list(args), capture_output=True, text=True)

    def test_build_assembles_ordered_js_and_css(self):
        result = self.run_builder()
        self.assertEqual(result.returncode, 0, result.stderr)
        js = read(os.path.join(self.sprout, "dist", "component.js"))
        css = read(os.path.join(self.sprout, "dist", "component.css"))
        self.assertLess(js.index("function sortRows"), js.index("function renderComponent"))
        self.assertIn("global.MyComponents.DataGrid = { render: renderComponent }", js)
        self.assertIn("function escapeHTML", js)
        self.assertLess(css.index("base.css"), css.index("theme.css"))
        self.assertIn("gap: 1rem", css)

    def test_build_is_deterministic(self):
        self.assertEqual(self.run_builder().returncode, 0)
        js_path = os.path.join(self.sprout, "dist", "component.js")
        css_path = os.path.join(self.sprout, "dist", "component.css")
        with open(js_path, "rb") as stream:
            first_js = stream.read()
        with open(css_path, "rb") as stream:
            first_css = stream.read()
        first = (first_js, first_css)
        self.assertEqual(self.run_builder().returncode, 0)
        with open(js_path, "rb") as stream:
            second_js = stream.read()
        with open(css_path, "rb") as stream:
            second_css = stream.read()
        second = (second_js, second_css)
        self.assertEqual(first, second)

    def test_check_validates_without_writing(self):
        result = self.run_builder("--check")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("Sprout valid: data-grid", result.stdout)
        self.assertFalse(os.path.exists(os.path.join(self.sprout, "dist")))

    def test_out_overrides_manifest_output(self):
        result = self.run_builder("--out", "release")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue(os.path.isfile(os.path.join(self.sprout, "release", "component.js")))
        self.assertFalse(os.path.exists(os.path.join(self.sprout, "dist")))

    def test_missing_entry_in_script_list_is_an_error(self):
        self.manifest["scripts"] = ["src/helpers.js"]
        self.save_manifest()
        result = self.run_builder("--check")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("must also appear in", result.stderr)

    def test_entry_must_declare_render_component(self):
        write(os.path.join(self.sprout, "src", "render.js"), "function draw(props) { return ''; }\n")
        result = self.run_builder("--check")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("must declare function renderComponent", result.stderr)

    def test_missing_source_is_an_error(self):
        self.manifest["scripts"] = ["src/missing.js", "src/render.js"]
        self.save_manifest()
        result = self.run_builder("--check")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("missing JavaScript file", result.stderr)

    def test_duplicate_sources_are_an_error(self):
        self.manifest["scripts"] = ["src/helpers.js", "src/helpers.js", "src/render.js"]
        self.save_manifest()
        result = self.run_builder("--check")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("listed twice", result.stderr)

    def test_es_modules_are_rejected_with_clear_message(self):
        write(os.path.join(self.sprout, "src", "helpers.js"), "export function sortRows(rows) { return rows; }\n")
        result = self.run_builder("--check")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("ES module import/export is not supported", result.stderr)

    def test_output_cannot_overwrite_a_source_file(self):
        write(os.path.join(self.sprout, "src", "component.js"), "// source file\n")
        self.manifest["scripts"].insert(1, "src/component.js")
        self.manifest["output"] = "src"
        self.save_manifest()
        result = self.run_builder()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("would overwrite a Sprout source file", result.stderr)

    def test_class_export_registers_public_class(self):
        write(os.path.join(self.sprout, "src", "axis.js"),
              "class Axis { constructor(options) { this.options = options; } }\n")
        write(os.path.join(self.sprout, "src", "render.js"),
              "class Chart { addAxis(axis) { this.axis = axis; return this; } }\n")
        self.manifest["scripts"] = ["src/axis.js", "src/render.js"]
        self.manifest["export"] = {"type": "class", "name": "Chart"}
        self.save_manifest()

        result = self.run_builder()
        self.assertEqual(result.returncode, 0, result.stderr)
        js = read(os.path.join(self.sprout, "dist", "component.js"))
        self.assertIn("class Axis", js)
        self.assertIn("class Chart", js)
        self.assertIn("global.MyComponents.DataGrid = Chart;", js)
        self.assertNotIn("global.MyComponents.Axis", js)

    def test_class_export_must_be_declared_in_entry(self):
        self.manifest["export"] = {"type": "class", "name": "Chart"}
        self.save_manifest()
        result = self.run_builder("--check")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("must declare class Chart", result.stderr)

    def test_explicit_function_export_is_supported(self):
        self.manifest["export"] = {"type": "function", "name": "renderComponent"}
        self.save_manifest()
        result = self.run_builder()
        self.assertEqual(result.returncode, 0, result.stderr)
        js = read(os.path.join(self.sprout, "dist", "component.js"))
        self.assertIn("global.MyComponents.DataGrid = { render: renderComponent };", js)

    def test_invalid_export_configuration_is_rejected(self):
        self.manifest["export"] = {"type": "instance", "name": "Chart"}
        self.save_manifest()
        result = self.run_builder("--check")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('export.type must be "function" or "class"', result.stderr)

    def test_empty_styles_are_allowed_and_emit_empty_css(self):
        self.manifest["styles"] = []
        self.save_manifest()
        result = self.run_builder()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(read(os.path.join(self.sprout, "dist", "component.css")), "")


if __name__ == "__main__":
    unittest.main()
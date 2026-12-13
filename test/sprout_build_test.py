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
            "exports": [{"type": "function", "name": "renderComponent"}],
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
        self.assertIn("global.Sprouts.DataGrid = { render: renderComponent }", js)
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

    def test_export_must_be_declared_in_a_script(self):
        write(os.path.join(self.sprout, "src", "render.js"), "function draw(props) { return ''; }\n")
        result = self.run_builder("--check")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("no listed script declares function renderComponent", result.stderr)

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

    def use_chart_classes(self, exports):
        write(os.path.join(self.sprout, "src", "axis.js"),
              "class ChartAxis { setTitle(t) { this.title = t; return this; } }\n"
              "class Hidden {}\n")
        write(os.path.join(self.sprout, "src", "render.js"),
              "class Chart { configureAxis(axis) { this.axis = axis; return this; } }\n")
        self.manifest["scripts"] = ["src/axis.js", "src/render.js"]
        self.manifest["exports"] = exports
        self.save_manifest()

    def test_multiple_class_exports_are_registered(self):
        self.use_chart_classes([{"name": "Chart"}, {"type": "class", "name": "ChartAxis"}])
        result = self.run_builder()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("Exports:    Chart, ChartAxis", result.stdout)
        js = read(os.path.join(self.sprout, "dist", "component.js"))
        self.assertIn("global.Sprouts.Chart = Chart;", js)
        self.assertIn("global.Sprouts.ChartAxis = ChartAxis;", js)
        self.assertNotIn("global.Sprouts.Hidden", js)
        self.assertNotIn("MyComponents", js)

    def test_as_renames_public_name(self):
        self.use_chart_classes([{"name": "Chart"}, {"name": "ChartAxis", "as": "Axis"}])
        self.assertEqual(self.run_builder().returncode, 0)
        js = read(os.path.join(self.sprout, "dist", "component.js"))
        self.assertIn("global.Sprouts.Axis = ChartAxis;", js)

    def test_missing_class_declaration_is_an_error(self):
        self.use_chart_classes([{"name": "Chart"}, {"name": "ChartLevel"}])
        result = self.run_builder("--check")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("no listed script declares class ChartLevel", result.stderr)

    def test_duplicate_public_name_is_an_error(self):
        self.use_chart_classes([{"name": "Chart"}, {"name": "ChartAxis", "as": "Chart"}])
        result = self.run_builder("--check")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("exported twice", result.stderr)

    def test_invalid_exports_are_rejected(self):
        cases = [
            (None, '"exports" must be a non-empty list'),
            ([], '"exports" must be a non-empty list'),
            ("Chart", '"exports" must be a non-empty list'),
            (["Chart"], "must be an object"),
            ([{"type": "instance", "name": "Chart"}], 'type must be "function" or "class"'),
            ([{"name": "not valid"}], "name must be a valid JavaScript identifier"),
            ([{"name": "Chart", "as": "1x"}], '"as" must be a valid JavaScript identifier'),
        ]
        for exports, message in cases:
            if exports is None:
                self.manifest.pop("exports", None)
            else:
                self.manifest["exports"] = exports
            self.save_manifest()
            result = self.run_builder("--check")
            self.assertNotEqual(result.returncode, 0, exports)
            self.assertIn(message, result.stderr)

    def test_registration_refuses_to_overwrite_existing_public_name(self):
        self.use_chart_classes([{"name": "Chart"}])
        self.assertEqual(self.run_builder().returncode, 0)
        js = read(os.path.join(self.sprout, "dist", "component.js"))
        self.assertIn('throw new Error("Sprouts.Chart is already defined")', js)

    def test_empty_styles_are_allowed_and_emit_empty_css(self):
        self.manifest["styles"] = []
        self.save_manifest()
        result = self.run_builder()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(read(os.path.join(self.sprout, "dist", "component.css")), "")


if __name__ == "__main__":
    unittest.main()
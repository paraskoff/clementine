#!/usr/bin/env python3
"""Build a multi-file Clementine Sprout into one JavaScript and one CSS file.

Usage:
  ./sprout-build.sh <sprout-dir> [--out DIR] [--check]

A Sprout directory contains sprout.json. JavaScript files are concatenated in manifest order inside a private IIFE.
The manifest can register either the legacy render function or a public class
as MyComponents.<Name>. CSS files are concatenated in order.
Python 3.7+, standard library only.
"""
import argparse
import json
import os
import re
import sys


class BuildError(Exception):
    pass


def read_text(path):
    try:
        with open(path, "rb") as stream:
            return stream.read().decode("utf-8", "surrogateescape")
    except OSError as error:
        raise BuildError("cannot read %s: %s" % (path, error))


def write_text(path, value):
    parent = os.path.dirname(path)
    if parent and not os.path.isdir(parent):
        os.makedirs(parent)
    with open(path, "wb") as stream:
        stream.write(value.encode("utf-8", "surrogateescape"))


def with_newline(value):
    if not value:
        return "\n"
    return value if value.endswith("\n") else value + "\n"


def namespace_for(name):
    return "".join(part[:1].upper() + part[1:] for part in name.split("-"))


def file_list(manifest, key, default=None, required=False):
    value = manifest.get(key, default)
    if value is None:
        if required:
            raise BuildError('sprout.json: "%s" is required' % key)
        return []
    if not isinstance(value, list):
        raise BuildError('sprout.json: "%s" must be a list of file paths' % key)
    if required and not value:
        raise BuildError('sprout.json: "%s" must not be empty' % key)
    result = []
    seen = set()
    for item in value:
        if not isinstance(item, str) or not item.strip():
            raise BuildError('sprout.json: every "%s" item must be a non-empty path' % key)
        normalized = os.path.normpath(item)
        if normalized in seen:
            raise BuildError('sprout.json: file listed twice in "%s": %s' % (key, item))
        seen.add(normalized)
        result.append(normalized)
    return result


class Sprout:
    def __init__(self, directory):
        self.directory = os.path.abspath(directory)
        if not os.path.isdir(self.directory):
            raise BuildError("not a Sprout directory: %s" % directory)
        self.manifest_path = os.path.join(self.directory, "sprout.json")
        if not os.path.isfile(self.manifest_path):
            raise BuildError("missing sprout.json in %s" % self.directory)
        try:
            self.manifest = json.loads(read_text(self.manifest_path))
        except (ValueError, UnicodeError) as error:
            raise BuildError("invalid sprout.json: %s" % error)
        if not isinstance(self.manifest, dict):
            raise BuildError("sprout.json must contain a JSON object")

        self.name = self.manifest.get("name")
        if not isinstance(self.name, str) or not re.match(r"^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$", self.name):
            raise BuildError('sprout.json: "name" must be a kebab-case name (for example "data-grid")')
        self.namespace = namespace_for(self.name)
        self.entry = self.manifest.get("entry")
        if not isinstance(self.entry, str) or not self.entry.strip():
            raise BuildError('sprout.json: "entry" must name the JavaScript entry file')
        self.scripts = file_list(self.manifest, "scripts", required=True)
        self.styles = file_list(self.manifest, "styles", default=["component.css"] if os.path.isfile(os.path.join(self.directory, "component.css")) else [])
        self.entry = os.path.normpath(self.entry)
        if self.entry not in self.scripts:
            raise BuildError('sprout.json: entry "%s" must also appear in "scripts"' % self.entry)

        self.export = self._read_export()

        output = self.manifest.get("output", "dist")
        if not isinstance(output, str) or not output.strip():
            raise BuildError('sprout.json: "output" must be a non-empty directory path')
        self.output = output
        self.script_paths = self._resolve_files(self.scripts, "JavaScript")
        self.style_paths = self._resolve_files(self.styles, "CSS")
        self.entry_path = os.path.join(self.directory, self.entry)

    def _read_export(self):
        # Backward compatibility: omitted export means the original
        # renderComponent(props) function contract.
        value = self.manifest.get("export")
        if value is None:
            return {"type": "function", "name": "renderComponent"}

        if not isinstance(value, dict):
            raise BuildError('sprout.json: "export" must be an object')
        export_type = value.get("type")
        export_name = value.get("name")
        if export_type not in ("function", "class"):
            raise BuildError('sprout.json: export.type must be "function" or "class"')
        if not isinstance(export_name, str) or not re.match(r"^[A-Za-z_$][A-Za-z0-9_$]*$", export_name):
            raise BuildError('sprout.json: export.name must be a valid JavaScript identifier')
        return {"type": export_type, "name": export_name}

    def _resolve_files(self, paths, kind):
        result = []
        for relative in paths:
            path = os.path.abspath(os.path.join(self.directory, relative))
            if not os.path.isfile(path):
                raise BuildError("missing %s file: %s" % (kind, relative))
            result.append(path)
        return result

    def javascript(self):
        sources = [(relative, read_text(path)) for relative, path in zip(self.scripts, self.script_paths)]
        for relative, source in sources:
            if re.search(r"(?m)^\s*(?:import\s|export\s)", source):
                raise BuildError("ES module import/export is not supported; list ordinary scripts in dependency order")

        export_type = self.export["type"]
        export_name = self.export["name"]
        entry_source = dict((relative, source) for relative, source in sources)[self.entry]

        if export_type == "function":
            declaration = r"\bfunction\s+" + re.escape(export_name) + r"\s*\("
            if not re.search(declaration, entry_source):
                raise BuildError('entry file "%s" must declare function %s(...)' % (self.entry, export_name))
            registration = '  global.MyComponents.%s = { render: %s };\n' % (self.namespace, export_name)
            validation = (
                '  if (typeof %s !== "function") {\n'
                '    throw new Error("Sprout %s must define function %s(...)");\n'
                '  }\n\n' % (export_name, self.name, export_name)
            )
        else:
            declaration = r"\bclass\s+" + re.escape(export_name) + r"\b"
            if not re.search(declaration, entry_source):
                raise BuildError('entry file "%s" must declare class %s' % (self.entry, export_name))
            registration = '  global.MyComponents.%s = %s;\n' % (self.namespace, export_name)
            validation = (
                '  if (typeof %s !== "function") {\n'
                '    throw new Error("Sprout %s must define class %s");\n'
                '  }\n\n' % (export_name, self.name, export_name)
            )

        parts = [
            "(function (global) {\n",
            '  "use strict";\n\n',
            '  // Shared helper provided by the Sprout runtime wrapper.\n',
            '  function escapeHTML(value) {\n',
            '    return String(value == null ? "" : value)\n',
            '      .replace(/&/g, "&amp;")\n',
            '      .replace(/</g, "&lt;")\n',
            '      .replace(/>/g, "&gt;")\n',
            '      .replace(/"/g, "&quot;")\n',
            '      .replace(/\x27/g, "&#39;");\n',
            '  }\n\n'
        ]
        for relative, source in sources:
            parts.append("  // --- %s ---\n" % relative.replace("\\", "/"))
            source = with_newline(source)
            parts.append("".join("  " + line if line.strip() else line for line in source.splitlines(True)))
            parts.append("\n")

        parts.extend([
            validation,
            '  global.MyComponents = global.MyComponents || {};\n',
            registration,
            '})(window);\n'
        ])
        return "".join(parts)

    def css(self):
        parts = []
        for relative, path in zip(self.styles, self.style_paths):
            parts.append("/* --- %s --- */\n" % relative.replace("*/", "* /"))
            parts.append(with_newline(read_text(path)))
            parts.append("\n")
        return "".join(parts)


def parse_args(argv):
    parser = argparse.ArgumentParser(
        prog="sprout-build.sh",
        description="Assemble a multi-file Sprout into component.js and component.css.")
    parser.add_argument("sprout", help="Sprout directory containing sprout.json")
    parser.add_argument("--out", metavar="DIR", help="output directory (default: sprout's output setting, or dist)")
    parser.add_argument("--check", action="store_true", help="validate the manifest and sources without writing files")
    return parser.parse_args(argv)


def run(options):
    sprout = Sprout(options.sprout)
    javascript = sprout.javascript()
    css = sprout.css()
    if options.check:
        print("Sprout valid: %s" % sprout.name)
        print("  JavaScript: %d file(s)" % len(sprout.scripts))
        print("  Export:     %s %s" % (sprout.export["type"], sprout.export["name"]))
        print("  CSS:        %d file(s)" % len(sprout.styles))
        return

    output = options.out or sprout.output
    output_dir = os.path.abspath(os.path.join(sprout.directory, output))
    js_path = os.path.abspath(os.path.join(output_dir, "component.js"))
    css_path = os.path.abspath(os.path.join(output_dir, "component.css"))
    source_paths = set(sprout.script_paths + sprout.style_paths + [sprout.manifest_path])
    if js_path in source_paths or css_path in source_paths:
        raise BuildError("output would overwrite a Sprout source file; choose another --out directory")
    write_text(js_path, javascript)
    write_text(css_path, css)
    print("Building sprout: %s" % sprout.name)
    print("  JavaScript: %d file(s)" % len(sprout.scripts))
    print("  Export:     %s %s" % (sprout.export["type"], sprout.export["name"]))
    print("  CSS:        %d file(s)" % len(sprout.styles))
    print("Build successful!")
    print("  %s" % os.path.relpath(js_path, os.getcwd()))
    print("  %s" % os.path.relpath(css_path, os.getcwd()))


def main(argv):
    if sys.version_info < (3, 7):
        print("sprout-build: Python 3.7 or newer is required", file=sys.stderr)
        return 69
    try:
        run(parse_args(argv))
    except BuildError as error:
        print("sprout-build: %s" % error, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
#!/usr/bin/env python3
"""Build a multi-file Clementine Sprout into one JavaScript and one CSS file.

Usage:
  ./sprout-build.sh <sprout-dir> [--out DIR] [--check]

A Sprout directory contains sprout.json. JavaScript files are concatenated in manifest order inside a private IIFE.
The manifest's "exports" list registers any number of public classes (or
render functions) on the global Sprouts namespace. CSS files are concatenated
in order.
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
        self.scripts = file_list(self.manifest, "scripts", required=True)
        self.styles = file_list(self.manifest, "styles", default=["component.css"] if os.path.isfile(os.path.join(self.directory, "component.css")) else [])
        self.exports = self._read_exports()

        output = self.manifest.get("output", "dist")
        if not isinstance(output, str) or not output.strip():
            raise BuildError('sprout.json: "output" must be a non-empty directory path')
        self.output = output
        self.script_paths = self._resolve_files(self.scripts, "JavaScript")
        self.style_paths = self._resolve_files(self.styles, "CSS")

    def _read_exports(self):
        value = self.manifest.get("exports")
        if not isinstance(value, list) or not value:
            raise BuildError('sprout.json: "exports" must be a non-empty list')
        identifier = r"^[A-Za-z_$][A-Za-z0-9_$]*$"
        result = []
        public = set()
        for item in value:
            if not isinstance(item, dict):
                raise BuildError('sprout.json: every "exports" item must be an object')
            kind = item.get("type", "class")
            name = item.get("name")
            if kind not in ("function", "class"):
                raise BuildError('sprout.json: exports type must be "function" or "class"')
            if not isinstance(name, str) or not re.match(identifier, name):
                raise BuildError("sprout.json: exports name must be a valid JavaScript identifier")
            public_name = item.get("as", self.namespace if kind == "function" else name)
            if not isinstance(public_name, str) or not re.match(identifier, public_name):
                raise BuildError('sprout.json: exports "as" must be a valid JavaScript identifier')
            if public_name in public:
                raise BuildError("sprout.json: public name exported twice: %s" % public_name)
            public.add(public_name)
            result.append({"type": kind, "name": name, "as": public_name})
        return result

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

        guards = []
        registrations = []
        for item in self.exports:
            kind, name, public_name = item["type"], item["name"], item["as"]
            if kind == "function":
                declaration = r"\bfunction\s+" + re.escape(name) + r"\s*\("
                value = "{ render: %s }" % name
            else:
                declaration = r"\bclass\s+" + re.escape(name) + r"\b"
                value = name
            if not any(re.search(declaration, source) for _, source in sources):
                raise BuildError("no listed script declares %s %s" % (kind, name))
            guards.append(
                '  if (typeof %s !== "function") {\n'
                '    throw new Error("Sprout %s must define %s %s");\n'
                '  }\n' % (name, self.name, kind, name)
            )
            registrations.append(
                '  if (global.Sprouts.%s) {\n'
                '    throw new Error("Sprouts.%s is already defined");\n'
                '  }\n'
                '  global.Sprouts.%s = %s;\n' % (public_name, public_name, public_name, value)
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
            "".join(guards),
            "\n",
            '  global.Sprouts = global.Sprouts || {};\n',
            "".join(registrations),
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
        print("  Exports:    %s" % ", ".join(item["as"] for item in sprout.exports))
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
    print("  Exports:    %s" % ", ".join(item["as"] for item in sprout.exports))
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
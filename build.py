#!/usr/bin/env python3
"""build.py - assemble a Clementine app into ONE standalone HTML file.

  ./build.sh <app-dir> [options]      build out/<id>.html
  ./build.sh --lib                    (re)generate dist/clementine.css and dist/clementine.js
  ./build.sh --kitchen-sink           (re)generate docs/kitchen-sink.html

(build.sh is a thin wrapper around this file. Python 3, standard library only.)

An app dir contains: app.js, body.html, [app.css], [manifest.json], [icon.png], [tests/*.test.js].
manifest.json may list the files an app is made of, in order. Every list is optional:
  "scripts": ["js/helpers.js", "js/meter.js", "app.js"]    (default: ["app.js"])
  "styles":  ["app.css"]                                    (default: ["app.css"] if it exists)
  "body":    ["body.html"]                                  (default: ["body.html"])
In body HTML, <img src="inline:../../blossoms/x-web.png"> (and in CSS, url(inline:...)) is replaced by a data: URI of that
file (png, jpg, webp, gif, svg), so the page stays a single file.
Paths are relative to the app directory and may point outside it (for example "../shared/shared.js").
An app can offer several languages with an "i18n" block (see "Localization" in docs/DEVELOPER_GUIDE.md):
  "i18n": { "defaultLocale": "en", "locales": ["bg", "de"], "dir": "locales" }
  locales/<id>.json holds the app's text for each language; the default language is always bundled.

Options:
  --out DIR            output directory (default: out)
  --palette NAME       default colour palette (default: manifest "palette" or "clementine")
  --palettes a,b,c     only bundle these palettes (default: all; "clementine" is always included)
  --only-sync a,b|none only bundle these sync adapters: gsheets,github,gist (default: all)
  --locales a,b        languages to bundle besides the default one (default: manifest "i18n.locales"); needs an "i18n" block
  --lenient            a language that lacks some of the default language's keys is a warning, not an error
  --allow-partial-framework
                       bundle a language even if Clementine itself has no translation for it (its own text stays English)
  --shake              leave out framework modules this app does not use (dates, sync, forms); prints what was dropped
  --min                also write out/<id>.min.html (minified: comments, blank lines and indentation removed)
  --zip                also write out/<id>.zip (index.html + manifest.json + icon) for Crate; index.html is the
                       minified build, so --zip implies --min
  --tests              also write out/<id>.test.html (the app plus Sour and tests/*.test.js)
  -h, --help           show this help

Output is deterministic: the same sources always give the same bytes.

Every built file carries the Clementine version (core/VERSION) and a build id: the POSIX cksum of the framework's CSS and JS as
bundled. It changes with the framework or with --palettes, --only-sync and --shake, but not with your app.
"""
import sys

if sys.version_info < (3, 7):   # say it plainly instead of failing with a traceback
    sys.exit("build: Python 3.7 or newer is needed (this is %d.%d)" % sys.version_info[:2])

import base64
import json
import os
import re
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
CORE = os.path.join(HERE, "core")


class BuildError(Exception):
    pass


def die(msg):
    raise BuildError(msg)


# ------------------------------------------------------------------ small helpers
def read_text(path):
    """Read a file as text without changing any byte (so \\r and odd bytes survive a round trip)."""
    with open(path, "rb") as f:
        return f.read().decode("utf-8", "surrogateescape")


def write_text(path, text):
    with open(path, "wb") as f:
        f.write(text.encode("utf-8", "surrogateescape"))


def with_newline(text):
    """Every file ends in a newline when it is joined to another: the same record rule awk uses."""
    return text if text == "" or text.endswith("\n") else text + "\n"


def cat_files(paths):
    """Each file followed by one newline (the old shell helper)."""
    return "".join(read_text(p) + "\n" for p in paths)


def in_list(needle, csv):
    return needle in csv.split(",")


def html_escape(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


def js_escape(s):
    return s.replace("\\", "\\\\").replace('"', '\\"').replace("</", "<\\/")


def js_json(value):
    """JSON that is safe inside a <script> element and valid in any JavaScript engine."""
    text = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    return text.replace("</", "<\\/").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")


def test_file_scripts(app_dir, test_files):
    """One <script> per test file, each after a tiny script that tells Sour the file's name, so a file that does
    not load is reported by name (and line) instead of silently registering no tests."""
    out = []
    for path in test_files:
        text = read_text(path)
        rel = os.path.relpath(path, app_dir).replace(os.sep, "/")
        check_no_script_end(text, rel)
        name = json.dumps(rel).replace("</", "<\\/")
        out.append("<script>Sour.file(%s, 0)</script>\n<script data-test-file=%s>\n%s\n</script>\n" % (name, name, text))
    return "".join(out)


def number_test_markers(page_text):
    """Fill in the second argument of each Sour.file(name, 0): the number of page lines above the file's first line
    (the marker line, the <script> line, then the file), so Sour can turn a page line into a file line."""
    lines = page_text.split("\n")
    for i, line in enumerate(lines):
        if line.startswith("<script>Sour.file(") and line.endswith(", 0)</script>"):
            lines[i] = line[:-len(", 0)</script>")] + ", %d)</script>" % (i + 2)
    return "\n".join(lines)


def check_no_script_end(text, what):
    if "</script" in text:
        die("%s contains a literal </script sequence (write <\\/script instead)" % what)


# POSIX cksum (CRC-32 with polynomial 0x04C11DB7, then the length): the build id has always been its first number.
def _crc_table():
    table = []
    for i in range(256):
        c = i << 24
        for _ in range(8):
            c = ((c << 1) ^ 0x04C11DB7) & 0xFFFFFFFF if c & 0x80000000 else (c << 1) & 0xFFFFFFFF
        table.append(c)
    return table


_CRC = _crc_table()


def cksum(data):
    crc = 0
    for b in data:
        crc = ((crc << 8) & 0xFFFFFFFF) ^ _CRC[((crc >> 24) ^ b) & 0xFF]
    n = len(data)
    while n:
        crc = ((crc << 8) & 0xFFFFFFFF) ^ _CRC[((crc >> 24) ^ (n & 0xFF)) & 0xFF]
        n >>= 8
    return (~crc) & 0xFFFFFFFF


# ------------------------------------------------------------------ minifiers
# Deliberately conservative: they never change what the code means. They work on whole lines, like the awk
# programs they replace, and give exactly the same output.
def records(text):
    """The lines of a text the way awk sees them (a missing final newline does not make an extra empty line)."""
    lines = text.split("\n")
    if lines and lines[-1] == "":
        lines.pop()
    return lines


def min_css(text):
    s = "".join(line + "\n" for line in records(text))
    while True:
        i = s.find("/*")
        if i < 0:
            break
        j = s[i + 2:].find("*/")
        if j < 0:
            break
        s = s[:i] + s[i + j + 4:]
    s = re.sub(r"[ \t\r\n]+", " ", s)
    s = re.sub(r" ?\{ ?", "{", s)
    s = re.sub(r" ?\} ?", "}", s)
    s = re.sub(r" ?; ?", ";", s)
    s = s.replace(": ", ":").replace(", ", ",")
    s = s.replace(";}", "}")
    s = re.sub(r"^ ", "", s)
    s = re.sub(r" $", "", s)
    return s + "\n"


def min_js(text):
    out = []
    inblock = False
    for line in records(text):
        if inblock:
            if "*/" in line:
                inblock = False
            continue
        if re.match(r"[ \t]*//", line):
            continue
        if re.match(r"[ \t]*/\*", line):
            if "*/" not in line:
                inblock = True
            continue
        line = re.sub(r"^[ \t]+", "", line)
        line = re.sub(r"[ \t\r]+$", "", line)
        if line != "":
            out.append(line)
    return "".join(line + "\n" for line in out)


def min_html(text):
    out = []
    inc = False
    for line in records(text):
        if inc:
            if "-->" in line:
                inc = False
                line = line[line.rfind("-->") + 3:]   # the comment ends at the last "-->" of the line
            else:
                continue
        while True:
            i = line.find("<!--")
            if i < 0:
                break
            j = line[i:].find("-->")
            if j >= 0:
                line = line[:i] + line[i + j + 3:]
            else:
                line = line[:i]
                inc = True
                break
        line = re.sub(r"^[ \t]+", "", line)
        line = re.sub(r"[ \t\r]+$", "", line)
        if line != "":
            out.append(line)
    return "".join(line + "\n" for line in out)


# ------------------------------------------------------------------ the page template
def splice(template_path, replacements):
    """Replace each template line that is exactly a marker by the text it maps to."""
    out = []
    for line in records(read_text(template_path)):
        if line in replacements:
            out.append("".join(l + "\n" for l in records(replacements[line])))
        else:
            out.append(line + "\n")
    return "".join(out)


# ------------------------------------------------------------------ options
class Options:
    def __init__(self):
        self.out = os.path.join(HERE, "out")
        self.app = ""
        self.palette = ""
        self.palettes = ""
        self.only_sync = ""
        self.zip = False
        self.tests = False
        self.lib = False
        self.kitchen = False
        self.shake = False
        self.min = False
        self.locales = None
        self.lenient = False
        self.partial = False


def usage():
    return __doc__.split("\n", 1)[1].strip("\n")


def parse_args(argv):
    o = Options()
    i = 0

    def value(name):
        nonlocal i
        i += 1
        if i >= len(argv):
            die("%s needs a value" % name)
        return argv[i]

    while i < len(argv):
        a = argv[i]
        if a == "--out":
            v = value(a)
            o.out = v if os.path.isabs(v) else os.path.join(os.getcwd(), v)
        elif a in ("--palette", "--theme"):
            o.palette = value(a)
        elif a == "--palettes":
            o.palettes = value(a)
        elif a == "--only-sync":
            o.only_sync = value(a)
        elif a.startswith("--only-sync="):
            o.only_sync = a[len("--only-sync="):]
        elif a.startswith("--palettes="):
            o.palettes = a[len("--palettes="):]
        elif a.startswith("--palette="):
            o.palette = a[len("--palette="):]
        elif a == "--locales":
            o.locales = value(a)
        elif a.startswith("--locales="):
            o.locales = a[len("--locales="):]
        elif a == "--lenient":
            o.lenient = True
        elif a == "--allow-partial-framework":
            o.partial = True
        elif a == "--zip":
            o.zip = True
        elif a == "--shake":
            o.shake = True
        elif a == "--min":
            o.min = True
        elif a == "--tests":
            o.tests = True
        elif a == "--lib":
            o.lib = True
        elif a == "--kitchen-sink":
            o.kitchen = True
        elif a in ("-h", "--help"):
            print(usage())
            sys.exit(0)
        elif a.startswith("-"):
            die("unknown option: %s" % a)
        else:
            if o.app:
                die("only one app directory can be given")
            o.app = a
        i += 1
    if o.zip:
        o.min = True  # the Crate zip always carries the minified build
    return o


MIME_TYPES = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
              ".gif": "image/gif", ".svg": "image/svg+xml"}
INLINE_REF = re.compile(r'\b(src|href)="inline:([^"]+)"|\burl\(\s*(["\']?)inline:([^)"\']+)\3\s*\)')


def inline_images(text, base_dir, what):
    """Replace src="inline:PATH" (and href=) in body HTML, and url(inline:PATH) in CSS, by a data: URI of the image, so the
    page stays one file. PATH is relative to the file that holds it and may leave the app folder; png, jpg, webp, gif and
    svg are known."""
    def swap(m):
        ref = m.group(2) or m.group(4)
        path = os.path.normpath(os.path.join(base_dir, ref))
        mime = MIME_TYPES.get(os.path.splitext(path)[1].lower())
        if mime is None:
            die('%s: cannot inline "%s" (known image types: %s)' % (what, ref, ", ".join(sorted(MIME_TYPES))))
        if not os.path.isfile(path):
            die('%s: cannot inline "%s": no such file' % (what, ref))
        with open(path, "rb") as f:
            data = base64.b64encode(f.read()).decode("ascii")
        uri = "data:%s;base64,%s" % (mime, data)
        return '%s="%s"' % (m.group(1), uri) if m.group(1) else 'url("%s")' % uri
    return INLINE_REF.sub(swap, text)


# ------------------------------------------------------------------ the app
class App:
    """An app directory: its manifest and the ordered lists of files it is made of."""

    def __init__(self, path):
        if not os.path.isdir(path):
            die("no such app directory: %s" % path)
        self.dir = os.path.abspath(path)
        self.manifest_path = os.path.join(self.dir, "manifest.json")
        self.manifest = {}
        if os.path.isfile(self.manifest_path):
            try:
                self.manifest = json.loads(read_text(self.manifest_path))
            except ValueError as e:
                die("%s is not valid JSON: %s" % (self.manifest_path, e))
            if not isinstance(self.manifest, dict):
                die("%s must hold a JSON object" % self.manifest_path)
        self.scripts = self._files("scripts", ["app.js"], required=True)
        self.styles = self._files("styles", ["app.css"], required=False)
        self.body = self._files("body", ["body.html"], required=True)

    def _files(self, key, default, required):
        listed = self.manifest.get(key)
        if listed is None:
            names = [n for n in default if required or os.path.isfile(os.path.join(self.dir, n))]
            explicit = False
        else:
            if not isinstance(listed, list) or not all(isinstance(n, str) and n for n in listed):
                die('manifest.json: "%s" must be a list of file names' % key)
            names = listed
            explicit = True
        paths = []
        for n in names:
            p = os.path.normpath(os.path.join(self.dir, n))
            if not os.path.isfile(p):
                if explicit:
                    die('manifest.json lists a missing file in "%s": %s' % (key, n))
                die("%s is missing" % p)
            if p in paths:
                die('manifest.json lists %s twice in "%s"' % (n, key))
            paths.append(p)
        if required and not paths:
            die('manifest.json: "%s" is empty' % key)
        return paths

    def get(self, key):
        v = self.manifest.get(key)
        return v if isinstance(v, str) else ""

    def label(self, path):
        """A short name for messages: relative to the app directory."""
        return os.path.relpath(path, self.dir)

    def text(self, paths):
        return "".join(with_newline(read_text(p)) for p in paths)

    def body_text(self, minify=False):
        """The body files joined, with src="inline:..." images turned into data: URIs."""
        parts = []
        for p in self.body:
            text = inline_images(read_text(p), os.path.dirname(p), self.label(p))
            parts.append(min_html(text) if minify else with_newline(text))
        return "".join(parts)

    def style_text(self, minify=False):
        """The style files joined, with url(inline:...) images turned into data: URIs."""
        parts = []
        for p in self.styles:
            text = inline_images(read_text(p), os.path.dirname(p), self.label(p))
            parts.append(min_css(text) if minify else with_newline(text))
        return "".join(parts)


# ------------------------------------------------------------------ the framework
class Framework:
    def __init__(self, opts, skip):
        order = os.path.join(CORE, "order.txt")
        if not os.path.isfile(order):
            die("missing %s" % order)
        css, js = [], []
        for line in read_text(order).split("\n"):
            if line == "" or line.startswith("#"):
                continue
            if line in skip:
                continue
            if not os.path.isfile(os.path.join(CORE, line)):
                die("order.txt lists a missing file: core/%s" % line)
            p = os.path.join(CORE, line)
            if line.startswith("themes/") and line.endswith(".css"):
                name = line[len("themes/"):-len(".css")]
                if opts.palettes and name != "clementine" and not in_list(name, opts.palettes):
                    continue
                css.append(p)
            elif line.endswith(".css"):
                css.append(p)
            elif line.startswith("data/sync-") and line.endswith(".js"):
                name = line[len("data/sync-"):-len(".js")]
                if opts.only_sync and not in_list(name, opts.only_sync):
                    continue
                js.append(p)
            elif line.endswith(".js"):
                js.append(p)
            else:
                die("order.txt: unsupported file type: %s" % line)
        if opts.palettes:
            for p in opts.palettes.split(","):
                if p and not os.path.isfile(os.path.join(CORE, "themes", p + ".css")):
                    die("unknown palette: %s (see core/themes/)" % p)
        if opts.only_sync and opts.only_sync != "none":
            for p in opts.only_sync.split(","):
                if p and not os.path.isfile(os.path.join(CORE, "data", "sync-" + p + ".js")):
                    die("unknown sync adapter: %s (gsheets, github, gist)" % p)
        self.css = cat_files(css)
        names = "".join('"%s",' % os.path.basename(p)[:-4] for p in css if os.path.dirname(p) == os.path.join(CORE, "themes"))
        self.js = cat_files(js) + (
            "/* generated by build.sh: palettes bundled in this build */\n"
            "window.Clementine.paletteNames = [%s];\n" % names.rstrip(",")) + (
            "/* generated by build.sh: Clementine's own text in English (core/locales/en.json); other languages come with the app */\n"
            "window.Clementine.frameworkMessages = %s;\n" % js_json(load_locale_file(os.path.join(CORE, "locales", "en.json"), "core/locales/en.json")["messages"]))
        check_no_script_end(self.js, "the framework JavaScript")
        self.build_id = str(cksum((self.css + self.js).encode("utf-8", "surrogateescape")))


def shake_detect(app):
    """Which order.txt entries can this app do without? Returns (skip list, dropped names)."""
    skip, dropped = [], []
    text = app.text(app.scripts) + app.text(app.body)
    lines = text.split("\n")
    if "dates" not in text:
        skip.append("lib/dates.js")
        dropped.append("dates")
    scripts = app.text(app.scripts).split("\n")
    sync_off = any(re.search(r"sync:[ \t\r\f\v]*false", l) for l in scripts)
    sync_used = any(re.search(r"(Clementine|app|C)\.sync|sync\.(register|providers|create|merge)", l) for l in lines)
    if sync_off and not sync_used:
        for l in read_text(os.path.join(CORE, "order.txt")).split("\n"):
            if l.startswith("data/sync") and l.endswith(".js"):
                skip.append(l)
        dropped.append("sync")
        if "forms" not in text:
            skip.append("ui/forms.js")
            dropped.append("forms")
    return skip, dropped


# ------------------------------------------------------------------ languages
PLURAL_FORMS = ("zero", "one", "two", "few", "many", "other")
LOCALE_ID = re.compile(r"[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*")


def load_locale_file(path, what):
    """A locale file: {"meta": {"label", "direction"}, "messages": {"key": "text" or {"one": "text", "other": "text"}}}.
    Returns {"meta", "messages"}."""
    if not os.path.isfile(path):
        die("%s is missing" % what)
    try:
        data = json.loads(read_text(path))
    except ValueError as e:
        die("%s is not valid JSON: %s" % (what, e))
    if not isinstance(data, dict) or not isinstance(data.get("messages"), dict):
        die('%s must be an object with a "messages" object' % what)
    for k, v in data["messages"].items():
        if isinstance(v, dict):   # plural forms: {"one": "...", "other": "..."} and exact numbers like "=0"
            for form, text in v.items():
                if not (form in PLURAL_FORMS or re.fullmatch(r"=\d+", form)) or not isinstance(text, str):
                    die('%s: "%s" has plural forms; each must be text named one of %s or "=<number>" (got "%s")'
                        % (what, k, ", ".join(PLURAL_FORMS), form))
            if "other" not in v:
                die('%s: the plural forms of "%s" need an "other" entry' % (what, k))
        elif not isinstance(v, str):
            die('%s: the text for "%s" must be a string or an object of plural forms' % (what, k))
    meta = data.get("meta", {})
    if not isinstance(meta, dict):
        die('%s: "meta" must be an object' % what)
    if "label" in meta and not isinstance(meta["label"], str):
        die('%s: "meta.label" must be a string' % what)
    if meta.get("direction", "ltr") not in ("ltr", "rtl"):
        die('%s: "meta.direction" must be "ltr" or "rtl"' % what)
    return {"meta": meta, "messages": data["messages"]}


def warn(msg):
    print("build: warning: %s" % msg, file=sys.stderr)


def load_i18n(app, opts):
    """The translations to bundle, or None when the app has no "i18n" block (it then builds as a plain one-language app).

    The default language is always bundled; --locales / manifest "i18n.locales" add more. The app's own text comes from
    <app>/locales/<id>.json, Clementine's own text from core/locales/<id>.json (English is part of the framework itself)."""
    block = app.manifest.get("i18n")
    if block is None:
        if opts.locales is not None:
            die('--locales needs an "i18n" block in %s' % app.manifest_path)
        return None
    if not isinstance(block, dict):
        die('manifest.json: "i18n" must be an object')
    default = block.get("defaultLocale", "en")
    extra = block.get("locales", [])
    if not isinstance(default, str) or not isinstance(extra, list) or not all(isinstance(x, str) for x in extra):
        die('manifest.json: "i18n" needs "defaultLocale" (text) and "locales" (a list of text)')
    folder = block.get("dir", "locales")
    if not isinstance(folder, str) or not folder:
        die('manifest.json: "i18n.dir" must be a folder name')
    if opts.locales is not None:
        extra = [x for x in opts.locales.split(",") if x]
    wanted = []
    for loc in [default] + extra:
        if not LOCALE_ID.fullmatch(loc):
            die("'%s' is not a valid language id (use BCP 47 codes such as en, bg, pt-BR)" % loc)
        if loc not in wanted:
            wanted.append(loc)

    app_dir = os.path.normpath(os.path.join(app.dir, folder))
    files = {}
    for loc in wanted:
        files[loc] = load_locale_file(os.path.join(app_dir, loc + ".json"), "%s/%s.json" % (shown(app_dir), loc))

    # every language must say the same things as the default one (framework "cl." overrides are optional)
    own = lambda msgs: set(k for k in msgs if not k.startswith("cl."))
    base_keys = own(files[default]["messages"])
    problems = []
    for loc in wanted[1:]:
        keys = own(files[loc]["messages"])
        for k in sorted(base_keys - keys):
            problems.append("%s.json lacks \"%s\" (present in %s.json)" % (loc, k, default))
        for k in sorted(keys - base_keys):
            problems.append("%s.json has \"%s\", which %s.json does not" % (loc, k, default))
    if problems:
        if not opts.lenient:
            die("languages differ (use --lenient to allow missing keys):\n  " + "\n  ".join(problems))
        for p in problems:
            warn(p)

    english = load_locale_file(os.path.join(CORE, "locales", "en.json"), "core/locales/en.json")["messages"]
    framework, meta = {}, {}
    for loc in wanted:
        for k in files[loc]["messages"]:
            if k.startswith("cl.") and k not in english:
                warn('%s.json overrides "%s", which Clementine does not have' % (loc, k))
        if loc != "en":
            path = os.path.join(CORE, "locales", loc + ".json")
            if not os.path.isfile(path):
                if not opts.partial:
                    die("Clementine has no translation for '%s' (core/locales/%s.json); add one or use --allow-partial-framework "
                        "to keep its own text in English" % (loc, loc))
                warn("Clementine's own text stays English for '%s'" % loc)
            else:
                fw = load_locale_file(path, "core/locales/%s.json" % loc)
                missing = sorted(set(english) - set(fw["messages"]))
                if missing:
                    warn("core/locales/%s.json lacks %d key(s), e.g. %s (English is used for those)" % (loc, len(missing), missing[0]))
                framework[loc] = fw["messages"]
        m = dict(files[loc]["meta"])
        m.setdefault("label", loc)
        m.setdefault("direction", "ltr")
        meta[loc] = {"label": m["label"], "direction": m["direction"]}
    return {"default": default, "available": wanted, "meta": meta,
            "app": dict((loc, files[loc]["messages"]) for loc in wanted), "framework": framework}


# ------------------------------------------------------------------ the build
def build_file(app_id, name, version, build_id, palette, test, locales=None):
    text = ('window.__CLEMENTINE_BUILD__ = {"id":"%s","name":"%s","version":"%s","build":"%s","palette":"%s","test":%s};\n'
            % (app_id, js_escape(name), version, build_id, palette, "true" if test else "false"))
    if locales is not None:   # only apps with an "i18n" block carry translations
        text += "window.__CLEMENTINE_LOCALES__ = %s;\n" % js_json(locales)
    return text


def shown(path):
    """A path the way the messages show it: relative to the current directory when it is inside it."""
    prefix = os.getcwd() + os.sep
    return path[len(prefix):] if path.startswith(prefix) else path


def run(opts):
    version = read_text(os.path.join(CORE, "VERSION")).replace(" ", "").replace("\n", "").replace("\r", "")
    if not (opts.lib or opts.kitchen or opts.app):
        print(usage(), file=sys.stderr)
        sys.exit(64)

    if opts.lib:
        fw = Framework(opts, [])
        os.makedirs(os.path.join(HERE, "dist"), exist_ok=True)
        stamp = "/* Clementine %s (build %s) */\n" % (version, fw.build_id)
        write_text(os.path.join(HERE, "dist", "clementine.css"), stamp + fw.css)
        write_text(os.path.join(HERE, "dist", "clementine.js"), stamp + fw.js)
        print("build: wrote dist/clementine.css and dist/clementine.js (version %s, build %s)" % (version, fw.build_id))
        if not opts.app and not opts.kitchen:
            return

    if opts.kitchen:
        src = os.path.join(HERE, "docs", "kitchen-sink.src.html")
        if not os.path.isfile(src):
            die("missing docs/kitchen-sink.src.html")
        fw = Framework(opts, [])
        build = ('window.__CLEMENTINE_BUILD__ = {"id":"kitchen-sink","name":"Clementine kitchen sink","version":"%s","build":"%s",'
                 '"palette":"clementine","test":false};\n' % (version, fw.build_id))
        page = splice(src, {"<!--CLEMENTINE:BUILD-->": build, "<!--CLEMENTINE:CSS-->": fw.css, "<!--CLEMENTINE:JS-->": fw.js})
        write_text(os.path.join(HERE, "docs", "kitchen-sink.html"), page)
        print("build: wrote docs/kitchen-sink.html")
        if not opts.app:
            return

    app = App(opts.app)
    app_id = app.get("id") or os.path.basename(app.dir)
    if not re.fullmatch(r"[a-z0-9-]+", app_id):
        die("app id '%s' must use only a-z, 0-9 and '-' (set \"id\" in manifest.json)" % app_id)
    name = app.get("name") or app_id
    palette = opts.palette or app.get("palette") or "clementine"
    if not os.path.isfile(os.path.join(CORE, "themes", palette + ".css")):
        die("unknown palette: %s (see core/themes/)" % palette)
    if opts.palettes and palette != "clementine" and not in_list(palette, opts.palettes):
        die("default palette '%s' is not in --palettes %s" % (palette, opts.palettes))
    script_text = app.text(app.scripts)
    if not re.search(r"id:[ \t\r\f\v]*[\"']" + re.escape(app_id) + r"[\"']", script_text):
        print('build: warning: app.js does not contain  id: "%s"  (createApp id must match the manifest/dir id)' % app_id, file=sys.stderr)

    skip = []
    if opts.shake:
        skip, dropped = shake_detect(app)
    fw = Framework(opts, skip)
    if opts.shake:
        print("build: shake: dropped%s" % (" " + " ".join(dropped) if dropped else " nothing (everything is used)"))
    for p in app.scripts:
        check_no_script_end(read_text(p), app.label(p))
    for p in app.body:
        check_no_script_end(read_text(p), app.label(p))

    locales = load_i18n(app, opts)
    if locales:
        print("build: languages: %s (default %s; %d bytes of translations)" % (", ".join(locales["available"]), locales["default"], len(js_json(locales).encode("utf-8"))))

    out = opts.out
    os.makedirs(out, exist_ok=True)
    title = "<title>%s</title>\n" % html_escape(name)
    stamp = "<!-- Built with Clementine %s (build %s) -->\n" % (version, fw.build_id)
    app_css = app.style_text()
    body = app.body_text()
    template = os.path.join(HERE, "template.html")

    def page(test, css, tests_html):
        return splice(template, {
            "<!--CLEMENTINE:TITLE-->": title,
            "<!--CLEMENTINE:STAMP-->": stamp,
            "<!--CLEMENTINE:BUILD-->": build_file(app_id, name, version, fw.build_id, palette, test, locales),
            "<!--CLEMENTINE:CSS-->": fw.css,
            "<!--CLEMENTINE:APPCSS-->": css,
            "<!--CLEMENTINE:BODY-->": body,
            "<!--CLEMENTINE:JS-->": fw.js,
            "<!--CLEMENTINE:APPJS-->": script_text,
            "<!--CLEMENTINE:TESTS-->": tests_html,
        })

    def size_of(path):
        return os.path.getsize(path)

    main_path = os.path.join(out, app_id + ".html")
    write_text(main_path, page(False, app_css, ""))
    print("build: wrote %s (%d bytes, Clementine %s build %s)" % (shown(main_path), size_of(main_path), version, fw.build_id))

    tests_html = ""
    if opts.tests:
        sour = os.path.join(HERE, "sour")
        if not os.path.isfile(os.path.join(sour, "sour.js")):
            die("sour/sour.js is missing")
        tests_dir = os.path.join(app.dir, "tests")
        test_files = []
        if os.path.isdir(tests_dir):
            for root, _dirs, files in os.walk(tests_dir):
                test_files += [os.path.join(root, f) for f in files if f.endswith(".test.js")]
        test_files.sort(key=lambda p: p.encode("utf-8", "surrogateescape"))
        if not test_files:
            die("--tests: no *.test.js files in %s" % tests_dir)
        tests_html = ("<script>\n" + read_text(os.path.join(sour, "sour.js")) + "\n</script>\n"
                      + test_file_scripts(app.dir, test_files))
        test_path = os.path.join(out, app_id + ".test.html")
        write_text(test_path, number_test_markers(page(True, app_css + read_text(os.path.join(sour, "sour.css")), tests_html)))
        print("build: wrote %s" % shown(test_path))

    min_path = os.path.join(out, app_id + ".min.html")
    if opts.min:
        fw_css_min, fw_js_min = min_css(fw.css), min_js(fw.js)
        script_min = "".join(min_js(read_text(p)) for p in app.scripts)
        body_min = app.body_text(minify=True)
        css_min = app.style_text(minify=True)
        write_text(min_path, splice(template, {
            "<!--CLEMENTINE:TITLE-->": title,
            "<!--CLEMENTINE:STAMP-->": stamp,
            "<!--CLEMENTINE:BUILD-->": build_file(app_id, name, version, fw.build_id, palette, False, locales),
            "<!--CLEMENTINE:CSS-->": fw_css_min,
            "<!--CLEMENTINE:APPCSS-->": css_min,
            "<!--CLEMENTINE:BODY-->": body_min,
            "<!--CLEMENTINE:JS-->": fw_js_min,
            "<!--CLEMENTINE:APPJS-->": script_min,
            "<!--CLEMENTINE:TESTS-->": "",
        }))
        print("build: wrote %s (%d bytes, minified)" % (shown(min_path), size_of(min_path)))
        if opts.tests:  # the same tests against the minified code: proves minifying changed nothing
            sour_css_min = min_css(read_text(os.path.join(HERE, "sour", "sour.css")))
            mt_path = os.path.join(out, app_id + ".min.test.html")
            write_text(mt_path, number_test_markers(splice(template, {
                "<!--CLEMENTINE:TITLE-->": title,
                "<!--CLEMENTINE:STAMP-->": stamp,
                "<!--CLEMENTINE:BUILD-->": build_file(app_id, name, version, fw.build_id, palette, True, locales),
                "<!--CLEMENTINE:CSS-->": fw_css_min,
                "<!--CLEMENTINE:APPCSS-->": css_min + sour_css_min,
                "<!--CLEMENTINE:BODY-->": body_min,
                "<!--CLEMENTINE:JS-->": fw_js_min,
                "<!--CLEMENTINE:APPJS-->": script_min,
                "<!--CLEMENTINE:TESTS-->": tests_html,
            })))
            print("build: wrote %s" % shown(mt_path))

    if opts.zip:
        zip_path = os.path.join(out, app_id + ".zip")
        entries = [("index.html", read_text(min_path).encode("utf-8", "surrogateescape"))]
        if os.path.isfile(app.manifest_path):
            keys = ("scripts", "styles", "body", "i18n")
            if any(k in app.manifest for k in keys):  # the build lists are not for Crate
                shipped = {k: v for k, v in app.manifest.items() if k not in keys}
                manifest_bytes = (json.dumps(shipped, indent=2, ensure_ascii=False) + "\n").encode("utf-8")
            else:
                manifest_bytes = open(app.manifest_path, "rb").read()
        else:
            manifest_bytes = ('{\n  "name": "%s",\n  "version": "1.0.0",\n  "entry": "index.html"\n}\n' % js_escape(name)).encode("utf-8")
        entries.append(("manifest.json", manifest_bytes))
        icon = os.path.join(app.dir, "icon.png")
        if os.path.isfile(icon):
            entries.append(("icon.png", open(icon, "rb").read()))
        if os.path.exists(zip_path):
            os.remove(zip_path)
        # explicit file order + fixed timestamps keep the zip byte-identical between runs
        with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as z:
            for fname, data in entries:
                info = zipfile.ZipInfo(fname, date_time=(2020, 1, 1, 0, 0, 0))
                info.compress_type = zipfile.ZIP_DEFLATED
                info.external_attr = 0o644 << 16
                z.writestr(info, data)
        print("build: wrote %s (import into Crate; the app id comes from the file name: %s)" % (shown(zip_path), app_id))


def main(argv):
    try:
        run(parse_args(argv))
    except BuildError as e:
        print("build: %s" % e, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

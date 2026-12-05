#!/usr/bin/env python3
"""bundle.py - pack several Clementine apps into ONE app (one HTML file, or one Crate zip).

  ./bundle.sh <bundle.json> [options]     build out/<id>.html

Why: Crate runs every app on its own address, so a link from one app to another cannot work. A bundle is one app
that holds the others; it shows one at a time and turns the links between them into in-app navigation.
Every member keeps its own copy of the framework, so a bundle is about as big as its members together.
(bundle.sh is a thin wrapper around this file. Python 3, standard library only.)

bundle.json, next to the app folders:
  { "id": "herbarium", "name": "Clementine Herbarium", "description": "...", "version": "1.0.0",
    "category": "Demo", "icon": "0-home/icon.png",
    "start": "herbarium-0-home",
    "apps": [ { "dir": "0-home",  "file": "index.html" },
              { "dir": "4-tests", "file": "herbarium-4-tests.html", "tests": true } ] }
  id, name, start and apps are required. "dir" is relative to bundle.json. "file" is the name the other apps use in
  their links (href="herbarium-4-tests.html#chapter"): such a link opens that app, with the anchor. "tests": true
  builds that member with Sour on the page (like build.sh --tests). "start" is the app id shown first.

Options:
  --out DIR     output directory (default: out)
  --no-min      bundle the readable member builds instead of the minified ones
  --zip         also write out/<id>.zip (index.html + manifest.json + icon) for Crate
  -h, --help    show this help

Output is deterministic: the same sources always give the same bytes.
"""
import sys

if sys.version_info < (3, 7):   # say it plainly instead of failing with a traceback
    sys.exit("bundle: Python 3.7 or newer is needed (this is %d.%d)" % sys.version_info[:2])

import json
import os
import re
import subprocess
import tempfile
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
SHELL = os.path.join(HERE, "bundle-shell.html")
ID_RE = re.compile(r"[a-z0-9-]+")


class BundleError(Exception):
    pass


def die(msg):
    raise BundleError(msg)


def read_text(path):
    with open(path, encoding="utf-8", newline="") as f:
        return f.read()


def write_text(path, text):
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write(text)


def html_escape(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


def json_for_script(value):
    """JSON that can sit inside a <script> element: '<' is always written as \\u003c."""
    return json.dumps(value, ensure_ascii=False, sort_keys=True).replace("<", "\\u003c")


def parse_args(argv):
    opts = {"manifest": None, "out": os.path.join(os.getcwd(), "out"), "min": True, "zip": False}
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == "--out":
            i += 1
            if i >= len(argv):
                die("--out needs a value")
            opts["out"] = argv[i] if os.path.isabs(argv[i]) else os.path.join(os.getcwd(), argv[i])
        elif a == "--no-min":
            opts["min"] = False
        elif a == "--zip":
            opts["zip"] = True
        elif a in ("-h", "--help"):
            print(__doc__.split("\n", 1)[1].strip("\n"))
            sys.exit(0)
        elif a.startswith("-"):
            die("unknown option: %s" % a)
        else:
            if opts["manifest"]:
                die("only one bundle.json can be given")
            opts["manifest"] = a
        i += 1
    if not opts["manifest"]:
        print(__doc__.split("\n", 1)[1].strip("\n"), file=sys.stderr)
        sys.exit(64)
    return opts


def load_bundle(path):
    if not os.path.isfile(path):
        die("no such file: %s" % path)
    try:
        cfg = json.loads(read_text(path))
    except ValueError as e:
        die("%s is not valid JSON: %s" % (path, e))
    base = os.path.dirname(os.path.abspath(path))
    for key in ("id", "name", "start", "apps"):
        if not cfg.get(key):
            die('%s: "%s" is missing' % (path, key))
    if not ID_RE.fullmatch(cfg["id"]):
        die("bundle id '%s' must use only a-z, 0-9 and '-'" % cfg["id"])
    if not isinstance(cfg["apps"], list):
        die('%s: "apps" must be a list' % path)
    apps, files, ids = [], set(), set()
    for entry in cfg["apps"]:
        if not isinstance(entry, dict) or not entry.get("dir") or not entry.get("file"):
            die('%s: every app needs "dir" and "file"' % path)
        app_dir = os.path.normpath(os.path.join(base, entry["dir"]))
        manifest = os.path.join(app_dir, "manifest.json")
        if not os.path.isdir(app_dir):
            die("%s: no such app folder: %s" % (path, entry["dir"]))
        app_id = os.path.basename(app_dir)
        if os.path.isfile(manifest):
            try:
                app_id = json.loads(read_text(manifest)).get("id") or app_id
            except ValueError as e:
                die("%s is not valid JSON: %s" % (manifest, e))
        if app_id in ids:
            die("app '%s' is listed twice" % app_id)
        if entry["file"] in files:
            die('two apps use the link name "%s"' % entry["file"])
        ids.add(app_id)
        files.add(entry["file"])
        apps.append({"id": app_id, "dir": app_dir, "file": entry["file"], "tests": bool(entry.get("tests"))})
    if cfg["start"] not in ids:
        die('"start" is "%s", which is not one of the apps (%s)' % (cfg["start"], ", ".join(sorted(ids))))
    return cfg, base, apps


def build_member(app, tmp, minify):
    cmd = [sys.executable, os.path.join(HERE, "build.py"), app["dir"], "--out", tmp]
    if minify:
        cmd.append("--min")
    if app["tests"]:
        cmd.append("--tests")
    done = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True)
    if done.returncode != 0:
        die("building %s failed:\n%s" % (app["id"], (done.stderr or done.stdout).strip()))
    stem = os.path.join(tmp, app["id"])
    if app["tests"]:
        built = stem + (".min.test.html" if minify else ".test.html")
    else:
        built = stem + (".min.html" if minify else ".html")
    if not os.path.isfile(built):
        die("building %s did not write %s" % (app["id"], os.path.basename(built)))
    return read_text(built)


def link_report(apps_html, apps):
    """Warn about links between the apps that point at a file name the bundle does not have."""
    names = {a["file"] for a in apps}
    known = {}
    for a in apps:
        for href in re.findall(r'href="([^"#?:]+\.html)(?:#[^"]*)?"', apps_html[a["id"]]):
            href = href[2:] if href.startswith("./") else href
            if href not in names:
                known.setdefault(href, set()).add(a["id"])
    for href in sorted(known):
        print('bundle: warning: link "%s" (in %s) is not one of the bundled apps' % (href, ", ".join(sorted(known[href]))),
              file=sys.stderr)


def run(opts):
    cfg, base, apps = load_bundle(opts["manifest"])
    version = cfg.get("version") or "1.0.0"
    with tempfile.TemporaryDirectory() as tmp:
        html = {}
        for app in apps:
            html[app["id"]] = build_member(app, tmp, opts["min"])
            print("bundle: built %s (%d bytes)" % (app["id"], len(html[app["id"]].encode("utf-8"))))
    link_report(html, apps)

    config = {"id": cfg["id"], "start": cfg["start"],
              "apps": [{"id": a["id"], "file": a["file"]} for a in apps]}
    stamp = "<!-- Bundle of %d Clementine apps -->\n" % len(apps)
    page = read_text(SHELL)
    for marker, value in (("<!--BUNDLE:TITLE-->", "<title>%s</title>\n" % html_escape(cfg["name"])),
                          ("<!--BUNDLE:STAMP-->", stamp),
                          ("<!--BUNDLE:CONFIG-->", json_for_script(config)),
                          ("<!--BUNDLE:APPS-->", json_for_script(html))):
        if page.count(marker) != 1:
            die("bundle-shell.html must contain %s exactly once" % marker)
        # str.replace, never re.sub: the values hold backslashes
        page = page.replace(marker, value)

    os.makedirs(opts["out"], exist_ok=True)
    main_path = os.path.join(opts["out"], cfg["id"] + ".html")
    write_text(main_path, page)
    print("bundle: wrote %s (%d bytes, %d apps)" % (os.path.relpath(main_path), os.path.getsize(main_path), len(apps)))

    if opts["zip"]:
        shipped = {k: cfg[k] for k in ("id", "name", "description", "version", "category", "palette", "icon") if k in cfg}
        shipped["version"] = version
        shipped["entry"] = "index.html"
        entries = [("index.html", page.encode("utf-8")),
                   ("manifest.json", (json.dumps(shipped, indent=2, ensure_ascii=False) + "\n").encode("utf-8"))]
        if cfg.get("icon"):
            icon = os.path.join(base, cfg["icon"])
            if not os.path.isfile(icon):
                die("icon not found: %s" % icon)
            shipped["icon"] = "icon.png"
            entries[1] = ("manifest.json", (json.dumps(shipped, indent=2, ensure_ascii=False) + "\n").encode("utf-8"))
            with open(icon, "rb") as f:
                entries.append(("icon.png", f.read()))
        zip_path = os.path.join(opts["out"], cfg["id"] + ".zip")
        if os.path.exists(zip_path):
            os.remove(zip_path)
        with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as z:   # fixed order and timestamps: same bytes every run
            for name, data in entries:
                info = zipfile.ZipInfo(name, date_time=(2020, 1, 1, 0, 0, 0))
                info.compress_type = zipfile.ZIP_DEFLATED
                info.external_attr = 0o644 << 16
                z.writestr(info, data)
        print("bundle: wrote %s (import into Crate; the app id comes from the file name: %s)" % (os.path.relpath(zip_path), cfg["id"]))


def main(argv):
    try:
        run(parse_args(argv))
    except BundleError as e:
        print("bundle: %s" % e, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

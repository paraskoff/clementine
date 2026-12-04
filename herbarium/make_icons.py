#!/usr/bin/env python3
"""The botanical artwork of the Herbarium, drawn once in shared/top.html (the gi-* symbols) and herbarium.css (the sprigs).

The pictures on the pages use paint pots (colour variables). Files and app icons cannot, so this script paints the same
drawings with fixed pressed-specimen colours:

    python3 herbarium/make_icons.py            # redraw all eight herbarium/<n>-<topic>/icon.png (192x192, needs Chromium)
    python3 herbarium/make_icons.py basics     # one icon: home basics looks bigger tests components sync tips
    python3 herbarium/make_icons.py --svg      # write the standalone SVGs to florets/herbarium/
    python3 herbarium/make_icons.py --check    # fail if florets/herbarium/ is out of date (./test.sh does this)

The PNG icons need Chromium (chromium, chromium-browser or google-chrome on the PATH). Everything else is standard library.
"""
import urllib.parse
import os
import re
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
FOLDERS = {"home": "0-home", "basics": "1-basics", "looks": "2-looks", "bigger": "3-bigger-apps",
           "tests": "4-tests", "components": "5-components", "sync": "6-sync", "tips": "7-tips"}
SIZE = 192

STYLE = """
.gi-leaf { fill: #dfe9cf; stroke: #586e3d; stroke-width: 2.5; stroke-linejoin: round; }
.gi-petal { fill: #fde6d3; stroke: #e87d1e; stroke-width: 2.5; stroke-linejoin: round; }
.gi-fruit { fill: #e87d1e; stroke: #bd5308; stroke-width: 2.5; stroke-linejoin: round; }
.gi-fruit-soft { fill: #fde6d3; stroke: #e87d1e; stroke-width: 2.5; }
.gi-glass { fill: #fbf6ea; stroke: #7a6a55; stroke-width: 2.5; }
.gi-line { fill: none; stroke: #586e3d; stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; }
.gi-root { fill: none; stroke: #a8743a; stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; }
.gi-ink { fill: none; stroke: #7a6a55; stroke-width: 2.5; stroke-linecap: round; }
.gi-ink-thin { fill: none; stroke: #e87d1e; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.gi-glint { fill: none; stroke: #fff; stroke-width: 2.5; stroke-linecap: round; opacity: 0.8; }
"""


FLORETS = os.path.join(os.path.dirname(HERE), "florets", "herbarium")
FILE_NAMES = {"home": "home", "basics": "basics", "looks": "looks", "bigger": "bigger-apps", "tests": "tests",
              "components": "components", "sync": "sync", "tips": "tips"}


def attributes_of(class_name):
    """The declarations of one gi-* class, as SVG presentation attributes (so a pasted file leaks no CSS)."""
    m = re.search(r"\.%s \{([^}]*)\}" % re.escape(class_name), STYLE)
    if not m:
        sys.exit("no style for " + class_name)
    pairs = [d.strip().split(":", 1) for d in m.group(1).split(";") if d.strip()]
    return " ".join('%s="%s"' % (k.strip(), v.strip()) for k, v in pairs)


def standalone(key):
    """One symbol as a standalone SVG file with fixed colours and no <style>."""
    inner = re.sub(r'class="(gi-[a-z-]+)"', lambda m: attributes_of(m.group(1)), symbol(key)).strip()
    inner = "\n".join("  " + line.strip() for line in inner.splitlines() if line.strip())
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="96" height="96" fill="none">\n'
            '  <title>Clementine Herbarium: %s</title>\n%s\n</svg>\n') % (key, inner)


def sprig(name, colour):
    """A sprig divider (or corner mark), taken from the CSS data URI so the page and the file are the same drawing."""
    with open(os.path.join(HERE, "shared", "herbarium.css"), encoding="utf-8") as f:
        css = f.read()
    m = re.search(r'--%s: url\("data:image/svg\+xml,([^"]+)"\)' % re.escape(name), css)
    if not m:
        sys.exit("no --%s in shared/herbarium.css" % name)
    return urllib.parse.unquote(m.group(1)).replace("'black'", "'%s'" % colour).replace('"black"', '"%s"' % colour) + "\n"


def artwork():
    """{file name: text} for everything in florets/herbarium/."""
    files = {FILE_NAMES[k] + ".svg": standalone(k) for k in FILE_NAMES}
    files["sprig.svg"] = sprig("sprig", "#586e3d")
    files["sprig-corner.svg"] = sprig("sprig-corner", "#586e3d")
    return files


def export_svgs(check=False):
    stale = []
    for name, text in artwork().items():
        path = os.path.join(FLORETS, name)
        old = open(path, encoding="utf-8").read() if os.path.isfile(path) else None
        if old != text:
            stale.append(name)
            if not check:
                os.makedirs(FLORETS, exist_ok=True)
                with open(path, "w", encoding="utf-8") as f:
                    f.write(text)
                print("wrote", os.path.relpath(path, os.path.dirname(HERE)))
    if check:
        if stale:
            sys.exit("florets/herbarium is out of date (%s). Run: python3 herbarium/make_icons.py --svg" % ", ".join(stale))
        print("florets/herbarium is up to date")


def symbol(key):
    with open(os.path.join(HERE, "shared", "top.html"), encoding="utf-8") as f:
        text = f.read()
    m = re.search(r'<symbol id="gi-%s"[^>]*>(.*?)</symbol>' % re.escape(key), text, re.S)
    if not m:
        sys.exit("no symbol gi-%s in shared/top.html" % key)
    return m.group(1)


def svg(key):
    return ('<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 192 192">'
            '<defs><linearGradient id="paper" x1="15%%" y1="10%%" x2="85%%" y2="90%%">'
            '<stop offset="0" stop-color="#fbf6ea"/><stop offset="0.65" stop-color="#f0e4cc"/><stop offset="1" stop-color="#e0cfa9"/>'
            '</linearGradient><style>%s</style></defs>'
            '<rect x="4" y="4" width="184" height="184" rx="36" fill="url(#paper)" stroke="#d9c79b" stroke-width="3"/>'
            '<rect x="14" y="14" width="164" height="164" rx="28" fill="none" stroke="#e0cfa9" stroke-width="1.5"/>'
            '<g transform="translate(32 32) scale(2.667)">%s</g></svg>') % (SIZE, SIZE, STYLE, symbol(key))


def chromium():
    for name in ("chromium", "chromium-browser", "google-chrome", "google-chrome-stable"):
        path = shutil.which(name)
        if path:
            return path
    sys.exit("Chromium was not found on the PATH")


def main(keys):
    browser = chromium()
    with tempfile.TemporaryDirectory() as tmp:
        for key in keys:
            if key not in FOLDERS:
                sys.exit("unknown icon %r; choose from: %s" % (key, " ".join(FOLDERS)))
            page = os.path.join(tmp, key + ".html")
            with open(page, "w", encoding="utf-8") as f:
                f.write('<!doctype html><html><body style="margin:0;background:transparent">%s</body></html>' % svg(key))
            out = os.path.join(HERE, FOLDERS[key], "icon.png")
            subprocess.run([browser, "--headless", "--no-sandbox", "--disable-gpu", "--hide-scrollbars",
                            "--default-background-color=00000000", "--window-size=%d,%d" % (SIZE, SIZE),
                            "--screenshot=" + out, "file://" + page],
                           check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            print("wrote", os.path.relpath(out, os.path.dirname(HERE)))


if __name__ == "__main__":
    args = sys.argv[1:]
    if args == ["--svg"]:
        export_svgs()
    elif args == ["--check"]:
        export_svgs(check=True)
    else:
        main(args or list(FOLDERS))

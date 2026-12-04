#!/usr/bin/env python3
"""Redraw herbarium/<n>-<topic>/icon.png (192x192) from the botanical symbols in shared/top.html.

The pictures on the pages use paint pots (colour variables). An app icon cannot, so this script paints the same
drawings with fixed pressed-specimen colours on a paper card, then lets headless Chromium take the picture.

    python3 herbarium/make_icons.py            # all eight icons
    python3 herbarium/make_icons.py basics     # one of: home basics looks bigger tests components sync tips

Needs Chromium (chromium, chromium-browser or google-chrome on the PATH). Python standard library only.
"""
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
    main(sys.argv[1:] or list(FOLDERS))

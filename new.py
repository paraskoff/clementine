#!/usr/bin/env python3
"""new.py - create a new Clementine app from a small working template (a to-do list + a test).

  ./new.sh my-app [--dir apps] [--name "My App"] [--i18n]

  --i18n   a version that is ready for several languages: its words are in locales/en.json and drawn with t("key"),
           and the top of app.js says how to add a language

Then:  ./build.sh apps/my-app         ->  out/my-app.html
       ./build.sh apps/my-app --tests && ./sour/sour.sh --headless out/my-app.test.html

(new.sh is a thin wrapper around this file. Python 3, standard library only.)
The template is the folder templates/app/ (with --i18n, the files of templates/app-i18n/ are laid over it).
__ID__ and __NAME__ in them are replaced by the app's id and name.
"""
import sys

if sys.version_info < (3, 7):   # say it plainly instead of failing with a traceback
    sys.exit("new: Python 3.7 or newer is needed (this is %d.%d)" % sys.version_info[:2])

import os
import re
import shutil

HERE = os.path.dirname(os.path.abspath(__file__))
TEMPLATE = os.path.join(HERE, "templates", "app")
TEMPLATE_I18N = os.path.join(HERE, "templates", "app-i18n")
ICON = os.path.join(HERE, "core", "assets", "default-icon.png")
BAD_NAME_CHARS = '"\\&<>/'


class Fail(Exception):
    """Stop with an exit code and a message on stderr."""

    def __init__(self, message, code=1):
        super().__init__(message)
        self.message = message
        self.code = code


def usage():
    return __doc__.strip().split("\n\n(new.sh is")[0]


def default_name(app_id):
    """my-app -> My App"""
    return " ".join(w[:1].upper() + w[1:] for w in app_id.split("-") if w)


def parse_args(argv):
    directory, name, app_id, i18n = "apps", "", "", False
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == "--dir" or a == "--name":
            i += 1
            if i >= len(argv):
                raise Fail("%s needs a value" % a)
            if a == "--dir":
                directory = argv[i]
            else:
                name = argv[i]
        elif a == "--i18n":
            i18n = True
        elif a in ("-h", "--help"):
            print(usage())
            sys.exit(0)
        elif a.startswith("-"):
            raise Fail("unknown option: %s" % a)
        else:
            if app_id:
                raise Fail("only one app id can be given")
            app_id = a
        i += 1
    return directory, name, app_id, i18n


def check(app_id, name):
    if not re.match(r"[a-z]", app_id):
        raise Fail("the id must start with a lowercase letter")
    if not re.fullmatch(r"[a-z0-9-]+", app_id):
        raise Fail("the id may only contain a-z, 0-9 and '-'")
    if any(c in name for c in BAD_NAME_CHARS):
        raise Fail("the name must not contain quotes, backslashes, / & < >")


def create(app_id, name, directory, i18n=False):
    """Write the new app and return its folder."""
    app = os.path.join(directory if os.path.isabs(directory) else os.path.join(HERE, directory), app_id)
    if os.path.exists(app):
        raise Fail("%s already exists" % app)
    os.makedirs(os.path.join(app, "tests"))
    for base in [TEMPLATE] + ([TEMPLATE_I18N] if i18n else []):   # later files replace earlier ones
        for root, _dirs, files in os.walk(base):
            for f in sorted(files):
                src = os.path.join(root, f)
                dst = os.path.join(app, os.path.relpath(src, base))
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                with open(src, "r", encoding="utf-8", newline="") as fh:
                    text = fh.read()
                with open(dst, "w", encoding="utf-8", newline="") as fh:
                    fh.write(text.replace("__ID__", app_id).replace("__NAME__", name))
    shutil.copyfile(ICON, os.path.join(app, "icon.png"))
    return app


def main(argv):
    directory, name, app_id, i18n = parse_args(argv)
    if not app_id:
        print(usage(), file=sys.stderr)
        return 64
    name = name or default_name(app_id)
    check(app_id, name)
    app = create(app_id, name, directory, i18n)
    prefix = HERE + os.sep
    rel = app[len(prefix):] if app.startswith(prefix) else app
    print("new: created %s" % rel)
    print("     build:  ./build.sh %s           (-> out/%s.html)" % (rel, app_id))
    print("     test:   ./build.sh %s --tests && ./sour/sour.sh --headless out/%s.test.html" % (rel, app_id))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv[1:]))
    except Fail as e:
        print("new: %s" % e.message, file=sys.stderr)
        sys.exit(e.code)

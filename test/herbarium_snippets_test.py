"""The code in the Clementine Herbarium guides must not drift from the real Chores app. Standard library only:

    python3 -m unittest discover -s test -p 'herbarium_snippets_test.py'     (./test.sh runs this too)

A code block in guide 3 or guide 5 that shows a whole file, or an exact piece of one, of herbarium/samples/chores/ carries
    data-file="herbarium/samples/chores/<path>"                      the block is the whole file
    data-file="herbarium/samples/chores/<path>" data-excerpt="true"  the block is lines that appear verbatim in the file
These tests find those blocks, turn the HTML back into text (entities unescaped, <span> tags removed) and compare.
"""
import html
import json
import os
import re
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GUIDES = ["herbarium/3-bigger-apps/body.html", "herbarium/5-components/body.html"]
CHORES = "herbarium/samples/chores/"
SCRIPT_FILES = ["js/helpers.js", "js/components.js", "js/actions.js", "app.js"]

PRE = re.compile(r"<pre\b([^>]*\bdata-file=\"[^\"]*\"[^>]*)>(.*?)</pre>", re.S)


def read(rel):
    with open(os.path.join(ROOT, rel), "r", encoding="utf-8", newline="") as f:
        return f.read()


def blocks(guide):
    """[(file, is_excerpt, text)] for every code block with a data-file attribute in a guide's body.html."""
    found = []
    for attrs, inner in PRE.findall(read(guide)):
        path = re.search(r'data-file="([^"]*)"', attrs).group(1)
        excerpt = re.search(r'data-excerpt="true"', attrs) is not None
        text = html.unescape(re.sub(r"</?span\b[^>]*>", "", inner))
        found.append((path, excerpt, text))
    return found


def all_blocks():
    return [(g, b) for g in GUIDES for b in blocks(g)]


class GuideSnippetTests(unittest.TestCase):
    def test_there_are_blocks_in_both_guides(self):
        for guide in GUIDES:
            self.assertTrue(blocks(guide), guide + " has no data-file code block")

    def test_every_block_names_a_real_chores_file(self):
        for guide, (path, _, _) in all_blocks():
            self.assertTrue(path.startswith(CHORES), "%s: %s is not in %s" % (guide, path, CHORES))
            self.assertTrue(os.path.isfile(os.path.join(ROOT, path)), "%s: no such file %s" % (guide, path))

    def test_whole_file_blocks_equal_the_file(self):
        for guide, (path, excerpt, text) in all_blocks():
            if excerpt:
                continue
            self.assertEqual(text.rstrip("\n"), read(path).rstrip("\n"), "%s: the block for %s drifted" % (guide, path))

    def test_excerpt_blocks_appear_verbatim_in_the_file(self):
        count = 0
        for guide, (path, excerpt, text) in all_blocks():
            if not excerpt:
                continue
            count += 1
            self.assertTrue(text.strip(), "%s: empty excerpt of %s" % (guide, path))
            self.assertIn(text.rstrip("\n"), read(path), "%s: this excerpt is not in %s:\n%s" % (guide, path, text))
        self.assertGreater(count, 0, "the guides have no excerpt blocks")

    def test_each_chores_script_file_is_shown_whole_somewhere(self):
        whole = {path for _, (path, excerpt, _) in all_blocks() if not excerpt}
        for name in SCRIPT_FILES:
            self.assertIn(CHORES + name, whole, name + " is not shown whole in guide 3 or guide 5")

    def test_the_manifest_in_the_guide_is_the_real_one(self):
        shown = [text for _, (path, excerpt, text) in all_blocks() if path == CHORES + "manifest.json" and not excerpt]
        self.assertTrue(shown, "no whole-file manifest.json block")
        for text in shown:
            self.assertEqual(text.rstrip("\n"), read(CHORES + "manifest.json").rstrip("\n"))
            self.assertEqual(json.loads(text), json.loads(read(CHORES + "manifest.json")))

    def test_the_manifest_lists_the_script_files_in_order(self):
        manifest = json.loads(read(CHORES + "manifest.json"))
        self.assertEqual(manifest["scripts"], SCRIPT_FILES)
        for name in SCRIPT_FILES:
            self.assertTrue(os.path.isfile(os.path.join(ROOT, CHORES, name)), name)

    def test_each_script_file_is_short(self):
        for name in SCRIPT_FILES:
            self.assertLess(len(read(CHORES + name).splitlines()), 80, name)


class ChoresTreeTests(unittest.TestCase):
    """Guide 3 prints the file tree of herbarium/samples/chores/ (<pre data-lines-of="herbarium/samples/chores">) with line counts."""
    GUIDE = GUIDES[0]

    def tree(self):
        m = re.search(r"<pre\b[^>]*data-lines-of=\"([^\"]*)\"[^>]*>(.*?)</pre>", read(self.GUIDE), re.S)
        self.assertIsNotNone(m, "no data-lines-of tree in guide 3")
        text = html.unescape(re.sub(r"</?span\b[^>]*>", "", m.group(2)))
        return m.group(1), text.split("\n")

    def counted(self):
        """{relative path: number of lines the guide says}"""
        root, lines = self.tree()
        found, dirs = {}, []
        for line in lines[1:]:
            indent = len(line) - len(line.lstrip(" "))
            name = line.split()[0] if line.strip() else ""
            if not name:
                continue
            dirs = dirs[:max(0, indent // 2 - 1)]
            if name.endswith("/"):
                dirs.append(name)
                continue
            m = re.match(r"\S+\s+(\d+) lines", line.strip())
            if m:
                found["".join(dirs) + name] = int(m.group(1))
        return root, found

    def test_the_printed_line_counts_are_real(self):
        root, found = self.counted()
        self.assertGreaterEqual(len(found), 4)
        for path, n in found.items():
            self.assertEqual(n, len(read(root + "/" + path).splitlines()), path + " has a different number of lines")

    def test_the_tree_lists_every_script_of_the_manifest(self):
        root, found = self.counted()
        scripts = json.loads(read(root + "/manifest.json"))["scripts"]
        self.assertEqual(sorted(found), sorted(scripts))
        self.assertEqual(scripts[-1], "app.js")

    def test_each_deadlines_script_file_is_short(self):
        root, found = self.counted()
        for path in found:
            self.assertLess(len(read(root + "/" + path).splitlines()), 120, path)


if __name__ == "__main__":
    unittest.main()

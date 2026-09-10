#!/usr/bin/env python3
"""Inventory every icon source in the Orrery repo.

One-off audit tool backing ADR 0005 (icon source unification). It walks the
source surfaces and reports, per file, every place a glyph is used as an icon:
Iconify-style classes, the hand-drawn <Icon> registry, brand-mark registries,
inline emoji / Unicode symbols, CSS-drawn glyphs and binary app icons.

Usage:  python3 scripts/icon_inventory.py [--out FILE] [--root DIR]
"""

from __future__ import annotations

import argparse
import collections
import os
import re
import sys
# The guard is a sibling file, not an installed package: `scripts/` is not on sys.path when this
# script is imported rather than run (tests, or `python -m`). Bootstrapping it here keeps the
# import below identical to how the script reads when run directly, instead of leaving a second
# import style to drift.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from icon_guard import strip_comments  # noqa: E402 — the single definition of "is this a comment"

# ---------------------------------------------------------------------------
# What counts as a glyph used as an icon
# ---------------------------------------------------------------------------

ICON_LIKE = re.compile(
    "[" 
    "\U0001F000-\U0001FAFF"   # emoji & pictographs
    "\u2190-\u21FF"            # arrows
    "\u2300-\u23FF"            # misc technical (⌘ ⌥ ⏎ …)
    "\u2460-\u24FF"            # enclosed alphanumerics
    "\u25A0-\u25FF"            # geometric shapes (▪ ▸ ● ◻ …)
    "\u2600-\u27BF"            # misc symbols & dingbats (✓ ✕ ⚠ ✦ ★ …)
    "\u2B00-\u2BFF"            # more arrows/stars (⭐ ⬆ …)
    "\uFE0F"                   # variation selector-16
    "\u2705\u274C\u2713\u2714\u2715\u2717\u2718"
    "]"
)

# Glyphs that are punctuation or layout, never an icon.
BENIGN = set("·•–—…«»‹›‘’“”†‡")

SCAN_EXT = (".ts", ".tsx", ".js", ".jsx", ".css", ".html", ".py", ".rs", ".json")

# Directories we never want counted twice (generated, vendored, binary).
SKIP_DIRS = {
    "node_modules", ".git", "dist", "build", "target", "__pycache__",
    ".venv", "venv", ".pytest_cache", "coverage", "vendor",
}

GUARD_PATTERNS = [
    ("iconify_class", re.compile(r"icon-\[[a-z0-9-]+--[a-z0-9-]+\]")),
    ("hand_svg", re.compile(r"<svg\b")),
    ("emoji_as_icon", ICON_LIKE),
]

CSS_GLYPH = re.compile(r'content:\s*"([^"]*)"')

HAND_ICON_REGISTRY = re.compile(r'^\s*\|\s*"([A-Za-z0-9_]+)"', re.M)
HAND_ICON_USAGE = re.compile(r'<Icon\b[^>]*?\bname="([A-Za-z0-9_]+)"')
HAND_ICON_USAGE_MULTILINE = re.compile(r'<Icon\b(?:(?!\/>).)*?name="([A-Za-z0-9_]+)"', re.S)
SIMPLE_ICON_IMPORT = re.compile(r"\bsi([A-Z][A-Za-z0-9]+)\b")


def walk(root: str):
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS and not d.startswith(".git")]
        for name in sorted(filenames):
            yield os.path.join(dirpath, name)


def read(path: str) -> str:
    try:
        with open(path, encoding="utf-8") as fh:
            return fh.read()
    except (UnicodeDecodeError, OSError):
        return ""


def rel(root: str, path: str) -> str:
    return os.path.relpath(path, root)


# Comment stripping is *not* redefined here. `icon_guard.strip_comments` is the single definition
# of "is this a comment", and the two tools must agree on it: the guard decides whether the build
# passes, while this script is the evidence quoted in ADR 0005 — a divergence would show up as a
# number nobody can reproduce. The guard's version also preserves newlines, which the four-regex
# version that used to live here did not: a collapsed block comment silently shifted every line
# number after it, so the `file:line` column pointed at the wrong line.


TEST_PATH = re.compile(r"\.test\.|__tests__|\.spec\.")


def find_emoji(root: str, target: str):
    """Emoji / Unicode glyphs used as icons, outside comments.

    Reports `(file, line, glyph, source, is_test)` — the test split matters because a glyph inside
    a test name or assertion never renders, so it is not a UI replacement site.
    """
    hits = []
    for path in walk(target):
        if not path.endswith((".ts", ".tsx", ".js", ".jsx", ".css", ".html")):
            continue
        raw = read(path)
        if not raw:
            continue
        relpath = rel(root, path)
        is_test = bool(TEST_PATH.search(relpath))
        body = strip_comments(raw, os.path.splitext(path)[1])
        for lineno, line in enumerate(body.splitlines(), 1):
            for m in ICON_LIKE.finditer(line):
                ch = m.group()
                if ch in BENIGN:
                    continue
                hits.append((relpath, lineno, ch, line.strip()[:120], is_test))
    return hits


def find_iconify(root: str, target: str):
    hits = collections.Counter()
    files = collections.defaultdict(set)
    for path in walk(target):
        if not path.endswith((".ts", ".tsx", ".js", ".jsx", ".css", ".html")):
            continue
        text = read(path)
        for m in re.finditer(r"icon-\[([a-z0-9-]+--[a-z0-9-]+)\]", text):
            hits[m.group(1)] += 1
            files[m.group(1)].add(rel(root, path))
    return hits, files


def find_hand_icons(root: str, target: str):
    """The <Icon name> hand-drawn registry and its usage sites."""
    registry_files, usages = [], collections.Counter()
    for path in walk(target):
        if not path.endswith((".ts", ".tsx")):
            continue
        text = read(path)
        if "<svg" in text and re.search(r"export type \w*IconName", text):
            names = HAND_ICON_REGISTRY.findall(text)
            registry_files.append((rel(root, path), len(set(names)), sorted(set(names))))
        for m in HAND_ICON_USAGE_MULTILINE.finditer(text):
            usages[m.group(1)] += 1
    return registry_files, usages


def find_svg(root: str, target: str):
    per_file = collections.Counter()
    for path in walk(target):
        if not path.endswith((".tsx", ".ts", ".jsx")):
            continue
        n = len(re.findall(r"<svg\b", read(path)))
        if n:
            per_file[rel(root, path)] = n
    return per_file


def find_css_glyphs(root: str, target: str):
    hits = []
    for path in walk(target):
        if not path.endswith(".css"):
            continue
        for lineno, line in enumerate(read(path).splitlines(), 1):
            for m in CSS_GLYPH.finditer(line):
                val = m.group(1)
                if val and ICON_LIKE.search(val):
                    hits.append((rel(root, path), lineno, val, line.strip()[:120]))
    return hits


def find_binary_icons(root: str, target: str):
    out = []
    for path in walk(target):
        name = os.path.basename(path)
        if name.lower().endswith((".png", ".icns", ".ico", ".rgba", ".webp")):
            out.append((rel(root, path), os.path.getsize(path)))
    return sorted(out)


def main() -> int:
    ap = argparse.ArgumentParser()
    default_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    ap.add_argument("--root", default=default_root)
    ap.add_argument("--out", default=None)
    args = ap.parse_args()

    root = os.path.abspath(args.root)
    # The inventory is a committed artifact, so it must not carry the home directory of whoever
    # happened to regenerate it: that leaks a local path and makes every machine's copy differ.
    # The file lives in the repo it describes, so "this repository's root" says all a reader
    # needs while keeping repeated runs byte-identical. An explicit --root still prints itself.
    root_label = "this repository's root" if root == default_root else root
    gui = os.path.join(root, "surfaces", "gui", "src")
    tauri = os.path.join(root, "surfaces", "gui", "src-tauri")
    mocks = os.path.join(root, "ui-mocks")

    L = []
    w = L.append

    w("# Icon inventory — machine generated\n")
    w("Generated by `scripts/icon_inventory.py` (ADR 0005 appendix). Do not edit by hand; re-run the script.\n")
    w(f"Root: {root_label}\n")

    # -- summary ------------------------------------------------------------
    iconify, iconify_files = find_iconify(root, gui)
    registries, hand_usage = find_hand_icons(root, gui)
    svg = find_svg(root, gui)
    emoji = find_emoji(root, gui)
    css_glyphs = find_css_glyphs(root, gui)
    binaries = find_binary_icons(root, tauri)

    w("## Summary\n")
    w("| Metric | Count |")
    w("| --- | --- |")
    w(f"| Iconify classes (`icon-[set--name]`) in gui/src | {sum(iconify.values())} ({len(iconify)} distinct) |")
    w(f"| Hand-drawn `<svg>` in .tsx/.ts | {sum(svg.values())} in {len(svg)} files |")
    w(f"| Hand-drawn icon registries (exported `*IconName` + `<svg>`) | {len(registries)} |")
    w(f"| `<Icon name=…>` call sites | {sum(hand_usage.values())} ({len(hand_usage)} distinct names) |")
    w(f"| Emoji / Unicode glyphs used as icons (excl. comments) | {len(emoji)} |")
    w(f"| CSS `content:` glyph rules | {len(css_glyphs)} |")
    w(f"| Binary app/tray icon assets | {len(binaries)} |")
    w("")

    # -- per surface --------------------------------------------------------
    w("## Hand-drawn icon registries\n")
    for path, n, names in registries:
        w(f"### `{path}` — {n} icons\n")
        w(", ".join(f"`{x}`" for x in names) + "\n")

    w("## `<Icon name=…>` usage frequency\n")
    w("| name | uses |")
    w("| --- | --- |")
    for name, n in hand_usage.most_common():
        w(f"| `{name}` | {n} |")
    w("")

    w("## Iconify class inventory\n")
    if iconify:
        w("| class | uses | files |")
        w("| --- | --- | --- |")
        for key, n in iconify.most_common():
            w(f"| `icon-[{key}]` | {n} | {len(iconify_files[key])} |")
    else:
        w("_none — no Iconify dependency yet_\n")

    w("## `<svg>` sites in gui/src\n")
    w("| file | svg elements |")
    w("| --- | --- |")
    for path, n in svg.most_common():
        w(f"| `{path}` | {n} |")
    w("")

    prod = [h for h in emoji if not h[4]]
    test = [h for h in emoji if h[4]]
    w("## Emoji / Unicode glyphs used as icons — gui/src\n")
    w(f"{len(emoji)} occurrences, {len(set(h[2] for h in emoji))} distinct — "
      f"**{len(prod)} in production code, {len(test)} inside test files** "
      "(a glyph in a test name never renders, so only the production column is a UI replacement site).\n")
    by_glyph = collections.Counter(h[2] for h in emoji)
    prod_by_glyph = collections.Counter(h[2] for h in prod)
    w("### By glyph\n")
    w("| glyph | U+ | total | production | test |")
    w("| --- | --- | --- | --- | --- |")
    for g, n in by_glyph.most_common():
        w(f"| {g} | U+{ord(g):04X} | {n} | {prod_by_glyph.get(g, 0)} | {n - prod_by_glyph.get(g, 0)} |")
    by_glyph = collections.Counter(h[2] for h in emoji)
    w("### By glyph\n")
    w("| glyph | U+ | count |")
    w("| --- | --- | --- |")
    for g, n in by_glyph.most_common():
        w(f"| {g} | U+{ord(g):04X} | {n} |")
    w("")
    w("### Every production occurrence\n")
    w("| file:line | glyph | source line |")
    w("| --- | --- | --- |")
    for path, lineno, g, line, _ in prod:
        safe = line.replace("|", "\\|")
        w(f"| `{path}:{lineno}` | {g} | `{safe}` |")
    w("")
    w("### Test-file occurrences (no rendering impact)\n")
    w("| file:line | glyph | source line |")
    w("| --- | --- | --- |")
    for path, lineno, g, line, _ in test:
        safe = line.replace("|", "\\|")
        w(f"| `{path}:{lineno}` | {g} | `{safe}` |")
    w("")

    w("## CSS-drawn glyphs\n")
    w("| file:line | content | rule |")
    w("| --- | --- | --- |")
    for path, lineno, val, line in css_glyphs:
        w(f"| `{path}:{lineno}` | `{val}` | `{line[:90].replace('|', chr(92)+'|')}` |")
    w("")

    w("## Binary icon assets (src-tauri)\n")
    w("| file | bytes |")
    w("| --- | --- |")
    for path, size in binaries:
        w(f"| `{path}` | {size} |")
    w("")

    # -- other surfaces -----------------------------------------------------
    for label, target in (("ui-mocks", mocks), ("docs+packaging", os.path.join(root, "docs"))):
        if not os.path.isdir(target):
            continue
        em = find_emoji(root, target)
        w(f"## Emoji / glyphs — {label}\n")
        if em:
            cnt = collections.Counter(h[2] for h in em)
            w(f"{len(em)} occurrences, {len(cnt)} distinct.\n")
            w("| glyph | count |")
            w("| --- | --- |")
            for g, n in cnt.most_common():
                w(f"| {g} | {n} |")
        else:
            w("_none_\n")
        w("")

    text = "\n".join(L) + "\n"
    if args.out:
        os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
        with open(args.out, "w", encoding="utf-8") as fh:
            fh.write(text)
        print(f"wrote {args.out} ({len(text)} bytes)", file=sys.stderr)
    else:
        sys.stdout.write(text)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

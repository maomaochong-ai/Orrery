"""`strip_comments` — the shared definition of "is this a comment".

Two tools depend on this one function: `scripts/icon_guard.py` decides whether a change is
allowed to land, and `scripts/icon_inventory.py` produces the counts published in ADR 0005. They
used to carry a copy each, and the copies disagreed, so a number in the ADR described something
other than what the guard enforced.

It is a character scan, not a JS lexer, so the tests below pin the two constructs that made it
lose track of where it was — an apostrophe in JSX prose (`Don't`) and a quote inside a regex
(`/'/`). Both opened a "string" that never closed, and every `//` after them stopped being
recognised: prose mentioning a glyph would fail the build instead of being ignored.
"""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[1]


def _load(name: str, relative: str):
    """Load a `scripts/` file the way a real import would: registered under its own name.

    Registering it matters, not just loading it. `icon_inventory.py` imports `icon_guard` by
    name, so if the guard were loaded twice under two throwaway names, the two modules would
    each hold their own copy of `strip_comments` — and the assertion this file exists to make
    would fail for a reason that has nothing to do with the source.
    """
    if name in sys.modules:
        return sys.modules[name]
    spec = importlib.util.spec_from_file_location(name, REPO / relative)
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    try:
        spec.loader.exec_module(module)
    except Exception:
        del sys.modules[name]
        raise
    return module


@pytest.fixture(scope="module")
def strip():
    return _load("icon_guard", "scripts/icon_guard.py").strip_comments


@pytest.mark.parametrize(
    ("source", "expected"),
    [
        # The ordinary shapes.
        ("// a → b\n", "\n"),
        ("foo(); // trailing → b\n", "foo(); \n"),
        ("/* block */ x();\n", " x();\n"),
        # A glyph inside a string is still visible to the user, so it must survive: stripping is
        # for comments only, and over-stripping would hide a real violation.
        ("const glyph = '→';\n", "const glyph = '→';\n"),
        ("const u = 'https://x.dev/a';\n", "const u = 'https://x.dev/a';\n"),
        # A lone apostrophe in JSX prose used to swallow the rest of the file.
        ("<p>Don't stop</p>\nfoo();\n// a → b\n", "<p>Don't stop</p>\nfoo();\n\n"),
        ("  <p>it's fine</p>\n// note →\n", "  <p>it's fine</p>\n\n"),
        # A regex containing a quote did the same.
        ("const r = /'/;\n// a → b\n", "const r = /'/;\n\n"),
        # An unterminated quote heals at the next line rather than branding the whole tail.
        ('const s = "abc;\n// note →\n', 'const s = "abc;\n\n'),
        # A template literal *is* allowed to span lines, so its contents stay untouched — even
        # when a line inside it looks like a comment.
        ("const t = `l1\n// literal → x\n`;\n// note →\n", "const t = `l1\n// literal → x\n`;\n\n"),
        # An escaped newline continues the string, so the apostrophe/quotes inside stay string.
        ('const s = "a\\\nb";\n// note →\n', 'const s = "a\\\nb";\n\n'),
    ],
)
def test_strip_comments(strip, source, expected):
    assert strip(source, ".tsx") == expected


def test_block_comments_keep_their_newlines(strip):
    """`file:line` is most of the value of a guard message, so line counts must be preserved."""
    source = "a();\n/* one\ntwo\nthree */\nb();\n"
    assert strip(source, ".ts").count("\n") == source.count("\n")
    assert strip(source, ".ts").splitlines()[4] == "b();"


def test_css_is_not_line_scanned(strip):
    """`//` is not a comment in CSS, so only block comments come out."""
    assert strip("a { color: red } // not a comment\n", ".css") == "a { color: red } // not a comment\n"


def test_guard_and_inventory_share_one_definition():
    """The counts published in ADR 0005 and the build gate must not drift apart again.

    Importing the two modules and comparing the *function object* is the point of the test: a
    copy-paste of the body would satisfy any behaviour test until the day someone edits one copy,
    which is exactly what happened.
    """
    guard = _load("icon_guard", "scripts/icon_guard.py")
    inventory = _load("icon_inventory", "scripts/icon_inventory.py")
    assert inventory.strip_comments is guard.strip_comments

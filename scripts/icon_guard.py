#!/usr/bin/env python3
"""G10 — the icon-source guard (ADR 0005, docs/adr/0005-icon-source-unification.md).

Ten rules, each one closing a way icons regress *silently* — the failure mode this
bootstraps against is not a crash, it is a blank box in production:

  G10.1  no text glyphs standing in for icons, outside the typographic whitelist
  G10.2  every literal icon name at a call site / in a table is in Icon.tsx's union
  G10.3  every mapped name materialised into the built CSS (build-time, offline)
  G10.4  Icon.tsx draws nothing itself and comes from one collection, one weight
  G10.5  the runtime guard (no <svg> in the rendered icon) is still wired up
  G10.6  prefix ownership, allowed collections, no runtime-assembled classes
  G10.7  the brand table stays published, tiered and total
  G10.8  the shipped binary icon family still carries the mark
  G10.9  the brand-mark visibility compensation is still wired up end to end
  G10.10 nothing outside a named allowlist draws its own SVG geometry

Usage
    python3 scripts/icon_guard.py                 # everything but G10.3 (fast, no build)
    python3 scripts/icon_guard.py --dist dist     # + G10.3 against a real build

Wired into CI (.github/workflows/ci.yml) after the GUI build. Read-only: it only reads
source, built CSS and the shipped icons.
"""

from __future__ import annotations

import argparse
import json
import math
import re
import struct
import sys
import zlib
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
GUI = REPO / "surfaces" / "gui"
SRC = GUI / "src"

# ── G10.1 — glyphs that must never stand in for an icon ────────────────────────────────
#
# The typographic whitelist below is the ONLY exception, and it is deliberately a whitelist
# of characters rather than a per-line escape hatch: adding to it is a decision that shows
# up in this diff and in ADR 0005, which is what keeps it from growing back.
GLYPH_WHITELIST = {
    "→": "flow in prose/code samples (e.g. raw -> cooked)",
    "↑": "direction in copy (e.g. 上传/升级)",
    "⌘": "keyboard legend",
}
ICON_GLYPHS = "✓✔✕✖⚠↗▾▿▼⌃⌄←→◷⌕⚙↻▸▶📁ⓘ🔒☑☐📄⛓➤⌫●◆◉▴✦★"
# Marks that look like emoji but are load-bearing text in a *string constant* — kept out of
# the scan on purpose. Empty today; every entry must be argued for in ADR 0005.
GLYPH_ALLOWED_IN_TEXT: set[str] = set()

SKIP_DIRS = {"node_modules", "dist", "src-tauri", "__pycache__"}
SKIP_FILE = re.compile(r"\.(test|spec)\.(ts|tsx)$")


def strip_comments(text: str, suffix: str) -> str:
    """Blank out comments *in place*, so a glyph mentioned in prose is not a violation and
    the line numbers the guard reports still point at the real file.

    The guard is about glyphs the *user* can see, and a comment is not rendered. Without
    this, every note explaining "we replaced the diamond glyph with a dot" would fail the
    build. Newlines are preserved deliberately: reporting `file:line` is most of the value of
    the message, and collapsing a block comment silently shifts every line number after it.
    """
    text = re.sub(
        r"/\*.*?\*/", lambda m: "\n" * m.group(0).count("\n"), text, flags=re.S
    )
    if suffix == ".css":
        return text
    return _strip_line_comments(text)


def _strip_line_comments(text: str) -> str:
    """Drop `//`-to-end-of-line comments, newlines intact.

    A character scan rather than a regex, for two reasons that both showed up in practice:
    a regex has to guess whether `//` starts a comment or is part of a URL, and — more
    importantly — comments come in two shapes. `// note` on its own line is the obvious one,
    but a *trailing* comment (`foo(); // Settings > Memory, if open, is stale`) is just as
    invisible to the user and just as likely to mention a glyph.

    A scan that tracks strings can only ever be an approximation of a JS lexer, so it is built
    to *fail back* to scanning code rather than to fail open: any mislexed quote is released at
    the next newline (see below). That keeps the worst case a comment that is scanned like code
    — a possible false alarm a maintainer can see and fix — instead of a whole file's tail going
    unexamined or un-stripped.
    """
    out: list[str] = []
    quote: str | None = None
    i = 0
    n = len(text)
    while i < n:
        ch = text[i]
        if quote is not None:
            out.append(ch)
            if ch == "\\" and i + 1 < n:
                out.append(text[i + 1])
                i += 2
                continue
            if ch == quote:
                quote = None
            elif ch == "\n" and quote != "`":
                # A `'…'` or `"…"` literal cannot span a newline — only a template literal can
                # (and an escaped newline is consumed by the branch above). So a newline *inside*
                # one means the opening quote was never a string to begin with: an apostrophe in
                # JSX prose (`Don't`) or a quote inside a regex (`/'/`) opens a "string" that
                # would otherwise swallow the rest of the file. Everything after it — including
                # every `//` comment — would then be scanned as if it were code, and a glyph
                # mentioned in prose would fail the build. Re-syncing here heals that, and heals
                # it at the next line rather than never.
                quote = None
            i += 1
            continue
        if ch in "\"'`":
            quote = ch
            out.append(ch)
            i += 1
            continue
        if ch == "/" and i + 1 < n and text[i + 1] == "/":
            end = text.find("\n", i)
            i = n if end == -1 else end
            continue
        out.append(ch)
        i += 1
    return "".join(out)


def sources() -> list[Path]:
    out: list[Path] = []
    for path in sorted(SRC.rglob("*")):
        if not path.is_file():
            continue
        if any(part in SKIP_DIRS for part in path.parts):
            continue
        if path.suffix not in (".ts", ".tsx", ".css"):
            continue
        if SKIP_FILE.search(path.name):
            continue
        out.append(path)
    return out


def g10_1_glyphs() -> list[str]:
    """G10.1 — no icon-shaped text glyphs outside the whitelist."""
    problems: list[str] = []
    for path in sources():
        raw = path.read_text(encoding="utf8")
        body = strip_comments(raw, path.suffix)
        for i, line in enumerate(body.splitlines(), 1):
            for ch in line:
                if ch in ICON_GLYPHS and ch not in GLYPH_WHITELIST and ch not in GLYPH_ALLOWED_IN_TEXT:
                    rel = path.relative_to(REPO)
                    problems.append(f"{rel}:{i}: glyph {ch!r} used as an icon — use <Icon> (G10.1)")
    return problems


# ── G10.2 — every literal icon name is in Icon.tsx's union ─────────────────────────────
NAME_UNION = re.compile(r"export type IconName\s*=\s*([^;]+);", re.S)
CALL_SITE = re.compile(r"<Icon\b[^>]*?name=\"([A-Za-z]+)\"", re.S)
TABLE_ENTRY = re.compile(r"\bicon:\s*\"([A-Za-z]+)\"")


def icon_names() -> set[str]:
    source = (SRC / "components" / "Icon.tsx").read_text(encoding="utf8")
    block = NAME_UNION.search(source)
    if not block:
        raise SystemExit("G10.2: could not find `export type IconName` in components/Icon.tsx")
    return set(re.findall(r"\"([A-Za-z]+)\"", block.group(1)))


def g10_2_names() -> list[str]:
    """G10.2 — a name that is not in the union is a TS error; a name that IS in the union
    but missing from the set is a blank box. This catches the second kind in tables, which
    TypeScript cannot check because the value is often widened to `string`."""
    known = icon_names()
    problems: list[str] = []
    for path in sources():
        if path.name == "Icon.tsx":
            continue
        body = strip_comments(path.read_text(encoding="utf8"), path.suffix)
        for i, line in enumerate(body.splitlines(), 1):
            for match in list(CALL_SITE.finditer(line)) + list(TABLE_ENTRY.finditer(line)):
                if match.group(1) not in known:
                    rel = path.relative_to(REPO)
                    problems.append(
                        f"{rel}:{i}: icon name {match.group(1)!r} is not in IconName (G10.2)"
                    )
    return problems


CLASS_LITERAL = re.compile(r"icon-\[solar--([a-z0-9-]+)\]")
# Any literal glyph, from any collection — the brand table draws on three. Used by G10.3 (did it
# materialise?) and G10.6 (what may name it?).
ANY_LITERAL = re.compile(r"icon-\[([a-z0-9-]+)--([a-z0-9-]+)\]")
# Collections we are willing to depend on (ADR 0005, D9 rule 3). Adding one is an ADR decision.
COLLECTIONS = {"solar", "logos", "simple-icons"}
# The only files allowed to name a collection prefix (ADR 0005, D9 rule 2).
PREFIX_OWNERS = {"components/Icon.tsx", "components/BrandMark.tsx", "components/AppMark.tsx"}
BRAND_MARK = SRC / "components" / "BrandMark.tsx"


def literal_glyphs(path: Path) -> list[tuple[str, str]]:
    """Every `(collection, name)` pair named literally in `path`, in source order."""
    return ANY_LITERAL.findall(path.read_text(encoding="utf8"))


def g10_3_built(dist: Path) -> list[str]:
    """G10.3 — offline, build-time materialisation.

    The plugin inlines each glyph as a data-URI in the emitted rule. If a name does not
    appear in the built CSS the icon renders as an empty box with no error anywhere, so
    this has to be checked against the real build output rather than the source.

    Covers the interface set (Icon.tsx) AND the brand table (BrandMark.tsx): a brand glyph
    has exactly the same silent-blank-box failure, and the brand table is the newer, less
    exercised surface.
    """
    css = "\n".join(p.read_text(encoding="utf8", errors="replace") for p in dist.rglob("*.css"))
    if not css:
        return [f"G10.3: no CSS found under {dist} — run the GUI build first"]
    wanted: list[tuple[str, str, str]] = []
    for owner, path in (("Icon.tsx", SRC / "components" / "Icon.tsx"), ("BrandMark.tsx", BRAND_MARK)):
        if path.exists():
            wanted += [(owner, coll, name) for coll, name in literal_glyphs(path)]
    problems: list[str] = []
    for owner, coll, name in wanted:
        # The plugin escapes the class selector (`.icon-\[solar--x\]`), so match the name
        # itself inside an icon-\[...\] selector.
        if not re.search(r"\.icon-\\\[" + re.escape(coll) + "--" + re.escape(name) + r"\\\]", css):
            problems.append(f"G10.3: {coll}--{name} ({owner}) did not make it into the built CSS")
    return problems


# ── G10.4 — Icon.tsx comes from one collection, one weight, and draws nothing ──────────
BESPOKE_DRAWING = re.compile(r"<svg|<path|<circle|<rect|<line|<polyline|<polygon")
COLLECTION = re.compile(r"icon-\[([a-z0-9-]+)--")


def g10_4_one_source() -> list[str]:
    source = (SRC / "components" / "Icon.tsx").read_text(encoding="utf8")
    problems: list[str] = []
    if BESPOKE_DRAWING.search(strip_comments(source, ".tsx")):
        problems.append("components/Icon.tsx draws its own glyph — the set must be the source (G10.4)")
    classes = CLASS_LITERAL.findall(source)
    if not classes:
        problems.append("components/Icon.tsx has no literal icon-[solar--...] classes (G10.4)")
    if any("$" in cls for cls in re.findall(r"icon-\[[^\]]*\]", source)):
        problems.append("Icon.tsx assembles a class at runtime — Tailwind cannot scan it (G10.4)")
    names = icon_names()
    if len(classes) < len(classes[: len(names)]):
        problems.append("fewer glyph classes than names — some icon has no glyph (G10.4)")
    if not all(name.endswith("-linear") for name in classes):
        problems.append("Icon.tsx mixes glyph weights — every glyph must be -linear (G10.4)")
    collections = {coll for coll in COLLECTION.findall(source)}
    if collections != {"solar"}:
        problems.append(f"Icon.tsx mixes collections {sorted(collections)} — expected only solar (G10.4)")
    if re.search(r"\blogo\b", strip_comments(source, ".tsx")):
        problems.append("the product mark must not be an interface icon (see brand/mark.ts) (G10.4)")
    return problems


# ── G10.6 — collections, prefix ownership, and no runtime-assembled classes ─────────────
# ADR 0005 D9 rules 2–4. These are what stop the icon system from sprawling again: the whole
# point of one prefix per file is that the set is replaceable in a single edit.

def g10_6_prefixes() -> list[str]:
    problems: list[str] = []
    for path in sources():
        rel = path.relative_to(SRC).as_posix()
        body = strip_comments(path.read_text(encoding="utf8"), path.suffix)
        found = ANY_LITERAL.findall(body)
        if not found:
            continue
        if rel not in PREFIX_OWNERS:
            problems.append(
                f"surfaces/gui/src/{rel}: names a collection prefix — only "
                f"{', '.join(sorted(PREFIX_OWNERS))} may (G10.6)"
            )
        for coll, name in found:
            if coll not in COLLECTIONS:
                problems.append(
                    f"surfaces/gui/src/{rel}: collection {coll!r} is not one of "
                    f"{sorted(COLLECTIONS)} — a new source is an ADR decision (G10.6)"
                )
            if not name:
                problems.append(f"surfaces/gui/src/{rel}: empty glyph name (G10.6)")
        # A class assembled at runtime from a hole compiles to nothing — a blank box, silently.
        if re.search(r"icon-\[[^\]]*\$\{[^\]]*\]", body) or re.search(r"icon-\[[^\]]*\$\{[^\]]*\]", path.read_text(encoding="utf8")):
            problems.append(
                f"surfaces/gui/src/{rel}: glyph class assembled at runtime — "
                "Tailwind cannot scan it, so the icon silently disappears (G10.6)"
            )
    return problems


# ── G10.7 — the brand table stays published, tiered and total ──────────────────────────
# The brand side is where the bespoke drawing actually lived (42 hand-written paths in the
# retired components/brandIcons.tsx), so it gets the same "draw nothing" rule as Icon.tsx plus
# the tier discipline that makes `currentColor` tinting work.

TIER_ENTRY = re.compile(
    r'(\w+):\s*\{[^}]*?label:\s*"([^"]*)"[^}]*?glyph:\s*"icon-\[([a-z0-9-]+)--([a-z0-9-]+)\]"'
    r'[^}]*?tier:\s*"(logo|mono|neutral)"',
    re.S,
)


def installed(short: str) -> set[str]:
    """Icon names present in an installed `@iconify-json` collection, aliases included."""
    data = GUI / "node_modules" / "@iconify-json" / short / "icons.json"
    if not data.exists():
        return set()
    payload = json.loads(data.read_text(encoding="utf8"))
    return set(payload.get("icons", {})) | set(payload.get("aliases", {}))


def g10_7_brand_marks() -> list[str]:
    problems: list[str] = []
    if not BRAND_MARK.exists():
        return ["components/BrandMark.tsx is gone — brand marks have no single source (G10.7)"]
    source = BRAND_MARK.read_text(encoding="utf8")
    if BESPOKE_DRAWING.search(strip_comments(source, ".tsx")):
        problems.append(
            "components/BrandMark.tsx draws its own glyph — a brand must come from a "
            "published collection, not be traced by hand (G10.7)"
        )
    # The retired hand-drawn sources must not come back.
    for stale in ("components/brandIcons.tsx", "connectors/registry.tsx"):
        if (SRC / stale).exists():
            problems.append(f"surfaces/gui/src/{stale} is back — brand marks were unified (G10.7)")
    # Comment-stripped: the file's own header names CANVA_PATH to explain what it replaced.
    if "CANVA_PATH" in strip_comments(source, ".tsx"):
        problems.append("a vendored brand path is back in BrandMark.tsx (G10.7)")

    entries = TIER_ENTRY.findall(source)
    if not entries:
        problems.append("components/BrandMark.tsx has no parseable brand entries (G10.7)")
    collected: dict[str, set[str]] = {}
    for brand_id, _label, coll, name, tier in entries:
        collected.setdefault(coll, set()).add(name)
        # `logos` bakes the official colours in as a background-image and ignores currentColor,
        # so it cannot be tinted; the mask tiers are what carry the brand tint. A tier that
        # contradicts its collection is invisible until someone looks at a dark screen.
        if tier == "logo" and coll != "logos":
            problems.append(f"{brand_id}: tier 'logo' must name a `logos--` glyph, not {coll}--{name} (G10.7)")
        if tier == "mono" and coll != "simple-icons":
            problems.append(f"{brand_id}: tier 'mono' must name a `simple-icons--` glyph, not {coll}--{name} (G10.7)")
        if coll not in COLLECTIONS:
            problems.append(f"{brand_id}: collection {coll!r} is outside {sorted(COLLECTIONS)} (G10.7)")
    # A typo'd name renders as a blank box and nothing else, so check against the real package.
    for coll, names in sorted(collected.items()):
        available = installed(coll)
        if not available:
            problems.append(f"@iconify-json/{coll} is not installed — run npm install (G10.7)")
            continue
        for name in sorted(names - available):
            problems.append(f"brand glyph {coll}--{name} is not in @iconify-json/{coll} (G10.7)")
    if not (SRC / "components" / "BrandMark.test.tsx").exists():
        problems.append("components/BrandMark.test.tsx is gone — the brand table can drift (G10.7)")
    return problems


# ── G10.8 — the shipped binary icon family still carries the mark ───────────────────────
#
# The Tauri icon family (`.icns`, `.ico`, fifteen PNGs and the tray template) is the one place
# the mark leaves TypeScript and becomes bytes that nothing type-checks. The failure mode is an
# app icon that quietly stops matching brand/mark.ts — and
# nobody notices, because nobody diffs a `.png`. The rule is therefore a *measurement* of the
# geometry, not a hash of the bytes: a hash would pin the file, not the design, and would fail
# on the next harmless re-export.
ICONS = GUI / "src-tauri" / "icons"
# `color:` in brand/mark.ts. The tile is painted in it, so a rebrand that updates the source
# but not the binaries surfaces here as a colour mismatch.
MARK_TILE = (37, 99, 235)
# The mark's bounding box aspect, read out of `brand/mark.ts` through the same parser the asset
# generator uses. Hard-coding it here is how the guard and the artwork drift apart: the shape was
# replaced once (ADR 0006) and every constant describing it had to be re-derived.
def _load_asset_generator():
    """Load `gen_brand_assets.py` by path — it lives beside this script, not on sys.path.

    `importlib` rather than a plain import: the tests load this file through a module spec with
    `scripts/` absent from `sys.path`, and a plain import works from the shell while failing
    there, which is the worst kind of difference between two runs of the same check.
    """
    import importlib.util

    path = Path(__file__).resolve().parent / "gen_brand_assets.py"
    spec = importlib.util.spec_from_file_location("gen_brand_assets", path)
    if spec is None or spec.loader is None:  # pragma: no cover - defensive
        raise SystemExit(f"cannot load {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


_MARK = _load_asset_generator().Mark()
MARK_ASPECT = (_MARK.bbox[2] - _MARK.bbox[0]) / (_MARK.bbox[3] - _MARK.bbox[1])
# Antialiased edges are included in the ink mask, so the fill fraction runs a little above the
# true area. Measured across the regenerated family on 2026-12-06: 0.111 (512px icon.png) to
# 0.143 (32px, where quantising the curves adds coverage). Widen only with evidence from the
# files themselves.
MARK_FILL = (0.105, 0.150)
ICON_BINARIES = ("icon.icns", "icon.ico", "icon.png")
# The full generated set, spelled out rather than counted: a count threshold lets a single
# deleted PNG through (16 files minus one is still over any sane floor), so the family is
# enumerated and diffed. Verified against the set `tauri icon` produces.
ICON_RASTERS = (
    "32x32.png",
    "64x64.png",
    "128x128.png",
    "128x128@2x.png",
    "icon.png",
    "Square30x30Logo.png",
    "Square44x44Logo.png",
    "Square71x71Logo.png",
    "Square89x89Logo.png",
    "Square107x107Logo.png",
    "Square142x142Logo.png",
    "Square150x150Logo.png",
    "Square284x284Logo.png",
    "Square310x310Logo.png",
    "StoreLogo.png",
    "tray.png",
)


def read_png(path: Path) -> tuple[int, int, list[bytes]]:
    """Decode an 8-bit non-interlaced RGBA PNG using the standard library only.

    This job installs no Python packages in CI, so Pillow is not available. Rather than add a
    dependency for one check, decode the subset the icons actually use: every shipped file is
    colour type 6, depth 8, no interlace. Anything else is reported instead of guessed at — a
    silent mis-decode would turn this rule into a no-op, which is worse than not having it.
    """
    raw = path.read_bytes()
    if raw[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError(f"{path.name} is not a PNG")
    pos, idat, header = 8, bytearray(), None
    while pos + 8 <= len(raw):
        length = struct.unpack(">I", raw[pos : pos + 4])[0]
        kind = raw[pos + 4 : pos + 8]
        body = raw[pos + 8 : pos + 8 + length]
        pos += 12 + length
        if kind == b"IHDR":
            width, height, depth, colour, _comp, _filter, interlace = struct.unpack(
                ">IIBBBBB", body
            )
            if depth != 8 or colour != 6 or interlace != 0:
                raise ValueError(
                    f"{path.name}: expected 8-bit non-interlaced RGBA, got depth={depth} "
                    f"colour={colour} interlace={interlace}"
                )
            header = (width, height)
        elif kind == b"IDAT":
            idat += body
        elif kind == b"IEND":
            break
    if header is None:
        raise ValueError(f"{path.name} has no IHDR")
    width, height = header

    stride = width * 4
    data = zlib.decompress(bytes(idat))
    if len(data) != (stride + 1) * height:
        raise ValueError(f"{path.name}: unexpected decompressed size")
    rows: list[bytes] = []
    prior = bytearray(stride)
    for y in range(height):
        offset = y * (stride + 1)
        method = data[offset]
        line = bytearray(data[offset + 1 : offset + 1 + stride])
        if method == 1:  # Sub
            for i in range(4, stride):
                line[i] = (line[i] + line[i - 4]) & 0xFF
        elif method == 2:  # Up
            for i in range(stride):
                line[i] = (line[i] + prior[i]) & 0xFF
        elif method == 3:  # Average
            for i in range(stride):
                left = line[i - 4] if i >= 4 else 0
                line[i] = (line[i] + ((left + prior[i]) >> 1)) & 0xFF
        elif method == 4:  # Paeth
            for i in range(stride):
                left = line[i - 4] if i >= 4 else 0
                up = prior[i]
                upleft = prior[i - 4] if i >= 4 else 0
                estimate = left + up - upleft
                da, db, dc = abs(estimate - left), abs(estimate - up), abs(estimate - upleft)
                nearest = left if (da <= db and da <= dc) else (up if db <= dc else upleft)
                line[i] = (line[i] + nearest) & 0xFF
        elif method != 0:
            raise ValueError(f"{path.name}: unknown filter {method} on row {y}")
        rows.append(bytes(line))
        prior = line
    return width, height, rows


def opaque_pixels(path: Path) -> tuple[int, int, list[tuple[int, int, tuple[int, int, int]]]]:
    """Return (width, height, [(x, y, rgb)]) for every solidly-opaque pixel.

    Alpha 200 rather than 1 deliberately: antialiased edges are blends the caller does not want
    to reason about, and every measurement here is about the solid body of the mark.
    """
    width, height, rows = read_png(path)
    found: list[tuple[int, int, tuple[int, int, int]]] = []
    for y in range(height):
        row = rows[y]
        for x in range(width):
            if row[x * 4 + 3] >= 200:
                found.append((x, y, (row[x * 4], row[x * 4 + 1], row[x * 4 + 2])))
    if not found:
        raise ValueError(f"{path.name} is fully transparent")
    return width, height, found


def silhouette(path: Path) -> tuple[int, set[tuple[int, int, int]], int, int]:
    """Return (size, distinct colours, bbox width, bbox height) of a template silhouette."""
    width, height, found = opaque_pixels(path)
    xs = [x for x, _, _ in found]
    ys = [y for _, y, _ in found]
    return (
        width,
        {pixel for _, _, pixel in found},
        max(xs) - min(xs) + 1,
        max(ys) - min(ys) + 1,
    )


def mark_metrics(path: Path) -> tuple[int, tuple[int, int, int], int, int, float]:
    """Return (size, tile colour, bbox width, bbox height, mark ink fraction)."""
    width, height, found = opaque_pixels(path)
    tally: dict[tuple[int, int, int], int] = {}
    for _, _, pixel in found:
        tally[pixel] = tally.get(pixel, 0) + 1
    tile = max(tally.items(), key=lambda kv: kv[1])[0]
    left, top, right, bottom, ink = width, height, -1, -1, 0
    for x, y, pixel in found:
        if sum(abs(a - b) for a, b in zip(pixel, tile)) > 90:
            ink += 1
            left, top = min(left, x), min(top, y)
            right, bottom = max(right, x), max(bottom, y)
    if ink == 0:
        raise ValueError(f"{path.name}: no mark found on the tile")
    return width, tile, right - left + 1, bottom - top + 1, ink / (width * height)


def g10_8_icon_family() -> list[str]:
    problems: list[str] = []
    if not ICONS.exists():
        return [f"{ICONS.name}/ is gone — the app icon family has no home (G10.8)"]
    for binary in ICON_BINARIES:
        target = ICONS / binary
        if not target.exists():
            problems.append(f"src-tauri/icons/{binary} is missing (G10.8)")

    rasters = sorted(p for p in ICONS.glob("*.png"))
    absent = sorted(set(ICON_RASTERS) - {p.name for p in rasters})
    if absent:
        problems.append(
            f"src-tauri/icons is missing {', '.join(absent)} — the platform set is incomplete (G10.8)"
        )
    for png in rasters:
        # The tray icon is a macOS template image: the OS recolours it to match the menu bar, so
        # it is a pure silhouette on transparency rather than a mark on a tile — it has no tile
        # to contrast against, and the tile/mark measurement simply does not apply.
        if png.name == "tray.png":
            try:
                size, colours, box_w, box_h = silhouette(png)
            except (ValueError, OSError, zlib.error) as error:
                problems.append(f"tray.png: {error} (G10.8)")
                continue
            # One colour, and black, or the menu bar cannot invert it: a coloured or
            # anti-aliased-to-grey tray icon is the classic "invisible in dark mode" bug.
            if colours != {(0, 0, 0)}:
                problems.append(
                    f"tray.png is not a pure black template silhouette, found {sorted(colours)} (G10.8)"
                )
            if abs(box_w / box_h - MARK_ASPECT) > max(0.03, 3.5 / size):
                problems.append(
                    f"tray.png shows a {box_w / box_h:.3f}:1 mark, not the mark's "
                    f"{MARK_ASPECT:.3f}:1 (G10.8)"
                )
            continue
        try:
            size, tile, box_w, box_h, fill = mark_metrics(png)
        except (ValueError, OSError, zlib.error) as error:
            problems.append(f"{png.name}: {error} (G10.8)")
            continue

        if tile != MARK_TILE:
            problems.append(
                f"{png.name} sits on rgb{tile}, not the brand tile rgb{MARK_TILE} (G10.8)"
            )
        aspect = box_w / box_h
        # Tolerance shrinks with size because a 30px render quantises the bounding box by a
        # whole pixel in either direction — the regenerated 30px tile measures 0.875:1 for a
        # 0.996:1 glyph, so 4.0/size is the floor that admits honest quantisation and still
        # rejects a different shape (any mark with visibly different proportions lands at
        # 1.15:1 or 0.85:1, well outside this band even at 512px).
        tolerance = max(0.03, 4.0 / size)
        if abs(aspect - MARK_ASPECT) > tolerance:
            problems.append(
                f"{png.name} shows a {aspect:.3f}:1 mark, not the mark's {MARK_ASPECT:.3f}:1 (G10.8)"
            )
        if not MARK_FILL[0] <= fill <= MARK_FILL[1]:
            problems.append(
                f"{png.name} draws the mark at {fill:.3f} of the canvas, outside "
                f"{MARK_FILL[0]}-{MARK_FILL[1]} (G10.8)"
            )
    return problems


# ── G10.9 — the brand-mark visibility compensation is still wired up end to end ─────────
#
# The compensation is one idea split across two languages: ConnectorIcon.tsx decides *whether*
# a brand colour needs help, styles.css decides *how* to help it, and nothing but a comment
# holds the two halves in step. Either half alone fails silently and looks right in review — a
# flag with no rule is a no-op, a rule with no flag never matches — and the only symptom is a
# brand that disappears on one theme. So the chain is pinned link by link here, from the 3:1
# line the thresholds were solved from down to the mixing expression both themes share.
CONNECTOR_ICON = SRC / "connectors" / "ConnectorIcon.tsx"
CONNECTOR_TEST = SRC / "connectors" / "ConnectorIcon.test.tsx"
STYLES = SRC / "styles.css"
LEGIBILITY = REPO / "scripts" / "check_brand_legibility.py"
# sRGB is not linear, so weighting the raw components systematically overestimates lightness —
# that is what parked box/datadog just above the threshold and cost them their compensation
# (see the implementation plan, §9.3). Both implementations must linearise, identically.
GAMMA_LINEARISE = "((v + 0.055) / 1.055) ** 2.4"
# The same expression in both themes, so a mark is pulled toward whichever ink the theme is
# read on. The rule is two-sided on purpose: dark-only compensation cannot see canva/hubspot.
BRAND_MIX = "color-mix(in srgb, var(--brand) 35%, var(--ink))"
# Thresholds solved from that 3:1 line on the surface each mark actually sits on.
MARK_THRESHOLDS = {"DARK_MARK_MAX": "0.15", "LIGHT_MARK_MIN": "0.3"}
# The three rules, as written. The dark side is two rules because a badge gets a plate while a
# bare icon gets the mix; the light side is one, because a light badge plate needs the mix too.
MARK_RULES = (
    ('html[data-theme="dark"] .connector-badge:has(> .connector-icon[data-dark-mark])',
     "the dark badge plate"),
    ('html[data-theme="dark"] :not(.connector-badge) > .connector-icon[data-dark-mark]',
     "the dark bare-icon mix"),
    ('html[data-theme="light"] .connector-icon[data-light-mark]',
     "the light-theme mix"),
)


def g10_9_visibility_compensation() -> list[str]:
    """G10.9 — a brand mark that vanishes on one theme must not be able to regress quietly."""
    problems: list[str] = []

    if not CONNECTOR_ICON.exists():
        return ["connectors/ConnectorIcon.tsx is gone — nothing flags a low-contrast brand (G10.9)"]
    icon = strip_comments(CONNECTOR_ICON.read_text(encoding="utf8"), ".tsx")
    for flag, decision in (("data-dark-mark", "isDarkMark"), ("data-light-mark", "isLightMark")):
        if f"export function {decision}(" not in icon:
            problems.append(f"ConnectorIcon.tsx no longer exports {decision} (G10.9)")
        # A flag that stops being written turns its half of the compensation off, and the icon
        # still renders — just unreadable on one theme.
        if not re.search(rf"{flag}=\{{{decision}\(color\)", icon):
            problems.append(
                f"ConnectorIcon.tsx does not set {flag} from {decision}(color) — "
                "the CSS has nothing to match (G10.9)"
            )
    if GAMMA_LINEARISE not in icon:
        problems.append(
            "ConnectorIcon.tsx no longer gamma-linearises before weighting the channels — "
            "dark brands land on the wrong side of the line (G10.9)"
        )
    for const, value in MARK_THRESHOLDS.items():
        if not re.search(rf"const {const} = {re.escape(value)};", icon):
            problems.append(
                f"ConnectorIcon.tsx no longer pins {const} = {value}, the 3:1 line solved "
                "for its ground (G10.9)"
            )

    if not CONNECTOR_TEST.exists():
        problems.append("connectors/ConnectorIcon.test.tsx is gone — the two halves can drift (G10.9)")
    else:
        test = CONNECTOR_TEST.read_text(encoding="utf8")
        for needed in ("isDarkMark", "isLightMark", "data-light-mark"):
            if needed not in test:
                problems.append(
                    f"ConnectorIcon.test.tsx no longer covers {needed} — a colour tweak could "
                    "move a brand to the wrong side unobserved (G10.9)"
                )

    if not STYLES.exists():
        problems.append("styles.css is gone — the compensation rules have no home (G10.9)")
    else:
        css = STYLES.read_text(encoding="utf8")
        for selector, what in MARK_RULES:
            if selector not in css:
                problems.append(f"styles.css has no rule for {what} (G10.9)")
        if css.count(BRAND_MIX) < 2:
            problems.append(
                "styles.css no longer mixes *both* themes toward the theme ink with the same "
                f"expression — expected `{BRAND_MIX}` twice, one per theme (G10.9)"
            )

    if not LEGIBILITY.exists():
        problems.append("scripts/check_brand_legibility.py is gone — the compensation is unmeasured (G10.9)")
    else:
        checker = LEGIBILITY.read_text(encoding="utf8")
        if not re.search(r"MIN_CONTRAST = 3\.0", checker):
            problems.append("check_brand_legibility.py no longer measures against the 3:1 line (G10.9)")
        if GAMMA_LINEARISE not in checker:
            problems.append(
                "check_brand_legibility.py's luminance no longer matches ConnectorIcon.tsx — "
                "the measurement would stop describing what ships (G10.9)"
            )
    return problems




# ── G10.10 — nothing outside a justified allowlist draws its own glyph ────────────────
#
# G10.4 only looks *inside* Icon.tsx, and that blind spot is not hypothetical: it is how the
# composer's send arrow and the Slack sidebar mock's two icons survived the whole unification.
# Both were hand-drawn `<svg>` elements, in files whose names contain no hint of iconography —
# a chat composer and a connector illustration — so no sweep for "icon" files ever visited them.
# The lesson is that a drawing is not found by looking where icons are kept; it is found by
# looking for drawings. So this rule inverts the search: any production file that emits SVG
# geometry is a suspect, and the exceptions must name themselves here with a reason.
#
# The allowlist is deliberately not a directory or a pattern. `components/` holds both an
# exception (AppMark) and the rule (everything else), so a pattern would exempt more than it
# should; and every entry below is a *decision*, which is what keeps the list from quietly
# regrowing into the thing this ADR removed.
DRAWING_ALLOWED = {
    "brand/mark.ts": "the product mark as a string, for the packaged icon — the same shape as "
                     "AppMark renders, from the same constant",
    "components/AppMark.tsx": "renders that mark; ours by design, never an interface icon",
    "components/PersonaHero.tsx": "generated hero art (illustration, not a glyph)",
}


def g10_10_no_stray_drawings() -> list[str]:
    """G10.10 — a hand-drawn glyph must be an argued-for exception, not an oversight."""
    problems: list[str] = []
    drawing: set[str] = set()
    for path in sources():
        if path.suffix == ".css":
            continue
        body = strip_comments(path.read_text(encoding="utf8"), path.suffix)
        if BESPOKE_DRAWING.search(body):
            drawing.add(path.relative_to(SRC).as_posix())

    for stray in sorted(drawing - DRAWING_ALLOWED.keys()):
        problems.append(
            f"{stray} draws SVG geometry — interface icons belong in components/Icon.tsx, which "
            "is a lookup into the published set; if this is genuinely not a glyph, add it to "
            "DRAWING_ALLOWED with the reason (G10.10)"
        )
    # A stale entry is not harmless: it silently widens the exemption for whatever file is
    # created at that path next.
    for stale in sorted(DRAWING_ALLOWED.keys() - drawing):
        where = "no longer draws anything" if (SRC / stale).exists() else "no longer exists"
        problems.append(
            f"DRAWING_ALLOWED lists {stale}, which {where} — remove the entry so the exemption "
            "cannot be inherited by a future file (G10.10)"
        )
    return problems
def g10_5_runtime_guard() -> list[str]:
    test = SRC / "components" / "Icon.test.tsx"
    if not test.exists():
        return ["components/Icon.test.tsx is gone — the rendered-icon check was deleted (G10.5)"]
    body = test.read_text(encoding="utf8")
    if "renderToStaticMarkup" not in body or "not.toContain(\"<svg\")" not in body:
        return ["Icon.test.tsx no longer asserts the render leaves no <svg> behind (G10.5)"]
    if not (SRC / "brand" / "mark.test.ts").exists():
        return ["brand/mark.test.ts is gone — the mark geometry can now drift (G10.5)"]
    return []


def main() -> int:
    parser = argparse.ArgumentParser(description="G10 icon-source guard")
    parser.add_argument("--dist", type=Path, default=None, help="dist dir to check for G10.3")
    args = parser.parse_args()

    checks = [
        ("G10.1 glyph-free (outside the → ↑ ⌘ whitelist)", g10_1_glyphs),
        ("G10.2 icon names exist in IconName", g10_2_names),
        ("G10.4 one collection, one weight, no bespoke paths", g10_4_one_source),
        ("G10.5 runtime guard wired up", g10_5_runtime_guard),
        ("G10.6 collection prefixes owned, no runtime-assembled classes", g10_6_prefixes),
        ("G10.7 brand marks published, tiered and present", g10_7_brand_marks),
        ("G10.8 binary icon family still carries the mark", g10_8_icon_family),
        ("G10.9 low-contrast brand compensation still wired up", g10_9_visibility_compensation),
        ("G10.10 no hand-drawn glyphs outside the allowlist", g10_10_no_stray_drawings),
    ]
    if args.dist is not None:
        checks.append((f"G10.3 glyphs materialised into {args.dist}", lambda: g10_3_built(args.dist)))

    failed = False
    for title, check in checks:
        problems = check()
        if problems:
            failed = True
            print(f"✗ {title}")
            for problem in problems:
                print(f"    {problem}")
        else:
            print(f"✓ {title}")

    whitelist = ", ".join(f"{g} ({why})" for g, why in GLYPH_WHITELIST.items())
    print(f"\nG10.1 whitelist: {whitelist}")
    print("see docs/adr/0005-icon-source-unification.md")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())

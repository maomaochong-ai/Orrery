#!/usr/bin/env python3
"""Objective dark-mode legibility check for brand marks — ADR 0005 companion to P1.

The plan's P1 acceptance is a human judgment ("is it still recognisable at 15px?"), and no
script can make that call — the contact sheet exists for it. But one half of that criterion
IS mechanical, and it is the half with a known failure mode:

    a mark tinted with a near-black brand colour disappears on a dark panel.

That is the entire reason `data-dark-mark` exists in `ConnectorIcon.tsx`. So it gets a
number instead of an opinion: render each glyph alone on the real panel colour and require
its *most visible* pixel to clear a WCAG contrast threshold.

Reading the pass/fail:

  • **`max` well clear of the line** — the mark is visible. For the `mono` tier this also
    confirms the tint actually reached the glyph: a mask that failed to receive `color`
    would render black-on-black and score ~1.0.
  • **`max` near/below the line** — the glyph is invisible at a glance and the check fails.

Glyphs are laid out on a fixed tile grid with no header, so each glyph's pixel box is
arithmetic — the image never has to be parsed.

Usage:
    python3 scripts/check_brand_legibility.py            # both themes
    python3 scripts/check_brand_legibility.py --theme dark
"""

from __future__ import annotations

import argparse
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from gen_brand_sheet import (  # noqa: E402  (path shim must run first)
    GUI,
    ROOT,
    bare_icon,
    brand_colors,
    brand_marks,
    built_css,
)

TILE = 80  # tile edge, px
GAP = 8
COLS = 6
MARGIN = 12
GLYPH_PX = 40
MIN_CONTRAST = 3.0
# WCAG 1.4.11 exempts logotypes from contrast minimums, and the `logo` tier's whole point
# (ADR 0005 D3) is fidelity to the official mark: Salesforce's cloud is #00A1E0, and darkening it
# to pass a number would misrepresent the brand. So a low reading in the `logo` tier is a
# property to disclose, not a defect to fix. In the `mono` / `neutral` tiers the tint is OURS
# (a `color` on a mask, not a baked `background-image`), so the very same number is a defect.
# The threshold is identical for both; only what we are entitled to do about it differs.
OFFICIAL_COLOUR_TIERS = ("logo",)


def _lum(rgb: tuple[float, float, float]) -> float:
    def ch(v: float) -> float:
        v /= 255.0
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4

    r, g, b = (ch(v) for v in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a: tuple[float, float, float], b: tuple[float, float, float]) -> float:
    la, lb = _lum(a), _lum(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def tile_sheet(marks: list[dict[str, str]], colors: dict[str, str], css: str, theme: str) -> str:
    cells = []
    for m in marks:
        color = colors.get(m["id"], "#6b7280")
        cells.append(
            f'<div class="t">{bare_icon(m, color, GLYPH_PX)}</div>'
        )
    return f"""<!doctype html>
<html data-theme="{theme}">
<meta charset="utf-8">
<title>legibility tiles — {theme}</title>
<style>{css}</style>
<style>
  * {{ margin: 0; padding: 0; box-sizing: border-box; }}
  body {{ background: var(--panel); }}
  /* Fixed grid, no chrome: tile (i) sits at a coordinate this script can compute. */
  .grid {{ display: grid; grid-template-columns: repeat({COLS}, {TILE}px);
           gap: {GAP}px; padding: {MARGIN}px; background: var(--panel); }}
  .t {{ width: {TILE}px; height: {TILE}px; display: grid; place-items: center;
        background: var(--panel); }}
</style>
<div class="grid">{''.join(cells)}</div>
"""


def measure(png: Path, count: int) -> list[tuple[float, float]]:
    """Per-tile `(max contrast, fraction of glyph pixels below the line)`.

    `(max, fraction)` rather than a single number: a mark can be *mostly* invisible while a
    few anti-aliased edge pixels still clear the line, and that is not legible either.
    """
    from PIL import Image

    im = Image.open(png).convert("RGB")
    out: list[tuple[float, float]] = []
    for i in range(count):
        col, row = i % COLS, i // COLS
        x0 = MARGIN + col * (TILE + GAP)
        y0 = MARGIN + row * (TILE + GAP)
        box = im.crop((x0, y0, x0 + TILE, y0 + TILE))
        # get_flattened_data() is the supported successor of getdata(); it yields plain tuples,
        # which is what `zip(p, bg)` below needs (getdata() yields .rgb pixel objects).
        pixels = list(box.get_flattened_data())
        # The tile's own background, sampled at a corner the glyph never reaches.
        bg = box.getpixel((1, 1))
        marks = [p for p in pixels if max(abs(a - b) for a, b in zip(p, bg)) > 8]
        if not marks:
            out.append((1.0, 1.0))  # nothing drawn at all — invisible
            continue
        scores = [contrast(p, bg) for p in marks]
        below = sum(1 for s in scores if s < MIN_CONTRAST) / len(scores)
        out.append((max(scores), below))
    return out


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dist", default=str(GUI / "dist"))
    ap.add_argument("--out", default=str(ROOT / ".probe"))
    ap.add_argument("--theme", choices=("light", "dark", "both"), default="both")
    args = ap.parse_args()

    marks = brand_marks()
    colors = brand_colors()
    css = built_css(Path(args.dist))
    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    themes = ("light", "dark") if args.theme == "both" else (args.theme,)

    failures: list[str] = []
    advisories: list[str] = []
    for theme in themes:
        html_path = out_dir / f"legibility-{theme}.html"
        png = html_path.with_suffix(".png")
        html_path.write_text(tile_sheet(marks, colors, css, theme), encoding="utf8")
        r = subprocess.run(
            ["npx", "playwright", "screenshot", "--full-page",
             "--viewport-size=800,1200", "--wait-for-timeout=700",
             str(html_path), str(png)],
            cwd=GUI, capture_output=True, text=True,
        )
        if r.returncode != 0:
            print(r.stdout[-500:], r.stderr[-500:], file=sys.stderr)
            return 1

        results = measure(png, len(marks))
        print(f"\n=== {theme} — min contrast {MIN_CONTRAST}:1 (`max` = most visible pixel, "
              f"`blk` = share of glyph pixels still below the line) ===")
        print(f"{'brand':22} {'tier':8} {'max':>6} {'blk':>6}  verdict")
        for m, (mx, below) in zip(marks, results):
            if mx >= MIN_CONTRAST:
                verdict = "ok"
            elif m["tier"] in OFFICIAL_COLOUR_TIERS:
                advisories.append(
                    f"{theme}: {m['id']} {mx:.2f}:1 — official colour kept (WCAG 1.4.11 exempts logotypes)"
                )
                verdict = "low, official"
            else:
                failures.append(f"{theme}: {m['id']} max contrast {mx:.2f}:1 (< {MIN_CONTRAST})")
                verdict = "INVISIBLE"
            print(f"{m['id']:22} {m['tier']:8} {mx:6.1f} {below:6.0%}  {verdict}")

    if advisories:
        print("\nbelow the line, disclosed rather than fixed — the official mark wins (WCAG 1.4.11):")
        for a in advisories:
            print(f"  · {a}")
    if failures:
        print("\nFAILED — a tint we choose ourselves is below the line:", file=sys.stderr)
        for f in failures:
            print(f"  ✗ {f}", file=sys.stderr)
        return 1
    cleared = len(marks) * len(themes) - len(advisories)
    scope = "both themes" if len(themes) == 2 else themes[0]
    print(f"\n{cleared} of {len(marks) * len(themes)} checks clear {MIN_CONTRAST}:1 in {scope}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

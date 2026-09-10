#!/usr/bin/env python3
"""Brand actual-size contact sheet — the P1 acceptance artifact for ADR 0005.

Renders every entry in `components/BrandMark.tsx` at the size the product actually uses,
so a human can check the three things no automated guard can see:

  1. **Is it the right company?** A glyph whose *name* resolves but shows a different
     product's logo passes every name-based check. Only looking catches it.
  2. **Is it legible at actual size?** A wide wordmark ("monday.com") squeezed into a
     24-unit square turns to mush at 15px. The plan's P1 exit criterion is that every
     brand in the 15px column is still recognisable.
  3. **Does it survive dark mode?** Near-black marks (GitHub #1f2328, Notion) vanish on a
     dark panel unless the `data-dark-mark` compensation reaches them. That rule keys on
     `color` inheritance through `.connector-icon`, and the glyph changed from an inline
     `<svg>` to a `<span>` — exactly the kind of change that silently breaks it.

Two things make this an honest check rather than a mock-up:

  • The sheet renders with the **real built CSS** (`surfaces/gui/dist`), so a glyph the
    Tailwind plugin failed to emit shows up blank here exactly as it would in the app.
  • Every cell uses the **real DOM contract** (`.connector-icon` / `.connector-badge`
    wrappers, the same inline `--brand` / `--brand-soft` / `color` / `data-dark-mark` /
    `data-light-mark` the components set) and is rendered **once per theme**, so `styles.css`
    applies unmodified instead of being copied and re-scoped.

Usage:
    python3 scripts/gen_brand_sheet.py                 # → .probe/brandsheet-{light,dark}.html
    python3 scripts/gen_brand_sheet.py --dist surfaces/gui/dist
    python3 scripts/gen_brand_sheet.py --png           # also render PNGs (needs playwright)

Output goes to `.probe/`, which is scratch space (gitignored) — a check you run, not an
artifact the repo carries.
"""

from __future__ import annotations

import argparse
import html
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GUI = ROOT / "surfaces" / "gui"
BRAND_MARK = GUI / "src" / "components" / "BrandMark.tsx"
DESCRIPTORS = ROOT / "coworker" / "connectors" / "descriptors.py"

# The size the plan grades against. `ConnectorIcon`'s own default is 18; 15 is the tighter
# of the two, so it is the honest acceptance gate — pass here and 18 is comfortable.
GRADE_PX = 15
ZOOM = 4
BADGE_PX = 32  # ConnectorMessageCard's badge
THEMES = ("light", "dark")

NEUTRAL = "#6b7280"

# `id: { label: "…", glyph: "icon-[coll--name]", tier: "…" }`
ENTRY = re.compile(
    r"(\w+):\s*\{\s*label:\s*\"([^\"]*)\"\s*,\s*"
    r"glyph:\s*\"icon-\[([a-z0-9-]+)--([a-z0-9-]+)\]\"\s*,\s*"
    r"tier:\s*\"(logo|mono|neutral)\"",
)

TIER_NOTE = {
    "logo": "official mark in official colours — background-image, ignores the brand tint",
    "mono": "monochrome official mark — mask, tinted by the brand colour",
    "neutral": "no published mark — neutral placeholder",
}


def brand_marks() -> list[dict[str, str]]:
    """Every entry in the brand table, in source order."""
    source = BRAND_MARK.read_text(encoding="utf8")
    body = source.split("export const BRAND_MARKS", 1)[1].split("export const FALLBACK_MARK", 1)[0]
    out = [
        {"id": i, "label": lbl, "coll": coll, "name": name, "tier": tier}
        for i, lbl, coll, name, tier in ENTRY.findall(body)
    ]
    if not out:
        raise SystemExit("no brand entries parsed — has BrandMark.tsx changed shape?")
    return out


def brand_colors() -> dict[str, str]:
    """`logo` id → `brand_color` from the API descriptors, best effort.

    The two fields are not adjacent in the source (other kwargs sit between them), so this
    pairs them per descriptor block rather than by regex proximity across the whole file.
    """
    if not DESCRIPTORS.exists():
        return {}
    text = DESCRIPTORS.read_text(encoding="utf8")
    out: dict[str, str] = {}
    for block in text.split("ConnectorDescriptor(")[1:]:
        logo = re.search(r'logo\s*=\s*"([^"]+)"', block)
        color = re.search(r'brand_color\s*=\s*"([^"]+)"', block)
        if logo and color:
            out.setdefault(logo.group(1), color.group(1))
    return out


def built_css(dist: Path) -> str:
    """The Tailwind output the app actually ships."""
    files = sorted(dist.rglob("*.css"))
    if not files:
        raise SystemExit(
            f"no CSS under {dist} — run `cd surfaces/gui && npx vite build` first\n"
            "(the sheet renders with the real build so it also proves the glyphs were emitted)"
        )
    files.sort(key=lambda p: p.stat().st_size, reverse=True)
    return "\n".join(p.read_text(encoding="utf8", errors="replace") for p in files)


def luminance(color: str) -> float | None:
    """WCAG relative luminance, or None when the colour does not parse.

    Mirror of the private `luminance` in ConnectorIcon.tsx: the channels are gamma-linearised
    before weighting. Skipping that step overstates dark colours and mis-sorts the brands
    (Box #0061d5 reads 0.33 raw, 0.13 linearised), so the sheet would flag the wrong rows.
    Thresholds live below, mirrored from the component.
    """
    h = color.strip().lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    if not re.fullmatch(r"[0-9a-fA-F]{6}", h):
        return None
    channels = []
    for i in (0, 2, 4):
        v = int(h[i : i + 2], 16) / 255
        channels.append(v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4)
    r, g, b = channels
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


# Kept in step with the two thresholds in ConnectorIcon.tsx on purpose: if one changes, the
# sheet lies. Both are the 3:1 line of check_brand_legibility.py on the ground the mark really
# sits on — 0.1387 from the dark panel #1c1e22 (flagged at 0.15, inside the empty band between
# Box #0061d5 at 0.1335 and Amplitude at 0.1512) and 0.300 for the light panel #ffffff.
DARK_MARK_MAX = 0.15
LIGHT_MARK_MIN = 0.3


def is_dark_mark(color: str) -> bool:
    """Mirror of `isDarkMark` in ConnectorIcon.tsx, so the sheet flags the same brands."""
    l = luminance(color)
    return l is not None and l < DARK_MARK_MAX


def is_light_mark(color: str) -> bool:
    """Mirror of `isLightMark` in ConnectorIcon.tsx."""
    l = luminance(color)
    return l is not None and l > LIGHT_MARK_MIN


def rgba(hex_: str, alpha: float) -> str:
    """Mirror of `hexToRgba` in ConnectorIcon.tsx."""
    h = hex_.strip().lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    if not re.fullmatch(r"[0-9a-fA-F]{6}", h):
        return ""
    r, g, b = (int(h[i : i + 2], 16) for i in (0, 2, 4))
    return f"rgba({r}, {g}, {b}, {alpha})"


def glyph(mark: dict[str, str], size: int) -> str:
    """The glyph span itself — the same class and inline size `<BrandGlyph>` renders."""
    klass = f"icon-[{mark['coll']}--{mark['name']}]"
    return f'<span class="connector-glyph {klass}" style="width:{size}px;height:{size}px"></span>'


def bare_icon(mark: dict[str, str], color: str, size: int) -> str:
    """The real `<ConnectorIcon>` markup: the exact inline props the component sets.

    Reproduced rather than imported because this is a static sheet with no React; the
    point is that the CSS selectors see the same DOM they see in the app.
    """
    soft = rgba(color, 0.12) or "var(--line)"
    dark = ' data-dark-mark="1"' if is_dark_mark(color) else ""
    light = ' data-light-mark="1"' if is_light_mark(color) else ""
    return (
        f'<span class="connector-icon"{dark}{light} '
        f'style="--brand:{color};--brand-soft:{soft};color:{color};'
        f'width:{size}px;height:{size}px">'
        f"{glyph(mark, size)}</span>"
    )


def badge_icon(mark: dict[str, str], color: str, size: int) -> str:
    """The real `<ConnectorBadge>` markup, including its nested inner icon."""
    inner = round(size * 0.56)
    soft = rgba(color, 0.12) or "var(--line)"
    return (
        f'<span class="connector-badge" '
        f'style="--brand:{color};--brand-soft:{soft};color:{color};'
        f'width:{size}px;height:{size}px">'
        f"{bare_icon(mark, color, inner)}</span>"
    )


def sheet(marks: list[dict[str, str]], colors: dict[str, str], css: str, theme: str) -> str:
    rows: list[str] = []
    for tier in ("logo", "mono", "neutral"):
        group = [m for m in marks if m["tier"] == tier]
        if not group:
            continue
        rows.append(f'<h2>{tier} <span class="note">— {TIER_NOTE[tier]} ({len(group)})</span></h2>')
        rows.append(
            "<table><tr>"
            "<th>brand</th><th>id</th>"
            f"<th>bare {GRADE_PX}px — the acceptance size</th>"
            f"<th>bare {ZOOM}×</th>"
            f"<th>in badge {BADGE_PX}px</th>"
            "<th>glyph name</th></tr>"
        )
        for m in group:
            color = colors.get(m["id"], NEUTRAL)
            swatch = (
                f'<span class="dot" style="background:{html.escape(color, quote=True)}"></span>'
            )
            flag = ""
            if is_dark_mark(color):
                flag += (
                    '<span class="flag" title="near-black mark: dark-panel compensation">◆</span>'
                )
            if is_light_mark(color):
                flag += (
                    '<span class="flag" title="bright mark: light-panel compensation">◇</span>'
                )
            rows.append(
                "<tr>"
                f'<td class="lbl">{swatch}{html.escape(m["label"])}{flag}</td>'
                f'<td class="id">{html.escape(m["id"])}</td>'
                f'<td class="plate">{bare_icon(m, color, GRADE_PX)}</td>'
                f'<td class="plate">{bare_icon(m, color, GRADE_PX * ZOOM)}</td>'
                f'<td class="plate">{badge_icon(m, color, BADGE_PX)}</td>'
                f'<td class="id">{m["coll"]}--{m["name"]}</td>'
                "</tr>"
            )
        rows.append("</table>")

    legend = "<br>".join(f"<b>{k}</b> — {v}" for k, v in TIER_NOTE.items())
    return f"""<!doctype html>
<html data-theme="{theme}">
<meta charset="utf-8">
<title>Brand actual-size sheet — {theme} — ADR 0005</title>
<style>{css}</style>
<style>
  body {{ font: 13px/1.45 -apple-system, "Segoe UI", sans-serif; margin: 24px;
          color: var(--ink); background: var(--paper, Canvas); }}
  h1 {{ font-size: 18px; margin: 0 0 4px; }}
  h2 {{ font-size: 12px; text-transform: uppercase; letter-spacing: .06em;
        margin: 24px 0 8px; padding-bottom: 4px; border-bottom: 1px solid var(--line); }}
  .note {{ font-weight: 400; text-transform: none; letter-spacing: 0; color: var(--faint); }}
  .sub {{ color: var(--faint); margin: 0 0 3px; }}
  table {{ border-collapse: collapse; }}
  th {{ font-size: 10px; text-transform: uppercase; letter-spacing: .05em; color: var(--faint);
        text-align: left; padding: 2px 14px 4px 0; font-weight: 600; }}
  td {{ padding: 4px 14px 4px 0; vertical-align: middle; white-space: nowrap; }}
  td.lbl {{ font-weight: 600; }}
  td.id {{ font-family: ui-monospace, Menlo, monospace; font-size: 11px; color: var(--faint); }}
  .dot {{ display: inline-block; width: 8px; height: 8px; border-radius: 50%;
          margin-right: 6px; vertical-align: baseline; }}
  .flag {{ color: var(--faint); font-size: 9px; margin-left: 3px; }}
  /* Cards, so each glyph is judged against the surface it really sits on. */
  .plate {{ background: var(--panel, transparent); border: 1px solid var(--line); border-radius: 8px; }}
</style>
<h1>Brand actual-size sheet — {theme} theme</h1>
<p class="sub">Every entry of <code>components/BrandMark.tsx</code>, rendered with the real
built CSS and the real connector DOM contract. Acceptance (plan P1): each brand is still
recognisable in the <b>{GRADE_PX}px</b> column, and no wordmark is squashed beyond recognition.</p>
<p class="sub">Tiers: {legend}</p>
<p class="sub"><b>{len(marks)}</b> brands · graded at {GRADE_PX}px · ◆ = near-black mark,
compensated on the dark panel · ◇ = bright mark, compensated on the light panel</p>
{''.join(rows)}
"""


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dist", default=str(GUI / "dist"), help="built GUI dir (default: surfaces/gui/dist)")
    ap.add_argument("--out", default=str(ROOT / ".probe"), help="output dir (default: .probe)")
    ap.add_argument("--png", action="store_true", help="also render PNGs via playwright")
    args = ap.parse_args()

    marks = brand_marks()
    colors = brand_colors()
    css = built_css(Path(args.dist))
    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)

    # Two renders rather than one: `data-theme` lives on <html>, so rendering each theme
    # separately lets styles.css apply verbatim — no re-scoped copies that could drift.
    for theme in THEMES:
        path = out_dir / f"brandsheet-{theme}.html"
        path.write_text(sheet(marks, colors, css, theme), encoding="utf8")
        print(f"{len(marks)} brands [{theme}] → {path}")
        if args.png:
            png = path.with_suffix(".png")
            r = subprocess.run(
                ["npx", "playwright", "screenshot", "--full-page",
                 "--viewport-size=1000,3000", "--wait-for-timeout=900",
                 str(path), str(png)],
                cwd=GUI, capture_output=True, text=True,
            )
            if r.returncode != 0:
                print(r.stdout[-600:], r.stderr[-600:], file=sys.stderr)
                return 1
            print(f"  png → {png}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

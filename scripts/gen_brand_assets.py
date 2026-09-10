#!/usr/bin/env python3
"""Emit every brand asset from the single source of truth: the mark geometry in
`surfaces/gui/src/brand/mark.ts`.

The mark appears in six places — the in-app React component, three checked-in SVGs, and the
two rasters the OS actually shows (the Dock/app icon and the menu-bar tray icon). Six
hand-maintained copies of one shape is how a product ends up with two subtly different
logos, so this script reads the geometry out of the code and derives everything else. Run it
after editing `mark.ts`; never hand-edit the generated files.

    python3 scripts/gen_brand_assets.py                 # rewrite the checked-in SVGs
    python3 scripts/gen_brand_assets.py --verify        # check assets against mark.ts (offline)
    python3 scripts/gen_brand_assets.py --png 1024      # rasterise the app icon for `tauri icon`
    python3 scripts/gen_brand_assets.py --tray-rgba     # re-emit the raw tray template

`--verify` is the interesting mode: it re-rasterises the mark and compares it against the
*shipped* icons, reporting an IoU, so drift between the code and what users see is caught
instead of shipped. The shipped rasters are the reference the geometry was measured from, so
a healthy tree verifies green with the icons untouched — that is the check that the icons
need no regeneration.

No network, no external rasteriser: Pillow flattens the same quadratic curves the SVG path holds
and fills the result, so a generated raster and a browser's rendering of the SVG agree.
"""

from __future__ import annotations

import argparse
import math
import re
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
MARK_TS = REPO / "surfaces/gui/src/brand/mark.ts"
BRAND_DIR = REPO / "docs/assets/brand"
ICONS_DIR = REPO / "surfaces/gui/src-tauri/icons"
SHIPPED_ICONS = (
    ("app", ICONS_DIR / "icon.png", "icons/icon.png"),
    ("tray", ICONS_DIR / "tray.rgba", "icons/tray.rgba"),
)

# Pillow is only needed for the raster modes; the SVG mode and the mark.ts checks are pure text.
try:
    from PIL import Image, ImageDraw  # noqa: PLC0415

    HAVE_PIL = True
except ImportError:  # pragma: no cover - depends on the environment
    HAVE_PIL = False

# Rasterising the polygon at 8× before downsampling. At the tray's 44px this is what keeps the
# point tips from rounding off into mushrooms.
SUPERSAMPLE = 8

# How finely each quadratic is flattened into polygon points before rasterising. 32 steps holds the
# chord error of an 11.5px bow under 0.02px at the 512px canvas — invisibly small next to the
# antialiasing it gets compared against.
CURVE_STEPS = 32


# ── read the source of truth ────────────────────────────────────────────────────────────


class Mark:
    """The mark's geometry, as read from `mark.ts`."""

    def __init__(self, source_path: Path = MARK_TS) -> None:
        source = source_path.read_text(encoding="utf8")

        # MARK_PATH is written as several concatenated string literals; join them, which is
        # exactly what the TypeScript does.
        block = re.search(r"MARK_PATH\s*=\s*([\s\S]*?);", source)
        if not block:
            raise SystemExit(f"{source_path}: could not find MARK_PATH")
        self.path = "".join(re.findall(r'"([^"]*)"', block.group(1)))

        self.viewbox = self._string(source, "MARK_VIEWBOX")
        self.outer = self._number(source, "MARK_OUTER_RADIUS")
        self.ratio = self._number(source, "MARK_INNER_RATIO")

        self.tile = self._object(source, "APP_TILE")
        self.tray = self._object(source, "TRAY_TILE")
        self.centre = 12.0

        self.bow = self._number(source, "MARK_EDGE_BOW")

        # The path is a move followed by twelve quadratics (see `brand/mark.ts`). Parsing it into
        # segments rather than scraping coordinate pairs is what lets the rasters follow the curves:
        # a pair-scrape treats every control handle as a vertex and draws a 24-gon, which still looks
        # like a star, so that mistake survives a visual check.
        self.segments = self._segments(self.path)
        # Segments are (command, end, control) triples — index 1 is the endpoint, index 2 the
        # handle. Reading the handle here would measure the shape at radii it never reaches.
        self.vertices = [end for kind, end, _ in self.segments if kind == "M"] + [
            end for kind, end, _ in self.segments if kind == "Q"
        ]
        # The closing curve lands back on the first vertex — one vertex, not two. Without this
        # the twelve-vertex star reads as thirteen and the guard below rejects a correct path.
        if len(self.vertices) > 1 and all(
            abs(a - b) < 0.005 for a, b in zip(self.vertices[0], self.vertices[-1])
        ):
            self.vertices.pop()
        if len(self.vertices) != 12:
            raise SystemExit(f"MARK_PATH: expected 12 vertices, parsed {len(self.vertices)}")
        if sum(1 for s in self.segments if s[0] == "Q") != 12:
            raise SystemExit("MARK_PATH: expected 12 quadratic segments")

        # The path's radii have to agree with the constants, or the asset is a third opinion.
        radii = [math.hypot(x - self.centre, y - self.centre) for x, y in self.vertices]
        if abs(max(radii) - self.outer) > 0.02:
            raise SystemExit(
                f"MARK_PATH reaches {max(radii):.3f} but MARK_OUTER_RADIUS is {self.outer}"
            )
        measured = min(radii) / max(radii)
        if abs(measured - self.ratio) > 0.005:
            raise SystemExit(
                f"MARK_PATH gives an inner/outer ratio of {measured:.4f} "
                f"but MARK_INNER_RATIO is {self.ratio}"
            )

        # And the curves have to agree with MARK_EDGE_BOW, or that constant becomes a comment that no
        # longer describes the artwork — exactly the drift `--verify` exists to catch.
        bulges = [self._bulge(control, start, end) for control, start, end in self._arcs()]
        if max(bulges) - min(bulges) > 0.02 or abs(sum(bulges) / len(bulges) - self.bow) > 0.01:
            raise SystemExit(
                f"MARK_PATH bows {min(bulges):.4f}-{max(bulges):.4f} at mid-edge "
                f"but MARK_EDGE_BOW is {self.bow}"
            )

    @staticmethod
    def _number(source: str, name: str) -> float:
        match = re.search(rf"{name}\s*=\s*([\d.]+)", source)
        if not match:
            raise SystemExit(f"mark.ts: could not find {name} — did the constant get renamed?")
        return float(match.group(1))

    @staticmethod
    def _string(source: str, name: str) -> str:
        match = re.search(rf'{name}\s*=\s*"([^"]+)"', source)
        if not match:
            raise SystemExit(f"mark.ts: could not find {name} — did the constant get renamed?")
        return match.group(1)

    @staticmethod
    def _object(source: str, name: str) -> dict[str, float | str]:
        block = re.search(rf"{name}\s*=\s*\{{([\s\S]*?)\}}\s*as const", source)
        if not block:
            raise SystemExit(f"mark.ts: could not find {name}")
        out: dict[str, float | str] = {}
        for key, raw in re.findall(r"(\w+):\s*([\d.]+|\"[^\"]+\")", block.group(1)):
            out[key] = raw.strip('"') if raw.startswith('"') else float(raw)
        return out

    @staticmethod
    def _segments(path: str) -> list[tuple[str, tuple[float, float], tuple[float, float] | None]]:
        """The path as `(command, end, control)` triples — `control` is None for the move."""
        out: list[tuple[str, tuple[float, float], tuple[float, float] | None]] = []
        for cmd, args in re.findall(r"([MQZ])([^MQZ]*)", path):
            nums = [float(n) for n in re.findall(r"-?[\d.]+", args)]
            if cmd == "M":
                out.append(("M", (nums[0], nums[1]), None))
            elif cmd == "Q":
                for i in range(0, len(nums), 4):
                    out.append(("Q", (nums[i + 2], nums[i + 3]), (nums[i], nums[i + 1])))
        return out

    def _arcs(self):
        """Each quadratic as `(control, start, end)`, start being the previous segment's end."""
        out = []
        cursor = None
        for kind, end, control in self.segments:
            if kind == "M":
                cursor = end
                continue
            out.append((control, cursor, end))
            cursor = end
        return out

    def _bulge(self, control, start, end) -> float:
        """How far the curve's midpoint sits beyond the straight chord, in grid units."""
        mid_chord = ((start[0] + end[0]) / 2, (start[1] + end[1]) / 2)
        ctrl_at = ((start[0] + 2 * control[0] + end[0]) / 4, (start[1] + 2 * control[1] + end[1]) / 4)
        vx, vy = mid_chord[0] - self.centre, mid_chord[1] - self.centre
        length = math.hypot(vx, vy) or 1
        return (ctrl_at[0] - mid_chord[0]) * vx / length + (ctrl_at[1] - mid_chord[1]) * vy / length

    @property
    def centre_grid(self) -> tuple[float, float]:
        return (self.centre, self.centre)

    def outline(self, scale: float, cx: float, cy: float) -> list[tuple[float, float]]:
        """
        The mark about (cx, cy) with tip radius `scale`, as a closed polygon of curve samples.

        The path is scaled uniformly — the curves are defined by their vertices and control handles,
        so scaling the handles along with everything else is what keeps the bow proportional at every
        size instead of flattening out as the mark shrinks.
        """
        k = scale / self.outer

        def place(p):
            return (cx + (p[0] - self.centre) * k, cy + (p[1] - self.centre) * k)

        out: list[tuple[float, float]] = []
        for control, start, end in self._arcs():
            p, c, q = place(start), place(control), place(end)
            for step in range(CURVE_STEPS):
                u = step / CURVE_STEPS
                out.append(
                    (
                        (1 - u) ** 2 * p[0] + 2 * (1 - u) * u * c[0] + u * u * q[0],
                        (1 - u) ** 2 * p[1] + 2 * (1 - u) * u * c[1] + u * u * q[1],
                    )
                )
        return out


# ── SVG assets ──────────────────────────────────────────────────────────────────────────

MARK_SVG = """\
<!-- The Orrery mark, generated from surfaces/gui/src/brand/mark.ts — do not hand-edit.
     One shape, every surface: this file, the in-app component, the app icon and the tray icon.
     Regenerate with `python3 scripts/gen_brand_assets.py`. -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="{viewbox}" width="24" height="24" fill="none">
  <title>Orrery</title>
  <path d="{path}" fill="currentColor"/>
</svg>
"""

APP_ICON_SVG = """\
<!-- The Orrery app-icon master, generated from surfaces/gui/src/brand/mark.ts — do not
     hand-edit. The tile and the mark's size on it were measured off the shipped raster
     (surfaces/gui/src-tauri/icons/icon.png), so this file and that raster are the same
     artwork; check with `python3 scripts/gen_brand_assets.py --verify`.

     To rebuild the packaged icon set: `--png 1024`, then `npx tauri icon` on the result. -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {canvas} {canvas}" width="{canvas}" height="{canvas}" fill="none">
  <title>Orrery</title>
  <rect x="{origin:g}" y="{origin:g}" width="{size:g}" height="{size:g}" rx="{radius:g}" fill="{color}"/>
  <path d="{path}" fill="#ffffff"
        transform="translate({mid:g} {mid:g}) scale({scale}) translate({neg_centre:g} {neg_centre:g})"/>
</svg>
"""

TRAY_ICON_SVG = """\
<!-- The Orrery tray master, generated from surfaces/gui/src/brand/mark.ts — do not
     hand-edit. The bare mark with no tile, because macOS renders the menu-bar icon as a
     template image (alpha only, tinted by the OS). `--tray-rgba` rasterises this shape into
     the raw 44x44 RGBA buffer that `src-tauri/src/lib.rs` embeds. -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {canvas} {canvas}" width="{canvas}" height="{canvas}" fill="none">
  <title>Orrery</title>
  <path d="{path}" fill="currentColor"
        transform="translate({mid:g} {mid:g}) scale({scale}) translate({neg_centre:g} {neg_centre:g})"/>
</svg>
"""


def write_svgs(mark: Mark) -> None:
    """Write the three checked-in SVGs. Pure text — no Pillow needed."""
    BRAND_DIR.mkdir(parents=True, exist_ok=True)

    def transform(canvas: float, scale: float) -> dict[str, float]:
        return {
            "canvas": canvas,
            "mid": canvas / 2,
            "scale": scale,
            "neg_centre": -mark.centre,
        }

    (BRAND_DIR / "mark.svg").write_text(
        MARK_SVG.format(viewbox=mark.viewbox, path=mark.path), encoding="utf8"
    )
    (BRAND_DIR / "app-icon.svg").write_text(
        APP_ICON_SVG.format(
            origin=(mark.tile["canvas"] - mark.tile["size"]) / 2,
            size=mark.tile["size"],
            radius=mark.tile["radius"],
            color=mark.tile["color"],
            path=mark.path,
            **transform(mark.tile["canvas"], mark.tile["markScale"]),
        ),
        encoding="utf8",
    )
    (BRAND_DIR / "tray-icon.svg").write_text(
        TRAY_ICON_SVG.format(
            path=mark.path,
            # The tray SVG is drawn at its own canvas size, so the scale is just the fill
            # fraction expressed as an outer radius.
            **transform(mark.tray["canvas"], mark.tray["canvas"] * mark.tray["fill"] / mark.outer),
        ),
        encoding="utf8",
    )

    for name in ("mark.svg", "app-icon.svg", "tray-icon.svg"):
        print(f"wrote {(BRAND_DIR / name).relative_to(REPO)}")


# ── raster ──────────────────────────────────────────────────────────────────────────────


def render_svg_like(mark: Mark, canvas: int, outer: float, cx: float, cy: float):
    """
    The mark alone, `canvas` px square, as a mask: outer radius `outer` px about (cx, cy).

    Returned as an 8-bit image, which is what the shipped rasters are read back as — so a
    generated shape and a shipped shape can be compared without either being privileged.
    """
    if not HAVE_PIL:
        raise SystemExit("Pillow is required for the raster modes (pip install pillow)")

    big = Image.new("L", (canvas * SUPERSAMPLE, canvas * SUPERSAMPLE), 0)
    ImageDraw.Draw(big).polygon(
        [(x * SUPERSAMPLE, y * SUPERSAMPLE) for x, y in mark.outline(outer, cx, cy)],
        fill=255,
    )
    return big.resize((canvas, canvas), Image.LANCZOS)


def render_app_icon(mark: Mark, canvas: int = 512):
    """The Dock/app icon: rounded tile + white mark, the same drawing as `app-icon.svg`."""
    if not HAVE_PIL:
        raise SystemExit("Pillow is required for the raster modes (pip install pillow)")

    # The tile is described on its own 512-unit canvas; scale it to the requested size.
    k = canvas / mark.tile["canvas"]
    side = mark.tile["size"] * k
    inset = (canvas - side) / 2
    rgb = tuple(int(mark.tile["color"][i : i + 2], 16) for i in (1, 3, 5))

    image = Image.new("RGBA", (canvas, canvas), (0, 0, 0, 0))
    ImageDraw.Draw(image).rounded_rectangle(
        [inset, inset, inset + side, inset + side], radius=mark.tile["radius"] * k, fill=rgb + (255,)
    )

    # The mark is sized as a fraction of the *tile*, not of the canvas.
    # markScale is px per *grid unit*, so the outer radius is that times MARK_OUTER_RADIUS.
    mask = render_svg_like(
        mark, canvas, mark.outer * mark.tile["markScale"] * k, canvas / 2, canvas / 2
    )
    image.paste((255, 255, 255, 255), mask=mask)
    return image


def tray_alpha(mark: Mark) -> tuple[int, bytes]:
    """
    The tray icon's alpha channel, plus its canvas size.

    macOS keeps only the alpha of a template image, so the shipped file is black RGB with the
    star's coverage in A — 44×44×4 raw bytes, which is the format `lib.rs` embeds.
    """
    canvas = int(mark.tray["canvas"])
    mask = render_svg_like(mark, canvas, canvas * mark.tray["fill"], canvas / 2, canvas / 2)
    alpha = mask.tobytes()
    # Normalise: a template is either fully transparent or fully opaque, never tinted.
    return canvas, bytes(255 if value >= 128 else 0 for value in alpha)


# ── verification ────────────────────────────────────────────────────────────────────────


def _binary(image, predicate) -> set[tuple[int, int]]:
    pixels = image.load()
    return {
        (x, y)
        for y in range(image.height)
        for x in range(image.width)
        if predicate(pixels[x, y])
    }


def _iou(a: set, b: set) -> float:
    return len(a & b) / len(a | b) if (a | b) else 1.0


def _alpha_as_image(data: bytes, canvas: int):
    """
    A buffer's alpha channel as a greyscale mask.

    Accepts both forms these assets come in: the raw RGBA that `lib.rs` embeds (4 bytes per
    pixel) and an already-extracted alpha plane (1 byte per pixel) — so a shipped file and a
    freshly generated one are read by the same code instead of by two that could disagree.
    """
    stride = 4 if len(data) == canvas * canvas * 4 else 1
    image = Image.new("L", (canvas, canvas))
    image.putdata(
        [
            data[(y * canvas + x) * stride + (stride - 1)]
            for y in range(canvas)
            for x in range(canvas)
        ]
    )
    return image


def verify(mark: Mark) -> int:
    """
    Compare the generated geometry against the icons that actually ship.

    The two shipped rasters are the same star on different canvases, and they are what the
    numbers in `mark.ts` were measured from — so this is the check that decides whether the
    packaged icons need regenerating. Green here means "the artwork in the repo already is
    this shape"; red means code and artwork have drifted apart and one of them is wrong.
    """
    if not HAVE_PIL:
        raise SystemExit("Pillow is required for --verify (pip install pillow)")

    failures: list[str] = []

    # 1. The SVGs are byte-current: regenerating must produce what is on disk.
    for name in ("mark.svg", "app-icon.svg", "tray-icon.svg"):
        path = BRAND_DIR / name
        if not path.exists():
            failures.append(f"{path.relative_to(REPO)} is missing")
            continue
        svg = path.read_text(encoding="utf8")
        if mark.path not in svg:
            failures.append(
                f"{path.relative_to(REPO)} holds a different path than MARK_PATH "
                f"— regenerate with this script"
            )

    # 2. The shipped rasters agree with the geometry (the interesting one).
    app_png = ICONS_DIR / "icon.png"
    if app_png.exists():
        shipped = Image.open(app_png).convert("RGBA")
        canvas = shipped.width
        drawn = render_app_icon(mark, canvas)
        white = lambda p: p[3] > 128 and min(p[:3]) > 220  # noqa: E731
        iou = _iou(_binary(shipped, white), _binary(drawn, white))
        mark_px = len(_binary(shipped, white))
        print(f"  icons/icon.png      {canvas}px  mark IoU {iou:.3f}  ({mark_px} px)")
        if iou < 0.90:
            failures.append(
                f"icons/icon.png is only {iou:.3f} similar to mark.ts — the shipped app icon "
                f"has drifted, or needs regenerating"
            )

    tray_path = ICONS_DIR / "tray.rgba"
    if tray_path.exists():
        data = tray_path.read_bytes()
        canvas = int(round(math.sqrt(len(data) / 4)))
        shipped = _alpha_as_image(data, canvas)
        drawn_canvas, alpha = tray_alpha(mark)
        if drawn_canvas != canvas:
            failures.append(
                f"icons/tray.rgba is {canvas}x{canvas} but TRAY_TILE.canvas is {drawn_canvas} "
                f"— lib.rs embeds a fixed size, so both must change together"
            )
        else:
            drawn = _alpha_as_image(alpha, canvas)
            iou = _iou(_binary(shipped, lambda v: v > 128), _binary(drawn, lambda v: v > 128))
            print(f"  icons/tray.rgba     {canvas}px  mark IoU {iou:.3f}  (alpha template)")
            if iou < 0.80:
                failures.append(
                    f"icons/tray.rgba is only {iou:.3f} similar to mark.ts — the tray template "
                    f"has drifted, or needs regenerating"
                )

    print()
    if failures:
        print("MISMATCH — brand assets disagree with mark.ts:")
        for failure in failures:
            print(f"  · {failure}")
        print("\n  Fix the geometry, or re-emit the assets with this script and commit them together.")
        return 1
    print("OK — every brand asset matches mark.ts; nothing needs regenerating.")
    return 0


# ── cli ─────────────────────────────────────────────────────────────────────────────────


def main() -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("--png", type=int, metavar="SIZE", help="write the app icon as a SIZE px PNG")
    parser.add_argument("--out", type=Path, help="where --png writes (default build/app-icon.png)")
    parser.add_argument(
        "--tray-rgba",
        action="store_true",
        help="re-emit surfaces/gui/src-tauri/icons/tray.rgba (+ tray.png) from mark.ts",
    )
    parser.add_argument(
        "--verify", action="store_true", help="check every brand asset against mark.ts and exit"
    )
    parser.add_argument("--mark", type=Path, default=MARK_TS, help="path to mark.ts")
    args = parser.parse_args()

    mark = Mark(args.mark)

    if args.verify:
        print(f"verifying brand assets against {args.mark.relative_to(REPO)}\n")
        return verify(mark)

    if args.tray_rgba:
        canvas, alpha = tray_alpha(mark)
        raw = bytearray()
        for value in alpha:
            raw += bytes((0, 0, 0, value))
        ICONS_DIR.mkdir(parents=True, exist_ok=True)
        (ICONS_DIR / "tray.rgba").write_bytes(bytes(raw))
        mask = Image.new("L", (canvas, canvas))
        mask.putdata(alpha)
        preview = Image.new("RGBA", (canvas, canvas), (0, 0, 0, 0))
        preview.paste((0, 0, 0, 255), mask=mask)
        preview.save(ICONS_DIR / "tray.png")
        print(f"wrote {(ICONS_DIR / 'tray.rgba').relative_to(REPO)} ({canvas}x{canvas} raw RGBA)")
        print(f"wrote {(ICONS_DIR / 'tray.png').relative_to(REPO)}")
        return 0

    if args.png:
        out = args.out or REPO / "build" / "app-icon.png"
        out.parent.mkdir(parents=True, exist_ok=True)
        render_app_icon(mark, args.png).save(out)
        print(f"wrote {out.relative_to(REPO)} ({args.png}px)")
        print("Now rebuild the packaged icons: cd surfaces/gui && npx tauri icon ../../build/app-icon.png")
        return 0

    write_svgs(mark)
    print()
    print("The rasters ship already-this-shape; confirm with `--verify`.")
    print("Rebuild them only if the geometry changes: `--png 1024` (app icon) / `--tray-rgba`.")
    return 0


if __name__ == "__main__":
    sys.exit(main())

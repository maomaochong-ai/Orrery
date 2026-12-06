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
import xml.etree.ElementTree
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
    from PIL import Image, ImageChops, ImageDraw  # noqa: PLC0415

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
        self.subpaths = int(self._number(source, "MARK_SUBPATHS"))
        self.tile = self._object(source, "APP_TILE")
        self.tray = self._object(source, "TRAY_TILE")

        # The viewBox is the grid the path is drawn on; every number below is in those units.
        vb = self.viewbox.split()
        if len(vb) != 4:
            raise SystemExit(f"MARK_VIEWBOX: expected 4 numbers, got {self.viewbox!r}")
        self.box = (float(vb[2]), float(vb[3]))

        # One flattened polygon per subpath. Curve handles are sampled rather than treated as
        # vertices: scraping every coordinate pair would draw a 24-gon wherever the glyph has a
        # curve, which still looks like a shape, so that mistake survives a visual check.
        self.polygons = self._flatten(self.path)
        if len(self.polygons) != self.subpaths:
            raise SystemExit(
                f"MARK_PATH holds {len(self.polygons)} subpaths but MARK_SUBPATHS is {self.subpaths}"
            )

        xs = [x for poly in self.polygons for x, _ in poly]
        ys = [y for poly in self.polygons for _, y in poly]
        self.bbox = (min(xs), min(ys), max(xs), max(ys))
        width, height = self.bbox[2] - self.bbox[0], self.bbox[3] - self.bbox[1]
        # Half the larger side, in grid units — the single number the rasters size against.
        self.half_extent = max(width, height) / 2
        self.centre = ((self.bbox[0] + self.bbox[2]) / 2, (self.bbox[1] + self.bbox[3]) / 2)

        # The glyph has to fit the box it is drawn on, with room for the curves to breathe, or
        # the tray and app icon clip it at some size nobody looked at.
        margin = 0.4
        if (
            self.bbox[0] < margin
            or self.bbox[1] < margin
            or self.bbox[2] > self.box[0] - margin
            or self.bbox[3] > self.box[1] - margin
        ):
            raise SystemExit(
                f"MARK_PATH's bounding box {self.bbox} does not fit {self.viewbox} with a {margin} margin"
            )
        # And it has to be centred on that box, since every consumer scales it about the box
        # centre: an off-centre glyph would sit visibly low in the Dock.
        if abs(self.centre[0] - self.box[0] / 2) > 1.0 or abs(self.centre[1] - self.box[1] / 2) > 1.0:
            raise SystemExit(
                f"MARK_PATH is centred on {self.centre}, not on the {self.viewbox} centre"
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
    def _flatten(path: str) -> list[list[tuple[float, float]]]:
        """
        The path as one closed polygon per subpath, curves sampled at CURVE_STEPS.

        Supports the absolute and relative forms of M, L, H, V, C, S, Q, T and Z — the subset
        the mark uses, plus the neighbouring commands a replaced glyph is likely to bring. An
        unsupported command (arcs) raises instead of silently drawing the wrong shape.
        """
        numbers = re.compile(r"-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?")
        tokens = re.findall(r"[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?", path)
        polys: list[list[tuple[float, float]]] = []
        current: list[tuple[float, float]] = []
        cursor = (0.0, 0.0)
        subpath_start = (0.0, 0.0)
        last_control: tuple[float, float] | None = None
        last_cmd = ""
        i = 0

        def take(n: int) -> list[float]:
            nonlocal i
            if i + n > len(tokens):
                raise SystemExit(f"MARK_PATH: ran out of arguments for {tokens[i - 1]!r}")
            out = [float(t) for t in tokens[i : i + n]]
            i += n
            return out

        def curve(p0, c1, c2, p1) -> None:
            for step in range(1, CURVE_STEPS + 1):
                u = step / CURVE_STEPS
                v = 1 - u
                current.append(
                    (
                        v**3 * p0[0] + 3 * v * v * u * c1[0] + 3 * v * u * u * c2[0] + u**3 * p1[0],
                        v**3 * p0[1] + 3 * v * v * u * c1[1] + 3 * v * u * u * c2[1] + u**3 * p1[1],
                    )
                )

        while i < len(tokens):
            token = tokens[i]
            if token.isalpha():
                cmd = token
                i += 1
            else:
                # A repeated coordinate set repeats the previous command.
                cmd = last_cmd
                if not cmd:
                    raise SystemExit("MARK_PATH: numbers before any command")

            rel = cmd.islower()
            op = cmd.upper()

            if op == "M":
                x, y = take(2)
                point = (cursor[0] + x, cursor[1] + y) if rel else (x, y)
                if current:
                    polys.append(current)
                current = [point]
                cursor = subpath_start = point
                last_control = None
                last_cmd = "L" if not rel else "l"
                continue

            if op == "Z":
                if current and current[0] != current[-1]:
                    current.append(current[0])
                polys.append(current)
                current = []
                cursor = subpath_start
                last_control = None
                last_cmd = cmd
                continue

            if not current:
                current = [cursor]

            if op == "L":
                x, y = take(2)
                cursor = (cursor[0] + x, cursor[1] + y) if rel else (x, y)
                current.append(cursor)
                last_control = None
            elif op == "H":
                (x,) = take(1)
                cursor = (cursor[0] + x if rel else x, cursor[1])
                current.append(cursor)
                last_control = None
            elif op == "V":
                (y,) = take(1)
                cursor = (cursor[0], cursor[1] + y if rel else y)
                current.append(cursor)
                last_control = None
            elif op == "C":
                x1, y1, x2, y2, x, y = take(6)
                if rel:
                    c1 = (cursor[0] + x1, cursor[1] + y1)
                    c2 = (cursor[0] + x2, cursor[1] + y2)
                    end = (cursor[0] + x, cursor[1] + y)
                else:
                    c1, c2, end = (x1, y1), (x2, y2), (x, y)
                curve(cursor, c1, c2, end)
                cursor, last_control = end, c2
            elif op == "S":
                x2, y2, x, y = take(4)
                c2 = (cursor[0] + x2, cursor[1] + y2) if rel else (x2, y2)
                end = (cursor[0] + x, cursor[1] + y) if rel else (x, y)
                if last_control is not None and last_cmd.upper() in ("C", "S"):
                    c1 = (2 * cursor[0] - last_control[0], 2 * cursor[1] - last_control[1])
                else:
                    c1 = cursor
                curve(cursor, c1, c2, end)
                cursor, last_control = end, c2
            elif op == "Q":
                x1, y1, x, y = take(4)
                if rel:
                    c1 = (cursor[0] + x1, cursor[1] + y1)
                    end = (cursor[0] + x, cursor[1] + y)
                else:
                    c1, end = (x1, y1), (x, y)
                for step in range(1, CURVE_STEPS + 1):
                    u = step / CURVE_STEPS
                    v = 1 - u
                    current.append(
                        (
                            v * v * cursor[0] + 2 * v * u * c1[0] + u * u * end[0],
                            v * v * cursor[1] + 2 * v * u * c1[1] + u * u * end[1],
                        )
                    )
                cursor, last_control = end, c1
            elif op == "T":
                x, y = take(2)
                end = (cursor[0] + x, cursor[1] + y) if rel else (x, y)
                if last_control is not None and last_cmd.upper() in ("Q", "T"):
                    c1 = (2 * cursor[0] - last_control[0], 2 * cursor[1] - last_control[1])
                else:
                    c1 = cursor
                for step in range(1, CURVE_STEPS + 1):
                    u = step / CURVE_STEPS
                    v = 1 - u
                    current.append(
                        (
                            v * v * cursor[0] + 2 * v * u * c1[0] + u * u * end[0],
                            v * v * cursor[1] + 2 * v * u * c1[1] + u * u * end[1],
                        )
                    )
                cursor, last_control = end, c1
            else:
                raise SystemExit(f"MARK_PATH: unsupported command {cmd!r} — extend _flatten first")

            last_cmd = cmd

        if current:
            polys.append(current)
        return polys

    @property
    def centre_grid(self) -> tuple[float, float]:
        return self.centre

    def outline(self, px_per_unit: float, cx: float, cy: float) -> list[list[tuple[float, float]]]:
        """The mark about (cx, cy), one polygon per subpath, at `px_per_unit` pixels per unit."""
        return [
            [(cx + (x - self.centre[0]) * px_per_unit, cy + (y - self.centre[1]) * px_per_unit) for x, y in poly]
            for poly in self.polygons
        ]


# ── SVG assets ──────────────────────────────────────────────────────────────────────────

MARK_SVG = """\
<!-- The Orrery mark, generated from surfaces/gui/src/brand/mark.ts — do not hand-edit.
     One shape, every surface: this file, the in-app component, the app icon and the tray icon.
     Regenerate with `python3 scripts/gen_brand_assets.py`.

     Filled with the brand accent rather than `currentColor`: this file is read as an `<img>` in
     the README, where `currentColor` resolves to black and disappears on GitHub's dark theme.
     The in-app mark keeps `currentColor` (components/AppMark.tsx) so it follows the UI theme. -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="{viewbox}" width="24" height="24" fill="none">
  <title>Orrery</title>
  <path d="{path}" fill="#2563eb"/>
</svg>
"""

APP_ICON_SVG = """\
<!-- The Orrery app-icon master, generated from surfaces/gui/src/brand/mark.ts — do not
     hand-edit. The tile and the mark's size on it were measured off the shipped raster
     (surfaces/gui/src-tauri/icons/icon.png), so this file and that raster are the same
     artwork; check it with the verify mode of `scripts/gen_brand_assets.py`.

     To rebuild the packaged icon set: run it in png mode at 1024, then `npx tauri icon` on the
     result. (Command flags are spelled out in the script's own usage text: an XML comment may not
     contain a double hyphen, so they cannot be written here.) -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {canvas:g} {canvas:g}" width="{canvas:g}" height="{canvas:g}" fill="none">
  <title>Orrery</title>
  <rect x="{origin:g}" y="{origin:g}" width="{size:g}" height="{size:g}" rx="{radius:g}" fill="{color}"/>
  <path d="{path}" fill="#ffffff"
        transform="translate({mid:g} {mid:g}) scale({scale}) translate({ncx:g} {ncy:g})"/>
</svg>
"""

TRAY_ICON_SVG = """\
<!-- The Orrery tray master, generated from surfaces/gui/src/brand/mark.ts — do not
     hand-edit. The bare mark with no tile, because macOS renders the menu-bar icon as a
     template image (alpha only, tinted by the OS). The tray-rgba mode rasterises this shape into
     the raw 44x44 RGBA buffer that `src-tauri/src/lib.rs` embeds. (Flags live in the script's
     usage text: an XML comment may not contain a double hyphen.) -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {canvas:g} {canvas:g}" width="{canvas:g}" height="{canvas:g}" fill="none">
  <title>Orrery</title>
  <path d="{path}" fill="currentColor"
        transform="translate({mid:g} {mid:g}) scale({scale}) translate({ncx:g} {ncy:g})"/>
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
            "ncx": -mark.centre[0],
            "ncy": -mark.centre[1],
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
            # The tray SVG is drawn at its own canvas size, so the scale is the fill fraction
            # expressed against the glyph's own half-extent.
            **transform(
                mark.tray["canvas"], mark.tray["canvas"] * mark.tray["fill"] / mark.half_extent
            ),
        ),
        encoding="utf8",
    )

    for name in ("mark.svg", "app-icon.svg", "tray-icon.svg"):
        print(f"wrote {(BRAND_DIR / name).relative_to(REPO)}")


# ── raster ──────────────────────────────────────────────────────────────────────────────


def render_mark(mark: Mark, canvas: int, px_per_unit: float, cx: float, cy: float):
    """
    The mark alone, `canvas` px square, as a mask at `px_per_unit` pixels per grid unit.

    Subpaths are filled separately and unioned rather than concatenated into one polygon: the
    glyph's bodies and orbit ring are disjoint, and a single polygon would draw a connecting
    sliver wherever two subpaths happen to share an edge. Returned as an 8-bit image, which is
    what the shipped rasters are read back as — so a generated shape and a shipped shape can be
    compared without either being privileged.
    """
    if not HAVE_PIL:
        raise SystemExit("Pillow is required for the raster modes (pip install pillow)")

    big = Image.new("L", (canvas * SUPERSAMPLE, canvas * SUPERSAMPLE), 0)
    for polygon in mark.outline(px_per_unit * SUPERSAMPLE, cx * SUPERSAMPLE, cy * SUPERSAMPLE):
        layer = Image.new("L", big.size, 0)
        ImageDraw.Draw(layer).polygon(polygon, fill=255)
        # Union, not XOR: the glyph's subpaths are solid and disjoint, and a hole would have to
        # be modelled explicitly rather than inferred from overlap.
        big = ImageChops.lighter(big, layer)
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

    # markScale is px per *grid unit*, so the glyph's size follows it directly.
    mask = render_mark(mark, canvas, mark.tile["markScale"] * k, canvas / 2, canvas / 2)
    image.paste((255, 255, 255, 255), mask=mask)
    return image


def tray_alpha(mark: Mark) -> tuple[int, bytes]:
    """
    The tray icon's alpha channel, plus its canvas size.

    macOS keeps only the alpha of a template image, so the shipped file is black RGB with the
    star's coverage in A — 44×44×4 raw bytes, which is the format `lib.rs` embeds.
    """
    canvas = int(mark.tray["canvas"])
    px_per_unit = canvas * mark.tray["fill"] / mark.half_extent
    mask = render_mark(mark, canvas, px_per_unit, canvas / 2, canvas / 2)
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

    # 1. The SVGs are byte-current and parse as XML.
    #
    # The parse is not ceremony: an XML comment may not contain `--`, so writing a flag like
    # `--verify` into the header makes the file XML-invalid. Browsers are lenient, so the file
    # still renders in a `<img>` — but strict consumers (rsvg, ImageMagick, most thumbnailers,
    # the OS previewer) refuse it, and nothing here would have noticed.
    for name in ("mark.svg", "app-icon.svg", "tray-icon.svg"):
        path = BRAND_DIR / name
        if not path.exists():
            failures.append(f"{path.relative_to(REPO)} is missing")
            continue
        svg = path.read_text(encoding="utf8")
        try:
            xml.etree.ElementTree.fromstring(svg)
        except xml.etree.ElementTree.ParseError as error:
            failures.append(
                f"{path.relative_to(REPO)} is not valid XML ({error}) — most likely a double "
                f"hyphen inside the header comment"
            )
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

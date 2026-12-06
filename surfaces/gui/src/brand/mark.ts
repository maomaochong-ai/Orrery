// The Orrery mark — the orbit glyph the product is drawn with, everywhere.
//
// This is BRAND, not an interface icon, which is why it lives here and not in
// `components/Icon.tsx`: interface icons come from the Iconify `solar` set and may be
// swapped freely, whereas this shape is ours and is the one thing that must stay identical
// everywhere it appears (titlebar, boot splash, About dialog, app icon, tray icon).
//
// PROVENANCE. The shape is `material-symbols:orbit-rounded` from Google's Material Symbols
// (Apache-2.0), chosen because it is the only permissively-licensed glyph in the published
// sets that says "orrery" at 16px: bodies on an orbit, not a generic ringed planet. The
// geometry is copied verbatim — it is NOT redrawn — so the licence notice travels with it;
// see the third-party section of the repository `LICENSE`. A mark derived from an Apache-2.0 glyph must
// keep that notice, which is why `MARK_SOURCE` / `MARK_LICENSE` are exported constants and
// asserted by `brand/mark.test.ts` rather than living in a comment nobody reads.
//
// The previous mark was a bespoke six-point star measured off the shipped 512px raster. It was
// replaced on 2026-12-06 (see `docs/adr/0006-brand-mark-orbit-glyph.md`); the measurement-based
// guards went with it, because the numbers they pinned described artwork that no longer ships.
//
// Consumers, all generated from this one file:
//   · components/AppMark.tsx            React, in-app (splash, titlebar, About)
//   · docs/assets/brand/mark.svg        the bare mark, for docs and design work
//   · docs/assets/brand/app-icon.svg    the app-icon master (tile + mark)
//   · docs/assets/brand/tray-icon.svg   the tray master (bare mark, fill-to-box)
//   · surfaces/gui/src-tauri/icons/*    the shipped rasters, re-emitted by
//                                       `scripts/gen_brand_assets.py`
//
// `brand/mark.test.ts` asserts the guardable properties (viewBox, subpath count, the
// bounding box fitting the 24-unit grid with margin, the asset/constant agreement) and
// `scripts/gen_brand_assets.py --verify` fails when a shipped asset and this file disagree.

/** The 24-unit grid the mark is drawn on, shared with `components/Icon.tsx`. */
export const MARK_VIEWBOX = "0 0 24 24";

/**
 * The mark, as one path with three closed subpaths: two orbiting bodies and the orbit ring.
 *
 * Copied verbatim from `material-symbols:orbit-rounded`, which draws on the same 24-unit grid
 * this file uses. The commands are a mix of absolute and relative (`M`, `m`, `q`, `t`, `T`,
 * `v`); both the TypeScript guard and `scripts/gen_brand_assets.py` parse them, so the path may
 * not be re-spelled in a form only one of the two understands.
 */
export const MARK_PATH =
  "M6 21.5q-1.45 0-2.475-1.025T2.5 18t1.025-2.475T6 14.5t2.475 1.025T9.5 18q0 .55-.162 1.063" +
  "t-.488.962v-.675q.75.325 1.55.488T12 20q3.075 0 5.313-2t2.612-4.975q.05-.425.35-.725" +
  "T21 12t.713.3t.237.725q-.4 3.8-3.225 6.388T12 22q-1.125 0-2.2-.238t-2.075-.712q-.4.225" +
  "-.837.338T6 21.5m6-6q-1.45 0-2.475-1.025T8.5 12t1.025-2.475T12 8.5t2.475 1.025T15.5 12" +
  "t-1.025 2.475T12 15.5M12 4Q8.925 4 6.688 6t-2.613 4.975q-.05.425-.35.725T3 12t-.712-.3" +
  "t-.238-.725q.4-3.8 3.225-6.387T12 2q1.125 0 2.2.238t2.075.712q.4-.225.838-.338T18 2.5" +
  "q1.45 0 2.475 1.025T21.5 6t-1.025 2.475T18 9.5t-2.475-1.025T14.5 6q0-.55.163-1.062" +
  "t.487-.963v.675q-.75-.325-1.55-.488T12 4";

/**
 * How many closed subpaths `MARK_PATH` holds.
 *
 * Exported so the guard reads it instead of hard-coding a copy: a path edited down to two
 * subpaths still renders, it just renders a different logo, and that is the class of drift a
 * screenshot review misses.
 */
export const MARK_SUBPATHS = 3;

/** Where the glyph came from, in the icon set's own `prefix:name` spelling. */
export const MARK_SOURCE = "material-symbols:orbit-rounded";

/** The licence the glyph ships under. Apache-2.0 requires the notice to travel with it. */
export const MARK_LICENSE = "Apache-2.0";

/** The mark as a colourless SVG document — the same shape the checked-in asset holds. */
export const MARK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${MARK_VIEWBOX}"><path d="${MARK_PATH}" fill="currentColor"/></svg>`;

/**
 * The app-icon master: the blue rounded tile the mark sits on, measured off
 * `src-tauri/icons/icon.png` and expressed on that raster's own 512 unit canvas.
 *
 * The tile is unchanged from the previous mark — a 425 unit square inset 43 units from every
 * edge (83.0% of the canvas — a full-bleed tile looks cramped beside macOS's own icons), with a
 * 95 unit corner radius (~22% of the tile). Only the glyph on it changed.
 */
export const APP_TILE = {
  canvas: 512,
  size: 425,
  /** Corner radius, canvas units. */
  radius: 95,
  /** Tailwind blue-600 — the product accent. */
  color: "#2563eb",
  /**
   * px per grid unit for the mark drawn on this tile.
   *
   * Kept at the previous mark's value (12.431) so the new glyph occupies the same optical
   * area: the star spanned 20.4 units tip to tip, the orbit glyph spans 19.5, so the eye reads
   * the same icon size on the Dock rather than a mark that suddenly grew or shrank.
   */
  markScale: 12.431,
} as const;

/**
 * The tray master — the bare mark, no tile, sized for the menu bar.
 *
 * 44px square, because that is the buffer `src-tauri/src/lib.rs` embeds; the format is raw
 * RGBA and the file is declared a macOS template, so only its alpha ships. The mark's bounding
 * box half-extent fills 38.3% of the box — a menu-bar icon is drawn at 16–22px, so unlike the
 * app icon it scales to fill rather than to sit with padding.
 */
export const TRAY_TILE = {
  canvas: 44,
  /** Bounding-box half-extent as a fraction of the canvas. */
  fill: 0.383,
} as const;

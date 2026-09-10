// The Orrery mark — the 6-point star that stands for the product.
//
// This is BRAND, not an interface icon, which is why it lives here and not in
// `components/Icon.tsx`: interface icons come from the Iconify `solar` set and may be
// swapped freely, whereas this shape is ours and is the one thing that must stay identical
// everywhere it appears (titlebar, boot splash, About dialog, app icon, tray icon).
//
// THE SHIPPED ICONS ARE THE REFERENCE. The numbers below were measured off them by walking a
// ray out from the centre to the ink boundary at sub-pixel steps, every degree:
//
//   src-tauri/icons/icon.png    512px Dock/app icon, white ink on a blue tile
//   src-tauri/icons/tray.rgba    44px macOS menu-bar template: pure alpha, no colour
//
//   tips          six, at 0°, 60°, 120°, 180°, 240°, 300° — an outer point on the +x axis,
//                 not a notch. The app icon measures 126.8px at every tip (±0.4px across the
//                 six) and 36.6px at every notch, so the orientation is measured, not assumed.
//                 Independently: the mark's ink is 254px wide and 220px tall, and
//                 220/254 = 0.866 = √3/2 — which is exactly what six tips at 60° spacing
//                 with one on the +x axis must measure.
//   inner/outer   36.6 / 126.8 = 0.289. This is what makes the points read as points: 0.58
//                 would be a Star of David and 0.9 a hexagon, while this is a slim star.
//                 Measure it on the 512px source, not the tray — at 44px the reflex vertex
//                 cannot be resolved and the same shape reads as 0.40.
//   size          126.8px on the 425px tile = 29.8% of the tile's side
//
// The edges are not straight. Measured the same way, each edge bows outward by 11.5px at 512px
// (9.0% of the tip radius): the arms are fullest at mid-edge and taper back to the vertices. That
// is what makes the points read as sharpened rather than drawn with a ruler, and it is the one
// thing the first version of this file got wrong — it shipped straight edges and, for that reason
// alone, fell short of the raster near every tip.
//
// So the shape is twelve vertices joined by twelve quadratic curves, not a polygon. Each curve's
// midpoint is pushed MARK_EDGE_BOW straight out from its chord, which reproduces the shipped
// raster at IoU 0.978 — a residual of about one pixel at 512px, or 0.08px at the 16px the menu bar
// draws it. Straight edges scored 0.836 on the same measurement. It is still unambiguously "six
// points and six notches": the twelve vertices are exact, only the paths between them curve, and
// the bounding box still measures √3/2.
// See `brand/mark.test.ts`.
//
// Consumers, all generated from this one file:
//   · components/AppMark.tsx            React, in-app (splash, titlebar, About)
//   · docs/assets/brand/mark.svg        the bare mark, for docs and design work
//   · docs/assets/brand/app-icon.svg    the app-icon master (tile + mark)
//   · docs/assets/brand/tray-icon.svg   the tray master (bare mark, fill-to-box)
//   · surfaces/gui/src-tauri/icons/*    the shipped rasters, re-emitted by
//                                       `scripts/gen_brand_assets.py`
//
// `brand/mark.test.ts` asserts the guardable properties (six points, six notches, point
// symmetry, the 0.29 ratio), and `scripts/gen_brand_assets.py --verify` fails when a
// shipped asset and this file disagree.

/** The 24-unit grid the mark is drawn on, shared with `components/Icon.tsx`. */
export const MARK_VIEWBOX = "0 0 24 24";

/**
 * Outer radius, in grid units — the mark's furthest extent from the centre.
 *
 * 10.2 of the 24-unit box rather than 12: the padding keeps the mark from touching
 * neighbouring glyphs when it sits in a tight row of interface icons.
 */
export const MARK_OUTER_RADIUS = 10.2;

/**
 * Notch radius ÷ outer radius, measured off the 512px app icon (see the header).
 *
 * Exported as a named constant because it is the one number that decides whether the shape
 * reads as a star at all, so the test asserts it instead of hard-coding a copy.
 */
export const MARK_INNER_RATIO = 0.28;

/**
 * How far each edge bows out from the straight chord between its two vertices, in grid units.
 *
 * 11.5px of outward deviation at mid-edge on the 512px raster — 9.0% of the 127.7px tip radius,
 * i.e. 0.9186 here. It is the difference between a star whose points look sharpened and one drawn
 * with a ruler. Set it to 0 and the mark becomes that polygon again: still recognisably a star,
 * but no longer the star in the Dock, which is why the test pins it.
 */
export const MARK_EDGE_BOW = 0.9186;

/**
 * The 6-point star, as one closed path.
 *
 * Twelve vertices alternating around the centre (12, 12), counter-clockwise from the +x axis: six
 * tips on the radius-10.2 circle, six notches on the radius-2.856 circle, joined by quadratic
 * curves that bow MARK_EDGE_BOW outward. Coordinates are rounded to 2dp — the shape is only ever
 * displayed at 13-1024px, and the 2dp grid keeps it point-symmetric exactly, which absolute
 * floats would not. That symmetry is asserted by the test, not taken on faith.
 */
export const MARK_PATH =
  "M22.20 12.00 Q20.16 12.92 14.47 13.43 Q16.88 18.61 17.10 20.83 " +
  "Q15.28 19.53 12.00 14.86 Q8.72 19.53 6.90 20.83 Q7.12 18.61 9.53 13.43 " +
  "Q3.84 12.92 1.80 12.00 Q3.84 11.08 9.53 10.57 Q7.12 5.39 6.90 3.17 " +
  "Q8.72 4.47 12.00 9.14 Q15.28 4.47 17.10 3.17 Q16.88 5.39 14.47 10.57 " +
  "Q20.16 11.08 22.20 12.00 Z";

/** The mark as a colourless SVG document — the same shape the checked-in asset holds. */
export const MARK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${MARK_VIEWBOX}"><path d="${MARK_PATH}" fill="currentColor"/></svg>`;

/**
 * The app-icon master: the blue rounded tile the mark sits on, measured off
 * `src-tauri/icons/icon.png` and expressed on that raster's own 512 unit canvas.
 *
 * The tile is a 425 unit square inset 43 units from every edge (83.0% of the canvas — a
 * full-bleed tile looks cramped beside macOS's own icons), with a 95 unit corner radius
 * (~22% of the tile). The mark then occupies 29.8% of the tile's side, i.e. an outer radius
 * of 126.8px on the shipped raster.
 */
export const APP_TILE = {
  canvas: 512,
  size: 425,
  /** Corner radius, canvas units. */
  radius: 95,
  /** Tailwind blue-600 — the product accent. */
  color: "#2563eb",
  /** px per grid unit for the mark drawn on this tile: 126.8 / 10.2. */
  markScale: 12.431,
} as const;

/**
 * The tray master — the bare mark, no tile, sized for the menu bar.
 *
 * 44px square, because that is the buffer `src-tauri/src/lib.rs` embeds; the format is raw
 * RGBA and the file is declared a macOS template, so only its alpha ships. The star fills
 * 38.3% of the box (an outer radius of 16.87px) — a menu-bar icon is drawn at 16–22px, so
 * unlike the app icon it scales to fill rather than to sit with padding.
 */
export const TRAY_TILE = {
  canvas: 44,
  /** Outer radius as a fraction of the canvas. */
  fill: 0.383,
} as const;

// <ConnectorIcon> / <ConnectorBadge> — render a connector's logo (from the brand mark table in
// components/BrandMark.tsx, keyed by the API's `logo` id) tinted with its `brand_color`. The brand
// color comes from the API data via the prop, so the descriptor is the single source of truth (no
// hardcoded per-connector CSS table). An unknown / empty `logo` id falls back to a neutral plug
// glyph while keeping the provided color.
//
// Mirrors the mock's `data-brand` → `var(--brand)` tinting, but `--brand` (and the derived
// `--brand-soft` used for the badge tint) are set inline from the prop rather than from CSS.

import type { CSSProperties } from "react";
import { BrandGlyph, resolveBrand } from "../components/BrandMark";

export const NEUTRAL = "#6b7280"; // fallback gray, matches the descriptor default

/** Anything carrying the API connector visuals — the full `Connector` is structurally assignable. */
export interface ConnectorVisual {
  logo?: string;
  brand_color?: string;
  title?: string;
  label?: string;
}

/** Convert a `#rgb` / `#rrggbb` hex to an `rgba()` string at `alpha`; '' on malformed input. */
export function hexToRgba(hex: string, alpha: number): string {
  let h = hex.trim().replace(/^#/, "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return "";
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Inline brand custom props: `--brand` (the logo color) + `--brand-soft` (a faint tinted bg). */
function brandVars(color: string): CSSProperties {
  const soft = hexToRgba(color, 0.12) || "var(--line)";
  return { ["--brand"]: color, ["--brand-soft"]: soft, color } as CSSProperties;
}

function visualColor(connector: ConnectorVisual): string {
  return (connector.brand_color || "").trim() || NEUTRAL;
}

/** WCAG relative luminance of a `#rgb` / `#rrggbb` colour, or null when it does not parse.
 *
 * The channels are gamma-linearised before weighting, as WCAG defines it. Weighting the raw
 * sRGB values — what shipped first — systematically overstates dark colours, which pushed
 * marks to the wrong side of the threshold: Box #0061d5 reads 0.33 unlinearised and 0.13
 * linearised, so it never got the dark-mode compensation and measured 2.92:1 on the panel.
 * `scripts/check_brand_legibility.py` recomputes this number in Python. */
function luminance(color: string): number | null {
  let h = color.trim().replace(/^#/, "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(h.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/* Both thresholds are the 3:1 line of `scripts/check_brand_legibility.py`, evaluated on the
 * ground the mark actually sits on — measured, not eyeballed:
 *
 *   dark  panel #1c1e22 → L = 0.0129; a mark falls below 3:1 when L < 3.0*(L+0.05)-0.05 = 0.1387.
 *         We flag at 0.15 because the table is empty between Box #0061d5 (0.1335) and Amplitude
 *         (0.1512, logo tier — never tinted): any threshold from 0.1387 to 0.1512 flips the exact
 *         same marks, so the margin against rounding costs nothing.
 *   light panel #ffffff → L = 1.0; a mark falls below 3:1 when L > (1.05/3.0)-0.05 = 0.300 —
 *         which lands in the measured gap between Asana (0.2987) and Salesforce (0.3087).
 *
 * Between the two thresholds a mark clears 3:1 on both grounds unaided and keeps its own
 * colour — which is most of the table.
 */
const DARK_MARK_MAX = 0.15;
const LIGHT_MARK_MIN = 0.3;

/** Marks too dark for the dark panel. Not only near-black ink (GitHub #1f2328, Zendesk
 * #03363d): saturated mid-dark brands land under 3:1 too once the luminance is real — Box
 * #0061d5 measures 2.92:1 on the panel, Datadog #632ca6 well below it. Flag them so dark-mode
 * CSS can compensate: bare icons get their mark mixed toward the theme ink; badges instead sit
 * on a light plate (styles.css), where the original mark is correct as drawn. */
export function isDarkMark(color: string): boolean {
  const l = luminance(color);
  return l !== null && l < DARK_MARK_MAX;
}

/** The mirror case: a bright brand mark is the one that vanishes in the light theme, and there
 * is no plate to hide behind — the light panel IS the bright ground. Apollo #fbbf24 measures
 * 1.67:1 there, Canva #00c4cc 2.15:1, HubSpot #ff7a59 2.57:1, the generic browser mark #0ea5e9
 * 2.77:1. Flag it so light-theme CSS can mix the mark toward the dark ink — the same mechanism,
 * pointed the other way. */
export function isLightMark(color: string): boolean {
  const l = luminance(color);
  return l !== null && l > LIGHT_MARK_MIN;
}

function visualLabel(connector: ConnectorVisual, fallbackLabel: string, title?: string): string {
  return title ?? connector.label ?? connector.title ?? fallbackLabel;
}

/** Bare logo glyph, brand-tinted. */
export function ConnectorIcon({
  connector,
  size = 18,
  title,
}: {
  connector: ConnectorVisual;
  size?: number;
  title?: string;
}) {
  const color = visualColor(connector);
  const { key, mark } = resolveBrand(connector.logo);
  const label = visualLabel(connector, mark.label, title);
  return (
    <span
      className="connector-icon"
      data-logo={key}
      data-brand={key}
      data-dark-mark={isDarkMark(color) || undefined}
      data-light-mark={isLightMark(color) || undefined}
      role="img"
      aria-label={label}
      title={label}
      style={{ ...brandVars(color), width: size, height: size }}
    >
      <BrandGlyph id={key} size={size} className="connector-glyph" />
    </span>
  );
}

/** Rounded-square avatar: brand-soft background + brand-tinted glyph (mock's `.src-badge`). */
export function ConnectorBadge({
  connector,
  size = 32,
  title,
}: {
  connector: ConnectorVisual;
  size?: number;
  title?: string;
}) {
  const color = visualColor(connector);
  const { key, mark } = resolveBrand(connector.logo);
  const label = visualLabel(connector, mark.label, title);
  return (
    <span
      className="connector-badge"
      data-logo={key}
      data-brand={key}
      role="img"
      aria-label={label}
      title={label}
      style={{ ...brandVars(color), width: size, height: size }}
    >
      <ConnectorIcon connector={connector} size={Math.round(size * 0.56)} title={label} />
    </span>
  );
}

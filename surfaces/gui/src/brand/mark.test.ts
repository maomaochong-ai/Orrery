// The product mark's geometry guard — the numbers in `mark.ts` are load-bearing.
//
// They were measured off the shipped app icon (`src-tauri/icons/icon.png`) and the tray icon
// (`src-tauri/icons/tray.rgba`), which are the same star. Those rasters are what users already
// have in their Dock and menu bar, so the in-app mark has to keep matching them: "no icon churn"
// is only true while this file and this test agree with that measurement.
//
// What is worth asserting is not the exact coordinates (any 6-point star is fine) but the
// properties that make it *this* star: six points, six notches, point-symmetric about the centre,
// and the measured inner/outer ratio. Drift in any of those turns the mark into a different logo
// — which is exactly the failure a screenshot review does not catch.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { APP_TILE, MARK_INNER_RATIO, MARK_OUTER_RADIUS, MARK_PATH, MARK_SVG, MARK_VIEWBOX } from "./mark";

const CWD = (globalThis as { process?: { cwd(): string } }).process?.cwd() ?? "";

/** Walk up from the vitest cwd to a repo-root-relative path. */
function findUp(rel: string): string | null {
  let dir = CWD;
  for (let i = 0; i < 6; i += 1) {
    const candidate = join(dir, rel);
    if (existsSync(candidate)) return candidate;
    const parent = join(dir, "..");
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

/**
 * The path's on-curve points, in order: the `M` target and each command's endpoint.
 *
 * Control points are deliberately skipped. They are handles, not vertices — scraping every
 * coordinate pair would report 24 "vertices" for this path and place half of them at radii the shape
 * never reaches, so the very properties this test exists to check would be measured against the
 * wrong geometry. The closing curve lands back on the first point, which is dropped rather than
 * counted twice: it is one vertex, not two.
 */
function vertices(path: string): [number, number][] {
  const out: [number, number][] = [];
  for (const [, cmd, args] of path.matchAll(/([MLQ])([^MLQZ]*)/g)) {
    const nums = (args.match(/-?[\d.]+/g) ?? []).map(Number);
    if (cmd === "M" || cmd === "L") out.push([nums[0], nums[1]]);
    // Q takes two pairs — control, then endpoint; keep only the endpoint.
    else for (let i = 2; i < nums.length; i += 4) out.push([nums[i], nums[i + 1]]);
  }
  // A closed path ends where it began; keep the vertex once.
  const [fx, fy] = out[0];
  const [lx, ly] = out[out.length - 1];
  if (out.length > 1 && near1(fx, lx) && near1(fy, ly)) out.pop();
  return out;
}

/** Two coordinates equal to the 2dp the path is written at. */
function near1(a: number, b: number): boolean {
  return Math.abs(a - b) < 0.005;
}

const CENTRE = 12;
/** Read from `mark.ts`, not repeated: a hard-coded copy is how test and shape drift apart. */
const INNER_RATIO = MARK_INNER_RATIO;
const VERTICES = vertices(MARK_PATH);
const RADII = VERTICES.map(([x, y]) => Math.hypot(x - CENTRE, y - CENTRE));
const near = (a: number, b: number) => Math.abs(a - b) < 0.05;

describe("the product mark is the 6-point star shipped in the app icon", () => {
  it("is drawn on the shared 24-unit grid", () => {
    expect(MARK_VIEWBOX).toBe("0 0 24 24");
    expect(MARK_OUTER_RADIUS).toBe(10.2);
  });

  it("has six points and six notches, alternating", () => {
    const wrong: string[] = [];
    if (VERTICES.length !== 12) wrong.push(`expected 12 vertices, got ${VERTICES.length}`);
    VERTICES.forEach((_, i) => {
      const isOuter = near(RADII[i], MARK_OUTER_RADIUS);
      const isInner = near(RADII[i], MARK_OUTER_RADIUS * INNER_RATIO);
      if (!isOuter && !isInner) wrong.push(`vertex ${i} is on no measured radius`);
      if (isOuter !== (i % 2 === 0)) wrong.push(`vertex ${i} is a ${isOuter ? "point" : "notch"}`);
    });
    expect(wrong).toEqual([]);
  });

  it("keeps the measured inner/outer ratio (0.283 off the shipped raster, shipped as 0.29)", () => {
    expect(Math.min(...RADII) / Math.max(...RADII)).toBeCloseTo(INNER_RATIO, 3);
  });

  it("is point-symmetric about the centre — what makes it a star, not a blob", () => {
    const orphaned = VERTICES.filter(
      ([x, y]) =>
        !VERTICES.some(
          ([ox, oy]) => Math.abs(ox - (2 * CENTRE - x)) < 0.02 && Math.abs(oy - (2 * CENTRE - y)) < 0.02,
        ),
    ).map(([x, y]) => `(${x}, ${y})`);
    expect(orphaned).toEqual([]);
  });

  it("matches the checked-in asset, so docs and app cannot drift apart", () => {
    const path = findUp(join("docs", "assets", "brand", "mark.svg"));
    expect(path).toBeTruthy();
    const svg = readFileSync(path as string, "utf8");
    // The asset is generated from this path; if they disagree one of them was edited by hand.
    expect(svg.includes(MARK_PATH)).toBe(true);
    expect(svg.includes(`viewBox="${MARK_VIEWBOX}"`)).toBe(true);
  });

  it("keeps the app-icon master proportional to the shipped raster", () => {
    // Measured off `src-tauri/icons/icon.png` (the icon users already have in their Dock): the mark's
    // white ink is 254px wide and 220px tall, so the tip radius is 254/2 = 127.0px on a 425px tile —
    // 0.2988 of its side. (220/254 = 0.866 = √3/2, which is what a 6-point star with a tip on the +x
    // axis must measure; that ratio is asserted below.) The master has to keep that proportion,
    // otherwise the in-app mark and the Dock icon stop being the same mark at the same weight.
    const master = (MARK_OUTER_RADIUS * APP_TILE.markScale) / APP_TILE.size;
    expect(Math.abs(master - 127.0 / 425)).toBeLessThan(0.01);
    // And the checked-in asset is that same tile, not a second opinion about it.
    const path = findUp(join("docs", "assets", "brand", "app-icon.svg"));
    expect(path).toBeTruthy();
    const svg = readFileSync(path as string, "utf8");
    expect(svg.includes(`width="${APP_TILE.size}"`)).toBe(true);
    expect(svg.includes(`rx="${APP_TILE.radius}"`)).toBe(true);
    expect(svg.includes(`scale(${APP_TILE.markScale})`)).toBe(true);
  });

  it("measures √3/2 across, like any 6-point star with a tip on the +x axis", () => {
    // An independent check on the two facts the shape depends on: that there are six tips, and that
    // the first one points along +x. Six tips at 60° spacing put the highest and lowest ink at
    // ±R·sin(60°) = ±R·√3/2, while the horizontal extent is ±R — so height/width must be √3/2. Any
    // other tip count or orientation moves this number, which is why it is worth asserting here as
    // well as against the shipped raster.
    const xs = VERTICES.map(([x]) => x);
    const ys = VERTICES.map(([, y]) => y);
    expect((Math.max(...ys) - Math.min(...ys)) / (Math.max(...xs) - Math.min(...xs))).toBeCloseTo(
      Math.sqrt(3) / 2,
      3,
    );
    // And the tips sit exactly on 0°, 60°, 120° … in grid coordinates.
    const tipAngles = VERTICES.filter((_, i) => i % 2 === 0).map(
      ([x, y]) => ((Math.atan2(y - CENTRE, x - CENTRE) * 180) / Math.PI + 360) % 360,
    );
    expect(tipAngles.map((a) => Math.round(a))).toEqual([0, 60, 120, 180, 240, 300]);
  });

  it("exposes the same document the asset holds", () => {
    expect(MARK_SVG.includes(MARK_PATH)).toBe(true);
    expect(MARK_SVG.includes(`viewBox="${MARK_VIEWBOX}"`)).toBe(true);
  });
});

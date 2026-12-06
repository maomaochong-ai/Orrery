// The product mark's geometry guard — the shape in `mark.ts` is load-bearing.
//
// The mark is `material-symbols:orbit-rounded` (Apache-2.0), copied verbatim into `mark.ts`.
// The previous guard pinned the numbers of a bespoke six-point star that no longer ships, so it
// was replaced rather than relaxed: assertions left behind after an artwork change are worse than
// none, because they keep passing on the wrong thing.
//
// What is worth asserting is not "it is a particular stock glyph" — the path already says that —
// but the properties the asset pipeline depends on: the path parses, its subpath count matches the
// exported constant, it sits inside the 24-unit box with margin and on the box's centre (every
// consumer scales it about that centre, so an off-centre glyph sits low in the Dock), and the
// checked-in SVGs still contain this exact path.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  APP_TILE,
  MARK_LICENSE,
  MARK_PATH,
  MARK_SOURCE,
  MARK_SUBPATHS,
  MARK_SVG,
  MARK_VIEWBOX,
  TRAY_TILE,
} from "./mark";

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

const CURVE_STEPS = 24;

/**
 * The path as one closed polygon per subpath.
 *
 * Curves are sampled, not skipped: every consumer sizes the glyph by its bounding box, so a box
 * measured from endpoints alone would be too small wherever the ink bulges past the on-curve
 * points — the exact error that makes a tray icon clip at one size but look fine at another.
 */
function flatten(path: string): [number, number][][] {
  const tokens = path.match(/[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) ?? [];
  const polys: [number, number][][] = [];
  let current: [number, number][] = [];
  let cursor: [number, number] = [0, 0];
  let start: [number, number] = [0, 0];
  let lastControl: [number, number] | null = null;
  let lastCmd = "";
  let i = 0;

  const take = (n: number): number[] => {
    const out = tokens.slice(i, i + n).map(Number);
    if (out.length !== n || out.some(Number.isNaN)) {
      throw new Error(`MARK_PATH: ran out of arguments at ${tokens[i - 1]}`);
    }
    i += n;
    return out;
  };
  const quad = (p0: [number, number], c: [number, number], p1: [number, number]) => {
    for (let s = 1; s <= CURVE_STEPS; s += 1) {
      const u = s / CURVE_STEPS;
      const v = 1 - u;
      current.push([
        v * v * p0[0] + 2 * v * u * c[0] + u * u * p1[0],
        v * v * p0[1] + 2 * v * u * c[1] + u * u * p1[1],
      ]);
    }
  };

  while (i < tokens.length) {
    let cmd: string;
    if (/[A-Za-z]/.test(tokens[i])) {
      cmd = tokens[i];
      i += 1;
    } else {
      cmd = lastCmd;
      if (!cmd) throw new Error("MARK_PATH: numbers before any command");
    }
    const rel = cmd === cmd.toLowerCase() && cmd !== "Z" && cmd !== "z";
    const op = cmd.toUpperCase();

    if (op === "M") {
      const [x, y] = take(2);
      const point: [number, number] = rel ? [cursor[0] + x, cursor[1] + y] : [x, y];
      if (current.length) polys.push(current);
      current = [point];
      cursor = start = point;
      lastControl = null;
      lastCmd = rel ? "l" : "L";
      continue;
    }
    if (op === "Z") {
      const last = current[current.length - 1];
      if (current.length && (current[0][0] !== last[0] || current[0][1] !== last[1])) {
        current.push(current[0]);
      }
      polys.push(current);
      current = [];
      cursor = start;
      lastControl = null;
      lastCmd = cmd;
      continue;
    }
    if (!current.length) current = [cursor];

    if (op === "L") {
      const [x, y] = take(2);
      cursor = rel ? [cursor[0] + x, cursor[1] + y] : [x, y];
      current.push(cursor);
      lastControl = null;
    } else if (op === "H") {
      const [x] = take(1);
      cursor = [rel ? cursor[0] + x : x, cursor[1]];
      current.push(cursor);
      lastControl = null;
    } else if (op === "V") {
      const [y] = take(1);
      cursor = [cursor[0], rel ? cursor[1] + y : y];
      current.push(cursor);
      lastControl = null;
    } else if (op === "Q") {
      const [x1, y1, x, y] = take(4);
      const c: [number, number] = rel ? [cursor[0] + x1, cursor[1] + y1] : [x1, y1];
      const end: [number, number] = rel ? [cursor[0] + x, cursor[1] + y] : [x, y];
      quad(cursor, c, end);
      cursor = end;
      lastControl = c;
    } else if (op === "T") {
      const [x, y] = take(2);
      const end: [number, number] = rel ? [cursor[0] + x, cursor[1] + y] : [x, y];
      const c: [number, number] =
        lastControl && (lastCmd.toUpperCase() === "Q" || lastCmd.toUpperCase() === "T")
          ? [2 * cursor[0] - lastControl[0], 2 * cursor[1] - lastControl[1]]
          : cursor;
      quad(cursor, c, end);
      cursor = end;
      lastControl = c;
    } else {
      throw new Error(`MARK_PATH: command ${cmd} is not supported by this guard`);
    }
    lastCmd = cmd;
  }
  if (current.length) polys.push(current);
  return polys;
}

const POLYS = flatten(MARK_PATH);
const POINTS = POLYS.flat();
const MIN_X = Math.min(...POINTS.map(([x]) => x));
const MIN_Y = Math.min(...POINTS.map(([, y]) => y));
const MAX_X = Math.max(...POINTS.map(([x]) => x));
const MAX_Y = Math.max(...POINTS.map(([, y]) => y));
const [BOX_W, BOX_H] = MARK_VIEWBOX.split(" ").slice(2).map(Number);

describe("the product mark is the orbit glyph the assets are generated from", () => {
  it("is drawn on the shared 24-unit grid", () => {
    expect(MARK_VIEWBOX).toBe("0 0 24 24");
    expect(BOX_W).toBe(24);
    expect(BOX_H).toBe(24);
  });

  it("keeps the subpath count the generator asserts", () => {
    expect(POLYS.length).toBe(MARK_SUBPATHS);
    // Each subpath is closed, so the rasteriser can fill it without guessing.
    for (const poly of POLYS) {
      expect(poly.length).toBeGreaterThan(3);
      const end = poly[poly.length - 1];
      expect(poly[0][0]).toBeCloseTo(end[0], 5);
      expect(poly[0][1]).toBeCloseTo(end[1], 5);
    }
  });

  it("fits inside the box with margin, so nothing clips at any size", () => {
    expect(MIN_X).toBeGreaterThanOrEqual(0.4);
    expect(MIN_Y).toBeGreaterThanOrEqual(0.4);
    expect(MAX_X).toBeLessThanOrEqual(BOX_W - 0.4);
    expect(MAX_Y).toBeLessThanOrEqual(BOX_H - 0.4);
  });

  it("is centred on the box, because every consumer scales it about that centre", () => {
    expect(Math.abs((MIN_X + MAX_X) / 2 - BOX_W / 2)).toBeLessThan(1);
    expect(Math.abs((MIN_Y + MAX_Y) / 2 - BOX_H / 2)).toBeLessThan(1);
  });

  it("carries its licence notice, because Apache-2.0 requires it to travel", () => {
    expect(MARK_SOURCE).toBe("material-symbols:orbit-rounded");
    expect(MARK_LICENSE).toBe("Apache-2.0");
    // The notice lives in the repository's single licence file — the exception is named there
    // rather than in a second licence file or a docs-side attribution page, so there is one
    // place to read and one place to keep true.
    const licence = findUp("LICENSE");
    expect(licence).not.toBeNull();
    const text = readFileSync(licence!, "utf8");
    expect(text).toContain(MARK_SOURCE);
    expect(text).toContain(MARK_LICENSE);
    expect(text).toContain("https://www.apache.org/licenses/LICENSE-2.0");
  });

  it("matches the checked-in assets, so docs and app cannot drift apart", () => {
    for (const rel of [
      "docs/assets/brand/mark.svg",
      "docs/assets/brand/app-icon.svg",
      "docs/assets/brand/tray-icon.svg",
    ]) {
      const file = findUp(rel);
      expect(file, `${rel} is missing`).not.toBeNull();
      expect(readFileSync(file!, "utf8")).toContain(MARK_PATH);
    }
  });

  it("keeps the app-icon master on its measured tile", () => {
    const file = findUp("docs/assets/brand/app-icon.svg");
    const svg = readFileSync(file!, "utf8");
    expect(svg).toContain(`viewBox="0 0 ${APP_TILE.canvas} ${APP_TILE.canvas}"`);
    expect(svg).toContain(`width="${APP_TILE.size}"`);
    expect(svg).toContain(`rx="${APP_TILE.radius}"`);
    expect(svg).toContain(`scale(${APP_TILE.markScale})`);
  });

  it("keeps the tray master at the buffer size lib.rs embeds", () => {
    const file = findUp("docs/assets/brand/tray-icon.svg");
    const svg = readFileSync(file!, "utf8");
    expect(svg).toContain(`viewBox="0 0 ${TRAY_TILE.canvas} ${TRAY_TILE.canvas}"`);
  });

  it("exposes the same document the asset holds", () => {
    expect(MARK_SVG).toContain(`viewBox="${MARK_VIEWBOX}"`);
    expect(MARK_SVG).toContain(MARK_PATH);
  });
});

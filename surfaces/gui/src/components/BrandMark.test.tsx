// Brand-mark table guards.
//
// These are the tests that make the table safe to edit, and they check the two failure modes that
// are otherwise invisible at runtime: a glyph name the collection does not contain (renders as a
// blank box, no error) and a glyph drawn from the wrong tier (renders full-colour where it must
// tint, or the reverse). Both are checked against the real installed packages, not a fixture.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import {
  BRAND_ALIAS,
  BRAND_GLYPHS,
  BRAND_MARKS,
  BrandGlyph,
  brandId,
  FALLBACK_MARK,
  resolveBrand,
} from "./BrandMark";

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

function requireUp(rel: string): string {
  const path = findUp(rel);
  if (!path) throw new Error(`not found walking up from ${CWD}: ${rel}`);
  return path;
}

/**
 * Names available in a collection, aliases included.
 *
 * Aliases matter: a published alias (`box` → `box-icon`) is a legitimate way to name a glyph, so a
 * check that ignored them would reject correct entries.
 */
function collection(short: string): Set<string> {
  return new Set(Object.keys(readCollection(short).icons));
}

interface IconNode {
  width?: number;
  height?: number;
  parent?: string;
}

interface CollectionFile {
  width?: number;
  height?: number;
  icons: Record<string, IconNode>;
  aliases: Record<string, IconNode>;
}

function readCollection(short: string): CollectionFile {
  const file = requireUp(join("node_modules", "@iconify-json", short, "icons.json"));
  const json = JSON.parse(readFileSync(file, "utf8")) as Partial<CollectionFile>;
  const icons = { ...(json.icons ?? {}), ...(json.aliases ?? {}) };
  return { ...json, icons, aliases: json.aliases ?? {} } as CollectionFile;
}

/**
 * An icon's intrinsic aspect ratio (width ÷ height).
 *
 * Per-icon `width`/`height` are omitted when they equal the collection default, so the default has
 * to be folded in — reading only the icon node reports every glyph as square, which is exactly the
 * mistake this check exists to catch. Aliases may also override the size of their parent.
 */
function ratio(short: string, name: string): number | null {
  const file = readCollection(short);
  const node = file.icons[name];
  if (!node) return null;
  const parent = node.parent ? file.icons[node.parent] : undefined;
  const w = node.width ?? parent?.width ?? file.width ?? 24;
  const h = node.height ?? parent?.height ?? file.height ?? 24;
  return h === 0 ? null : w / h;
}

const LOGOS = collection("logos");
const SIMPLE = collection("simple-icons");
const SOLAR = collection("solar");

/** Which collection a class names, and the bare name inside it. */
function parse(class_: string): { short: string; name: string } {
  const m = /^icon-\[([a-z0-9-]+?)--([a-z0-9-]+)\]$/.exec(class_);
  if (!m) throw new Error(`not a literal dynamic-icon class: ${class_}`);
  return { short: m[1], name: m[2] };
}

function setFor(short: string): Set<string> {
  if (short === "logos") return LOGOS;
  if (short === "simple-icons") return SIMPLE;
  return SOLAR;
}

const ENTRIES = Object.entries(BRAND_MARKS);

describe("brand mark table", () => {
  it("names a glyph that actually exists in its collection", () => {
    // A typo here is a blank box in production and nothing else — hence a hard failure.
    for (const [id, mark] of ENTRIES) {
      const { short, name } = parse(mark.glyph);
      expect(setFor(short), `${id} → ${mark.glyph}`).toContain(name);
    }
    expect(setFor(parse(FALLBACK_MARK.glyph).short)).toContain(parse(FALLBACK_MARK.glyph).name);
  });

  it("keeps every glyph class literal, as Tailwind requires", () => {
    // Tailwind scans source text; an interpolated class compiles to nothing, so no entry may
    // contain a template hole or concatenation.
    for (const [id, mark] of ENTRIES) {
      expect(mark.glyph, id).toMatch(/^icon-\[[a-z0-9-]+--[a-z0-9-]+\]$/);
      expect(mark.glyph, id).not.toContain("$");
      expect(mark.glyph, id).not.toContain("{");
    }
    expect(FALLBACK_MARK.glyph).toMatch(/^icon-\[[a-z0-9-]+--[a-z0-9-]+\]$/);
  });

  it("draws each glyph from the collection its tier promises", () => {
    // The tier is the file's whole point: `logos` bakes in colour and ignores currentColor (so it
    // cannot be tinted), while `simple-icons` / `solar` are masks that take the brand tint.
    for (const [id, mark] of ENTRIES) {
      const { short } = parse(mark.glyph);
      if (mark.tier === "logo") expect(short, id).toBe("logos");
      else if (mark.tier === "mono") expect(short, id).toBe("simple-icons");
      else expect(["solar", "simple-icons", "logos"], id).toContain(short);
    }
  });

  it("keeps glyphs and labels unique", () => {
    const glyphs = Object.values(BRAND_MARKS).map((m) => m.glyph);
    expect(new Set(glyphs).size, "two brands share a glyph").toBe(glyphs.length);
    const labels = Object.values(BRAND_MARKS).map((m) => m.label);
    expect(new Set(labels).size, "two brands share a label").toBe(labels.length);
  });

  it("keeps ids snake_case, matching the API's logo field", () => {
    for (const id of Object.keys(BRAND_MARKS)) expect(id, id).toMatch(/^[a-z][a-z0-9_]*$/);
  });

  it("points every alias at a real brand and never at itself", () => {
    for (const [from, to] of Object.entries(BRAND_ALIAS)) {
      // Self-referential or dangling aliases would make resolution depend on table order.
      expect(to, `${from} → ${to}`).not.toBe(from);
      expect(Object.keys(BRAND_MARKS)).toContain(to);
    }
  });

  it("picks the mark, never the wordmark, when `logos` ships both", () => {
    // `logos` publishes a wordmark and a compact mark as a PAIR: `monday` (5.39:1) beside
    // `monday-icon` (1.64:1), `slack` (3.94:1) beside `slack-icon` (1.00:1), `github` (3.68:1)
    // beside `github-icon` (1.02:1). Naming the pair's wordmark member is the mistake this
    // catches — a wordmark letterboxed into a square slot collapses into an illegible smear, and
    // the plan's §3.3 rule is "mark, never wordmark" (标识优先、字标不用). Checked against the
    // installed collection, so a future rename cannot quietly switch the rule off.
    const names = new Set(Object.keys(readCollection("logos").icons));
    for (const [id, mark] of ENTRIES) {
      const { short, name } = parse(mark.glyph);
      if (short !== "logos" || name.endsWith("-icon")) continue;
      expect(names.has(`${name}-icon`), `${id} → \`${name}\` is the wordmark; use \`${name}-icon\``)
        .toBe(false);
    }
  });

  it("keeps the colour-faithful tier to MARKS, never wordmarks", () => {
    // The pair rule above cannot see a brand whose `logos` record is a wordmark with NO compact
    // sibling — and Box proves a ratio is weak evidence on its own, since a four-letter wordmark
    // measures a mild 1.85:1. So a blunter ceiling backs it up, calibrated on what the 19
    // colour-faithful entries actually measure: the widest real mark is monday at 1.64:1 (its
    // "m" letterform is simply wide), and the nearest wordmark above it is Box at 1.85:1. 1.70
    // sits in that empty band. Past it — Stripe 2.39:1, Mixpanel 3.05:1, HubSpot 3.44:1,
    // PagerDuty 4.83:1, PostHog 5.69:1 — belongs in the monochrome tier, which is square for
    // all of them.
    const LIMIT = 1.7;
    for (const [id, mark] of ENTRIES) {
      if (mark.tier !== "logo") continue;
      const { short, name } = parse(mark.glyph);
      const r = ratio(short, name);
      if (r === null) continue;
      expect(r, `${id} → ${name} is ${r.toFixed(2)}:1 — a wordmark, not a mark`)
        .toBeLessThanOrEqual(LIMIT);
    }
  });

  it("documents the Amplitude exception instead of silently darkening it", () => {
    // Amplitude is the one `logo`-tier mark that measures badly on dark (~1.2:1) and cannot move
    // to the tinted tier: Iconify ships no monochrome Amplitude in ANY installed collection, and
    // tracing one by hand is exactly what ADR 0005 retires. Leave it colour-faithful, but fail
    // the moment a monochrome source appears upstream — so the exception cannot outlive its cause.
    const { short, name } = parse(BRAND_MARKS.amplitude.glyph);
    expect(short, "amplitude is no longer the colour-faithful mark this exception describes")
      .toBe("logos");
    for (const coll of ["simple-icons", "solar"]) {
      const { icons } = readCollection(coll);
      const mono = Object.keys(icons).filter((n) => n.includes("amplitude"));
      expect(mono, `${coll} now has an Amplitude mark — move amplitude to the tinted tier`)
        .toEqual([]);
    }
    expect(name).toBe("amplitude-icon");
  });

  it("derives the glyph-name map from the marks", () => {
    // The guard consumes BRAND_GLYPHS; it must never drift from the table it describes.
    expect(Object.keys(BRAND_GLYPHS).sort()).toEqual(Object.keys(BRAND_MARKS).sort());
    expect(BRAND_GLYPHS.github).toBe("simple-icons--github");
  });
});

describe("brandId", () => {
  it("resolves canonical ids and known aliases", () => {
    expect(brandId("slack")).toBe("slack");
    expect(brandId(" google_calendar ")).toBe("google_calendar");
    expect(brandId("google-calendar")).toBe("google_calendar");
  });

  it("returns empty for unknown, empty and absent ids", () => {
    expect(brandId("does-not-exist")).toBe("");
    expect(brandId("")).toBe("");
    expect(brandId(undefined)).toBe("");
  });
});

describe("resolveBrand", () => {
  it("returns the mark for a known id, keyed by the canonical id", () => {
    const { key, mark } = resolveBrand("Google-Calendar");
    expect(key).toBe("google_calendar");
    expect(mark.label).toBe("Google Calendar");
  });

  it("falls back for anything unresolved", () => {
    expect(resolveBrand("nope").key).toBe("fallback");
    expect(resolveBrand(undefined).mark).toBe(FALLBACK_MARK);
    expect(resolveBrand("").key).toBe("fallback");
  });
});

describe("BrandGlyph", () => {
  it("renders the resolved glyph at the requested size", () => {
    const { container } = render(<BrandGlyph id="slack" size={24} />);
    const el = container.querySelector("span") as HTMLElement;
    expect(el.className).toContain("icon-[logos--slack-icon]");
    expect(el.style.width).toBe("24px");
    expect(el.style.height).toBe("24px");
  });

  it("renders the fallback glyph for an unknown id", () => {
    const { container } = render(<BrandGlyph id="does-not-exist" />);
    const el = container.querySelector("span") as HTMLElement;
    expect(el.className).toContain("solar--plug-circle");
  });

  it("hides the glyph from assistive tech — the wrapper owns the name", () => {
    const { container } = render(<BrandGlyph id="github" />);
    expect(container.querySelector("span")?.getAttribute("aria-hidden")).toBe("true");
  });
});

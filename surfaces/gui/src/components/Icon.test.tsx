// G10 — the interface-icon source guard (ADR 0005, `docs/adr/0005-icon-source-unification.md`).
//
// The window this closes: interface icons are now a *lookup into a published set* rendered by a
// build-time Tailwind plugin, so a mistake no longer throws — it ships. A misspelled glyph
// (`magnifer-linear` instead of `magnifier-linear`), a class assembled at runtime, or a plugin
// that quietly stopped being registered all produce the same symptom: a blank box in production
// and a green test run. Nothing in the type system sees any of it, because every one of those is
// still a valid `IconName`.
//
// So the guard checks the four links in the chain, each of which can fail silently on its own:
//   1. the name exists in the installed Iconify collection  — the glyph is really there;
//   2. the class stays a literal                            — Tailwind can scan it;
//   3. the plugin is wired up                               — Tailwind will compile it;
//   4. the render leaves no bespoke drawing behind           — the set really is the source.
//
// Guards G1–G9 are taken (G9 = permissionModes); this is G10. The machine-checkable half of the
// same rules also lives in `scripts/icon_guard.py` (run in CI, and it can additionally verify the
// *built* CSS — the one thing a source-level test cannot do).
//
// Failures are collected into arrays rather than asserted one by one: a broken glyph usually
// means a whole family of them, and "these 11 names are wrong" beats "the first one is wrong".

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ICON_NAMES, Icon, SOLAR_ICONS, type IconName } from "./Icon";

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

/** Every `.tsx` under `src/`, so the call-site scan cannot miss a file. */
function sourceFiles(): string[] {
  const root = requireUp(join("src", "App.tsx")).replace(/App\.tsx$/, "");
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      if (entry === "node_modules") continue;
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (entry.endsWith(".tsx")) out.push(full);
    }
  };
  walk(root);
  return out;
}

const ICON_TSX = requireUp(join("src", "components", "Icon.tsx"));
const TAILWIND_CONFIG = requireUp("tailwind.config.js");

describe("G10: interface icons come from one source (Iconify solar), materialised at build time", () => {
  it("G10·source-exists: every mapped glyph is in the installed collection", () => {
    const solar = JSON.parse(
      readFileSync(requireUp(join("node_modules", "@iconify-json", "solar", "icons.json")), "utf8"),
    ) as { icons: Record<string, unknown> };
    const missing = (Object.keys(SOLAR_ICONS) as IconName[])
      .map((name) => [name, SOLAR_ICONS[name]] as const)
      .filter(([, glyph]) => !(glyph in solar.icons))
      .map(([name, glyph]) => `${name} → ${glyph}`);
    // A typo here is a blank icon in production, not an error — hence the assertion.
    expect(missing).toEqual([]);
  });

  it("G10·uniform-weight: every glyph is a `-linear` variant", () => {
    // Two reasons, both load-bearing: solar's `-linear` glyphs are all single-colour, which is
    // what makes the mask + `currentColor` rendering inherit text colour; and they are all drawn
    // at one weight, so mixing in a `-bold` or `-duotone` glyph shows up as an icon that looks
    // heavier than its neighbours.
    const off = (Object.keys(SOLAR_ICONS) as IconName[]).filter(
      (name) => !SOLAR_ICONS[name].endsWith("-linear"),
    );
    expect(off).toEqual([]);
  });

  it("G10·literal-classes: no class is assembled at runtime", () => {
    const source = readFileSync(ICON_TSX, "utf8");
    const literals = source.match(/icon-\[[^\]]*\]/g) ?? [];
    const dynamic = literals.filter((cls) => cls.includes("$"));
    expect(dynamic).toEqual([]);
    // One literal per name, plus the ones the doc comments quote.
    expect(literals.length).toBeGreaterThanOrEqual(ICON_NAMES.length);
  });

  it("G10·no-bespoke-paths: Icon.tsx draws nothing itself", () => {
    const source = readFileSync(ICON_TSX, "utf8");
    expect(/<svg|<path|strokeWidth|<circle|<line|<polyline/.test(source)).toBe(false);
  });

  it("G10·plugin-registered: Tailwind's dynamic-icon selectors are wired up", () => {
    const config = readFileSync(TAILWIND_CONFIG, "utf8");
    // The class prefix in Icon.tsx and the plugin's prefix have to agree, or every icon in the
    // app silently loses its glyph while the class names still look right in the DOM.
    expect(config.includes("addDynamicIconSelectors")).toBe(true);
    expect(/addDynamicIconSelectors\s*\(\s*\{\s*prefix:\s*"icon"/.test(config)).toBe(true);
  });

  it("G10·call-sites: every literal name passed to <Icon> is a known name", () => {
    const unknown: string[] = [];
    for (const file of sourceFiles()) {
      const source = readFileSync(file, "utf8");
      for (const tag of source.match(/<Icon\b[^>]*?(\/>|>)/gs) ?? []) {
        const literal = tag.match(/name="([A-Za-z]+)"/)?.[1];
        if (literal && !ICON_NAMES.includes(literal as IconName)) {
          unknown.push(`${file.split("/src/")[1]}: ${literal}`);
        }
      }
    }
    // A name that is not in the union is a TS error; a name that IS in the union but missing
    // from the set is a blank box — this catches the second kind, which TS cannot check when a
    // table's values are widened to `string`.
    expect(unknown).toEqual([]);
  });

  it("G10·render: an icon is a class-carrying span that leaves no <svg> behind", () => {
    const wrong: string[] = [];
    for (const name of ICON_NAMES) {
      const html = renderToStaticMarkup(<Icon name={name} size={21} className="mark" />);
      if (html.includes("<svg")) wrong.push(`${name}: rendered an svg`);
      if (!html.includes(`icon-[solar--${SOLAR_ICONS[name]}]`)) wrong.push(`${name}: wrong class`);
      if (!html.includes("mark")) wrong.push(`${name}: lost className`);
      if (!html.includes("width:21px")) wrong.push(`${name}: ignored size`);
      // Decorative: the accessible name of an icon-only control belongs on the control.
      if (!html.includes('aria-hidden="true"')) wrong.push(`${name}: missing aria-hidden`);
    }
    expect(wrong).toEqual([]);
    // The loop above only checks what IS there; this checks what must NOT be. A stray inline
    // <svg> would sail past every "contains" assertion above (see G10·no-bespoke-paths).
    expect(renderToStaticMarkup(<Icon name={ICON_NAMES[0]} size={16} />)).not.toContain("<svg");
  });

  it("G10·brand-separate: the product mark is not an interface icon", () => {
    // The mark is ours and must not be swapped with the icon set — it is the same shape as the
    // packaged app icon. See `brand/mark.ts`.
    const asIcon = ICON_NAMES.filter((name) => (name as string) === "logo");
    expect(asIcon).toEqual([]);
    expect(/\blogo\b/.test(readFileSync(ICON_TSX, "utf8"))).toBe(false);
  });
});

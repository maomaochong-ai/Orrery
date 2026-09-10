import { getI18n } from "react-i18next";

// A persona is "project-scoped" when it declares requires_folder: an explicit directory the
// user picks, sessions grouped by project in the sidebar. Everything else runs on a transparent
// per-conversation scratch dir, with real folders added as roots when needed — no folder gate.
// (The old family/workspace-enum pair collapsed into this trait; workspace-scratch-design.md.)
export function isProjectScoped(p?: { requires_folder?: boolean }): boolean {
  return p?.requires_folder === true;
}

// Persona naming: the product is branded Orrery (仪象台); the personas are a "Coworker" family —
// Coworker (general), Code Coworker, Ops Coworker. In lists/chrome we use the SHORT label
// (Coworker / Code / Ops); the persona detail page uses the FULL family name. The engine's own
// identifiers are left untouched (the API + tests keep the "Coworker" family names); this is
// purely the display layer.
//
// The BUILTIN personas ship English names + taglines in their manifests, which is not UI copy we
// can translate there — so the display layer resolves them through the `personaNames.<id>` catalog
// (ADR 0002). Anything without a catalog entry is treated as user data (third-party / authored
// personas) and rendered verbatim.
type PersonaNameParts = { short?: string; full?: string; tagline?: string; description?: string };

function localizedPersona(id?: string): PersonaNameParts | null {
  if (!id) return null;
  const i18n = getI18n();
  if (typeof i18n?.exists !== "function" || !i18n.exists(`personaNames.${id}.short`)) return null;
  const t = i18n.getFixedT(null, "translation");
  return {
    short: t(`personaNames.${id}.short`),
    full: t(`personaNames.${id}.full`),
    tagline: i18n.exists(`personaNames.${id}.tagline`) ? t(`personaNames.${id}.tagline`) : undefined,
    description: i18n.exists(`personaNames.${id}.description`)
      ? t(`personaNames.${id}.description`)
      : undefined,
  };
}

// Short label for the sidebar + top bar: "Coworker" / "Code" / "Ops" / "Chat".
export function shortPersonaName(name?: string, id?: string): string {
  const localized = localizedPersona(id)?.short;
  if (localized) return localized;
  const n = (name || id || "").trim();
  return n.replace(/\s*coworker$/i, "").trim() || n;
}

// Full family name for the persona detail page: "Coworker" / "Code Coworker" / "Ops Coworker".
// Chat isn't a coworker — left as-is.
export function fullPersonaName(name?: string, id?: string): string {
  const localized = localizedPersona(id)?.full;
  if (localized) return localized;
  const n = (name || id || "").trim();
  if (id === "chat" || !n) return n;
  return /coworker$/i.test(n) ? n : `${n} Coworker`;
}

// Display name for a catalog of MIXED origin (the cloud gallery): a catalog hit reads in the UI
// language, anything else is shown exactly as the publisher authored it — no " Coworker" suffix,
// which would rewrite someone else's product name.
export function personaDisplayName(name?: string, id?: string): string {
  const localized = localizedPersona(id)?.full;
  if (localized) return localized;
  return (name || id || "").trim();
}

// One-line persona description. Builtins get the catalog tagline; user personas keep their own.
export function personaTagline(p?: { id?: string; tagline?: string }): string {
  const localized = localizedPersona(p?.id)?.tagline;
  return localized || p?.tagline || "";
}
// Longer persona blurb for the detail page. Builtins get the catalog translation; anything without a
// catalog entry (authored / published personas) keeps the manifest prose verbatim.
export function personaDescription(p?: { id?: string; description?: string }): string {
  const localized = localizedPersona(p?.id)?.description;
  return localized || p?.description || "";
}


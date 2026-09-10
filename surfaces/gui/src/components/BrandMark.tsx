// Brand marks — the ONE place a brand's glyph is named.
//
// An interface icon is a MEANING (see `Icon.tsx`); a brand mark is a COMPANY. The two tables are
// separate on purpose: `Icon` must never grow a `slack`, and this file must never grow a `folder`.
//
// A glyph is named from a published Iconify collection, never drawn here. Which collection is a
// deliberate choice, because the three behave differently at render time — verified by compiling
// the classes through Tailwind and reading the emitted rule:
//
//   • `logos--*`        — the official mark in its official colours. Tailwind emits it as a
//                         `background-image` with the colours baked in, so it does NOT follow
//                         `currentColor`. Use it where the brand *is* the colour.
//   • `simple-icons--*` — the official *monochrome* mark, emitted as `mask-image` +
//                         `background-color: currentColor`, so it takes the brand tint and stays
//                         legible on any panel. Use it where the official mark is near-black ink
//                         (GitHub, Notion) or ships only as a monochrome signet (Canva,
//                         QuickBooks, Docusign, Outlook). A baked-colour `logos` background-image
//                         would be invisible on dark, and `data-dark-mark` could not rescue it
//                         because a background-image ignores `color` entirely.
//   • `solar--*`        — only where a product ships no mark we may use. A neutral placeholder is
//                         honest; an invented logo is not. See ADR 0005, tier 4.
//
// This replaces the hand-drawn marks that used to live in `components/brandIcons.tsx` (42 bespoke
// paths, inlined official SVGs, a vendored `CANVA_PATH`) and the glyph table in
// `connectors/registry.tsx`. Same trade as `Icon.tsx`: one published 24-unit family, uniform
// weight, official geometry, and a name you can grep.
//
// THREE RULES WHEN EDITING THIS FILE
//   1. The class strings below MUST stay literal. Tailwind scans source text, so a class assembled
//      at runtime by interpolating a name into it compiles to nothing and the glyph silently
//      vanishes — no error, just a blank box in production.
//   2. A brand id is `snake_case` and matches the API descriptor's `logo` field. Add ids and
//      aliases, never repurpose one: callers key on it (`data-logo`, mock fixtures).
//   3. Every id here must exist in the installed collection — `BrandMark.test.ts` checks this
//      against `node_modules`, so a typo fails the suite instead of shipping a blank box.
//
// The brand *colour* is deliberately NOT stored here. It is data, not design: it lives on the API
// connector descriptor (`brand_color`) and is threaded in by `<ConnectorIcon>` / `<ConnectorBadge>`,
// so a brand re-colour is a data change and not a code change.

/** A brand: what to call it, and the glyph that draws it. */
export interface BrandMark {
  /** Display label — doubles as the accessible name's fallback in the connectors UI. */
  label: string;
  /** Literal dynamic-icon class — see rule 1 above. */
  glyph: string;
  /**
   * Which rendering contract the glyph follows, kept as data so the guard can assert the tier
   * rules: a coloured mark is `logos`, a tintable monochrome mark is `simple-icons`, a placeholder
   * is a UI glyph. See the header.
   */
  tier: "logo" | "mono" | "neutral";
}

/**
 * Brand id → mark, ordered by tier: colour-faithful official marks, then monochrome official
 * marks, then the neutral placeholders and the non-brand utility glyphs the connector UI routes
 * through here so that resolution stays total.
 */
export const BRAND_MARKS: Record<string, BrandMark> = {
  // ── official mark, official colours (`logos`) ──────────────────────────────────────────────
  amplitude: { label: "Amplitude", glyph: "icon-[logos--amplitude-icon]", tier: "logo" },
  asana: { label: "Asana", glyph: "icon-[logos--asana-icon]", tier: "logo" },
  clickup: { label: "ClickUp", glyph: "icon-[logos--clickup-icon]", tier: "logo" },
  close: { label: "Close", glyph: "icon-[logos--close]", tier: "logo" },
  confluence: { label: "Confluence", glyph: "icon-[logos--confluence]", tier: "logo" },
  descript: { label: "Descript", glyph: "icon-[logos--descript-icon]", tier: "logo" },
  discord: { label: "Discord", glyph: "icon-[logos--discord-icon]", tier: "logo" },
  dropbox: { label: "Dropbox", glyph: "icon-[logos--dropbox]", tier: "logo" },
  figma: { label: "Figma", glyph: "icon-[logos--figma]", tier: "logo" },
  gitlab: { label: "GitLab", glyph: "icon-[logos--gitlab-icon]", tier: "logo" },
  gmail: { label: "Gmail", glyph: "icon-[logos--google-gmail]", tier: "logo" },
  google_calendar: { label: "Google Calendar", glyph: "icon-[logos--google-calendar]", tier: "logo" },
  google_drive: { label: "Google Drive", glyph: "icon-[logos--google-drive]", tier: "logo" },
  jira: { label: "Jira", glyph: "icon-[logos--jira]", tier: "logo" },
  monday: { label: "monday.com", glyph: "icon-[logos--monday-icon]", tier: "logo" },
  salesforce: { label: "Salesforce", glyph: "icon-[logos--salesforce]", tier: "logo" },
  slack: { label: "Slack", glyph: "icon-[logos--slack-icon]", tier: "logo" },
  telegram: { label: "Telegram", glyph: "icon-[logos--telegram]", tier: "logo" },
  whatsapp: { label: "WhatsApp", glyph: "icon-[logos--whatsapp-icon]", tier: "logo" },

  // ── monochrome official mark (`simple-icons`) — masks with currentColor, so it tints ────────
  // A brand belongs here for EITHER of two reasons.
  //
  // (a) Its `logos` record is a WORDMARK. `logos` holds a wordmark and a mark for many brands,
  //     and the wordmark runs up to 5:1; forced into a square slot it collapses into an
  //     unreadable line. The plan's §3.3 rule is "mark, never wordmark" (标识优先、字标不用).
  //     Box 1.85:1, Stripe 2.40:1, Mixpanel 3.05:1 and HubSpot 3.45:1 have no square `-icon`
  //     variant, so they take the monochrome mark.
  //
  // (b) Its official mark is DARK INK, so the colour-faithful tier renders it invisible on a
  //     dark panel: a background-image cannot be tinted, and the `data-dark-mark` rule in
  //     styles.css compensates through `color`, which a background-image ignores. Measured
  //     against the real dark panel (#1c1e22) these scored 1.1–1.9:1 — GitHub #1f2328, Linear
  //     #222326, Zendesk #03363d, Datadog #632ca6. Since simple-icons carries a monochrome mark
  //     for each, the tinted tier both fixes the contrast and draws them on-brand.
  //
  // Both reasons point the same way: this tier tints, so the mark is legible on either theme and
  // picks up the brand colour (Linear's mask draws in its periwinkle #5e6ad2 rather than its
  // near-black logotype ink).
  //
  // A third reason is simply that no colour record exists to choose from: Canva, Docusign, Outlook
  // and QuickBooks have no `logos` entry at all, so the monochrome signet is the only official
  // source.
  //
  // PagerDuty and PostHog are the judgement calls. `logos` does ship compact `-icon` variants for
  // both, but their `logos` records are wordmarks (4.83:1 / 5.69:1) and the compact variants
  // measure 0.69:1 and 1.80:1 — neither is a square signet. The monochrome mark is square, and the
  // tint carries the brand, so the tier stays.
  //
  // Known limitation — Amplitude stays in the tier above despite a dark navy mark (#10069f,
  // 1.23:1 on the dark panel). Iconify ships no monochrome Amplitude in ANY installed
  // collection, and drawing one by hand is exactly what ADR 0005 retires, so there is nothing to
  // switch to. The coefficient is pinned by BrandMark.test.tsx: adding a mono variant upstream
  // fails that test until this entry moves to its tinted mark.
  box: { label: "Box", glyph: "icon-[simple-icons--box]", tier: "mono" },
  canva: { label: "Canva", glyph: "icon-[simple-icons--canva]", tier: "mono" },
  datadog: { label: "Datadog", glyph: "icon-[simple-icons--datadog]", tier: "mono" },
  docusign: { label: "Docusign", glyph: "icon-[simple-icons--docusign]", tier: "mono" },
  github: { label: "GitHub", glyph: "icon-[simple-icons--github]", tier: "mono" },
  hubspot: { label: "HubSpot", glyph: "icon-[simple-icons--hubspot]", tier: "mono" },
  linear: { label: "Linear", glyph: "icon-[simple-icons--linear]", tier: "mono" },
  mixpanel: { label: "Mixpanel", glyph: "icon-[simple-icons--mixpanel]", tier: "mono" },
  notion: { label: "Notion", glyph: "icon-[simple-icons--notion]", tier: "mono" },
  outlook: { label: "Outlook", glyph: "icon-[simple-icons--microsoftoutlook]", tier: "mono" },
  pagerduty: { label: "PagerDuty", glyph: "icon-[simple-icons--pagerduty]", tier: "mono" },
  posthog: { label: "PostHog", glyph: "icon-[simple-icons--posthog]", tier: "mono" },
  quickbooks: { label: "QuickBooks", glyph: "icon-[simple-icons--quickbooks]", tier: "mono" },
  stripe: { label: "Stripe", glyph: "icon-[simple-icons--stripe]", tier: "mono" },
  zendesk: { label: "Zendesk", glyph: "icon-[simple-icons--zendesk]", tier: "mono" },

  // ── no usable published mark — neutral placeholder, declared as such (ADR 0005, tier 4) ────
  apollo: { label: "Apollo", glyph: "icon-[solar--target-linear]", tier: "neutral" },
  attio: { label: "Attio", glyph: "icon-[solar--box-linear]", tier: "neutral" },
  clay: { label: "Clay", glyph: "icon-[solar--layers-minimalistic-linear]", tier: "neutral" },
  hunter: { label: "Hunter", glyph: "icon-[solar--user-id-linear]", tier: "neutral" },

  // ── non-brand glyphs the connector UI routes through this table, so resolution stays total ──
  email: { label: "Email", glyph: "icon-[solar--letter-linear]", tier: "neutral" },
  browser: { label: "Browser", glyph: "icon-[solar--global-linear]", tier: "neutral" },
  mcp: { label: "MCP", glyph: "icon-[solar--routing-3-linear]", tier: "neutral" },
};

/** Unknown / empty id — a neutral plug, the same glyph as the interface `plug` icon. */
export const FALLBACK_MARK: BrandMark = {
  label: "Connector",
  glyph: "icon-[solar--plug-circle-linear]",
  tier: "neutral",
};

/**
 * Alternative spellings → canonical brand id.
 *
 * The API spells these ids `snake_case` (`google_calendar`) while the icon collections and parts of
 * our docs use the kebab-case brand name (`google-calendar`). Both spellings circulate, so an alias
 * keeps either working without a second copy of the mark. Only spellings we have actually seen are
 * listed; a wrong guess here would be worse than a miss, which still falls back cleanly.
 */
export const BRAND_ALIAS: Record<string, string> = {
  "google-calendar": "google_calendar",
  "google-drive": "google_drive",
  "google-gmail": "gmail",
};

/** Prefix / suffix of a dynamic-icon class — see the literal table above. */
const PREFIX = "icon-[";

/**
 * Brand id → bare Iconify name (`slack-icon`, `google-calendar`, …), for the guard and the tests,
 * which need the *name* to check it against the installed collection. Derived, so a glyph is still
 * chosen in exactly one place.
 */
export const BRAND_GLYPHS: Record<string, string> = Object.fromEntries(
  Object.entries(BRAND_MARKS).map(([id, mark]) => [id, mark.glyph.slice(PREFIX.length, -1)]),
);

/** Canonical brand id for `id`, or `""` when it resolves to nothing. */
export function brandId(id?: string): string {
  const key = (id ?? "").trim().toLowerCase();
  if (key in BRAND_MARKS) return key;
  const alias = BRAND_ALIAS[key];
  return alias && alias in BRAND_MARKS ? alias : "";
}

/**
 * Resolve a logo id to its canonical id + mark, falling back to {@link FALLBACK_MARK}.
 *
 * Total by construction: callers get a renderable mark for any input, which is what lets
 * `ConnectorIcon` drop its own fallback branch.
 */
export function resolveBrand(id?: string): { key: string; mark: BrandMark } {
  const key = brandId(id);
  return key ? { key, mark: BRAND_MARKS[key] } : { key: "fallback", mark: FALLBACK_MARK };
}

/**
 * One brand glyph.
 *
 * Size is set inline because the class only supplies `1em`. The glyph is decorative and hidden from
 * assistive tech: the wrapper (`ConnectorIcon` / `ConnectorBadge`) owns the accessible name, so
 * announcing the glyph too would say the brand twice.
 */
export function BrandGlyph({
  id,
  size = 18,
  className,
}: {
  id?: string;
  size?: number;
  className?: string;
}) {
  const { mark } = resolveBrand(id);
  return (
    <span
      aria-hidden="true"
      className={className ? `${mark.glyph} ${className}` : mark.glyph}
      // A square box, with the art contained inside it by `.connector-glyph` in styles.css.
      // Iconify emits `background-size` / `mask-size: 100% 100%`, which stretches a mark to
      // whatever box it lands in — fine for a square glyph, but it would squash monday (1.64:1)
      // or Salesforce (1.43:1) into an unreadable line. `contain` letterboxes instead, so the
      // mark keeps its own proportions and every icon still occupies the same square slot.
      style={{ width: size, height: size }}
    />
  );
}

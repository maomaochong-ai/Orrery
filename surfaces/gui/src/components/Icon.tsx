// Interface icons — ONE source: the Iconify `solar` set, rendered through Tailwind's
// dynamic-icon selectors (`tailwind.config.js` → `addDynamicIconSelectors`).
//
// Why: 42 hand-drawn paths drifted (no reviewable source, no shared name for the same
// idea, no way to add one without drawing it), while a published set gives us one
// 24-unit family, uniform stroke weight, `currentColor`, and a name you can grep. See
// `docs/adr/0005-icon-source-unification.md` and the plan that implemented it:
// `docs/implementation-plans/icon-source-unification-and-replacement.md`.
//
// THREE RULES WHEN EDITING THIS FILE
//   1. The class strings below MUST stay literal. Tailwind scans source text, so a class
//      assembled at runtime by interpolating the name into it compiles to nothing and the
//      icon silently vanishes — no error, just a blank box in production. Adding an icon =
//      one more literal line in ICON_CLASS.
//   2. Keep the public shape `<Icon name size className/>`. 109 call sites across ~55
//      files depend on it; that is the entire reason the icon set could be replaced
//      without touching a single one of them. Add names, never repurpose one.
//   3. A name here is a MEANING, not a picture ("folder", not "folder-icon"). Pick the
//      solar glyph that matches the meaning. If nothing fits, add a name and choose the
//      closest glyph — do not keep a bespoke path alive for one call site.
//
// The product mark (the 6-point star) is deliberately NOT here: it is brand, not an
// interface icon. See `brand/mark.ts` and `components/AppMark.tsx`.

export type IconName =
  // ── product / chrome ──────────────────────────────────────────────────────────────
  | "sparkle"
  | "sidebar"
  | "sidebarRight"
  | "signOut"
  | "chat"
  | "diamond"
  | "book"
  | "search"
  | "folder"
  | "folderPlus"
  | "plus"
  | "clock"
  | "sliders"
  | "gear"
  | "inbox"
  | "code"
  | "wrench"
  | "pencil"
  | "branch"
  | "arrowLeft"
  // The send arrow, named for the direction it points rather than for the button it sits on:
  // `Composer` drew this one by hand for the send control, which is how a *drawing* survives an
  // icon refactor — nothing in the icon table was ever asked for an up arrow.
  | "arrowUp"
  | "copy"
  | "refresh"
  | "panelOpen"
  | "plug"
  | "audit"
  | "chevronRight"
  | "chevronUp"
  | "chevronDown"
  | "moreHorizontal"
  | "pin"
  | "archive"
  | "trash"
  | "shield"
  | "file"
  | "fileCode"
  | "image"
  | "table"
  | "mic"
  | "stop"
  | "warning"
  | "x"
  // ── added with the unification (the set's own vocabulary, one shared name each) ────
  | "check"
  | "checkSquare"
  | "externalLink"
  | "info"
  | "lock"
  | "link"
  | "send"
  | "letter"
  | "global"
  | "routing"
  | "bolt";

/** The Iconify collection every interface icon comes from. */
const COLLECTION = "solar";
/** Prefix of a dynamic-icon class for {@link COLLECTION} — see the literal table below. */
const PREFIX = "icon-[solar--";

/**
 * Meaning → the literal Tailwind class that renders it. This table is the single source
 * of truth: {@link SOLAR_ICONS} and the icon guard both derive from it.
 *
 * The glyphs are all `*-linear` (solar's 24-unit single-weight line set) so the weight
 * matches across the whole interface — mixing in a `-bold` or `-duotone` glyph shows up
 * immediately as an icon that looks *heavier* than its neighbours.
 */
const ICON_CLASS: Record<IconName, string> = {
  sparkle: "icon-[solar--stars-linear]",
  sidebar: "icon-[solar--sidebar-minimalistic-linear]",
  sidebarRight: "icon-[solar--mirror-right-linear]",
  signOut: "icon-[solar--logout-3-linear]",
  chat: "icon-[solar--chat-round-line-linear]",
  diamond: "icon-[solar--star-fall-minimalistic-linear]",
  book: "icon-[solar--notebook-linear]",
  search: "icon-[solar--magnifier-linear]",
  folder: "icon-[solar--folder-linear]",
  folderPlus: "icon-[solar--add-folder-linear]",
  plus: "icon-[solar--add-linear]",
  clock: "icon-[solar--clock-circle-linear]",
  sliders: "icon-[solar--tuning-2-linear]",
  gear: "icon-[solar--settings-linear]",
  inbox: "icon-[solar--inbox-linear]",
  code: "icon-[solar--code-square-linear]",
  wrench: "icon-[solar--toolbox-linear]",
  pencil: "icon-[solar--pen-linear]",
  branch: "icon-[solar--branching-paths-up-linear]",
  arrowLeft: "icon-[solar--arrow-left-linear]",
  arrowUp: "icon-[solar--arrow-up-linear]",
  copy: "icon-[solar--copy-linear]",
  refresh: "icon-[solar--refresh-linear]",
  panelOpen: "icon-[solar--minimize-square-linear]",
  plug: "icon-[solar--plug-circle-linear]",
  audit: "icon-[solar--clipboard-list-linear]",
  chevronRight: "icon-[solar--alt-arrow-right-linear]",
  chevronDown: "icon-[solar--alt-arrow-down-linear]",
  chevronUp: "icon-[solar--alt-arrow-up-linear]",
  moreHorizontal: "icon-[solar--menu-dots-linear]",
  pin: "icon-[solar--pin-linear]",
  archive: "icon-[solar--archive-linear]",
  trash: "icon-[solar--trash-bin-trash-linear]",
  shield: "icon-[solar--shield-check-linear]",
  file: "icon-[solar--document-text-linear]",
  fileCode: "icon-[solar--code-file-linear]",
  image: "icon-[solar--gallery-linear]",
  table: "icon-[solar--widget-5-linear]",
  mic: "icon-[solar--microphone-linear]",
  stop: "icon-[solar--stop-linear]",
  warning: "icon-[solar--danger-triangle-linear]",
  x: "icon-[solar--close-linear]",
  check: "icon-[solar--check-read-linear]",
  checkSquare: "icon-[solar--check-square-linear]",
  externalLink: "icon-[solar--square-arrow-right-up-linear]",
  info: "icon-[solar--info-circle-linear]",
  lock: "icon-[solar--lock-linear]",
  link: "icon-[solar--link-linear]",
  send: "icon-[solar--plain-linear]",
  letter: "icon-[solar--letter-linear]",
  global: "icon-[solar--global-linear]",
  routing: "icon-[solar--routing-3-linear]",
  bolt: "icon-[solar--bolt-linear]",
};

/**
 * Meaning → bare Iconify name (`stars-linear`, …), for tests and the icon guard, which
 * need the *name* to check it against the installed collection and to prove a rendered
 * icon leaves no bespoke drawing behind. Derived from {@link ICON_CLASS} so there is only
 * place a glyph is chosen.
 */
export const SOLAR_ICONS: Record<IconName, string> = Object.fromEntries(
  (Object.keys(ICON_CLASS) as IconName[]).map((name) => [
    name,
    ICON_CLASS[name].slice(PREFIX.length, -1),
  ]),
) as Record<IconName, string>;

/**
 * Every icon name, in table order — the runtime counterpart of the `IconName` type, so
 * guards and pickers can enumerate the set without duplicating the list.
 */
export const ICON_NAMES = Object.keys(ICON_CLASS) as IconName[];

/**
 * One interface icon.
 *
 * Renders a sized `<span>` whose background is the collection's glyph (mask + `currentColor`
 * for single-colour glyphs, an inline data-URI image for multi-colour ones) — so it
 * inherits `color` exactly like the hand-drawn glyphs it replaced, and `className`
 * (e.g. `.mark`) keeps its styling hooks. Decorative by default: the accessible name of
 * an icon-only control belongs on the control (`aria-label`), not on the glyph.
 *
 * `size` is the icon box in px; the glyph is drawn on a 24-unit grid and scales to it.
 */
export function Icon({
  name,
  size = 16,
  className,
}: {
  name: IconName;
  size?: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={className ? `${ICON_CLASS[name]} ${className}` : ICON_CLASS[name]}
      style={{ width: size, height: size }}
    />
  );
}

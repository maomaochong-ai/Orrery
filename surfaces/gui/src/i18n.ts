/**
 * i18n initialization (react-i18next).
 *
 * Locale resources live in src/locales/*.json. The product default is Chinese (zh); English is an
 * explicit user choice (ADR 0001: zh-primary). The language preference's single source of truth
 * lives in the desktop shell (desktop.json `lang`) — the shell builds its native tray copy in that
 * language, and we read it over IPC before the first frame renders, so GUI and tray agree from the
 * start. Browser dev (no Tauri) falls back to the zh default.
 */
import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import en from "./locales/en.json";
import zh from "./locales/zh.json";
import { getLanguage, isTauri, setShellLanguage } from "./tauri";

/**
 * Legacy localStorage key from before the shell owned the language (removed once migrated).
 * Kept only for the one-time upgrade path — never read/written for new users.
 */
const LEGACY_KEY = "openworker.lang";

export const SUPPORTED_LANGS = ["en", "zh"] as const;
export type Lang = (typeof SUPPORTED_LANGS)[number];

/** Product default — zh is the primary language (ADR 0001). */
export const DEFAULT_LANG: Lang = "zh";

function isSupported(value: string | null | undefined): value is Lang {
  return !!value && (SUPPORTED_LANGS as readonly string[]).includes(value);
}

function readLegacyLang(): Lang | null {
  try {
    const stored = localStorage.getItem(LEGACY_KEY);
    return isSupported(stored) ? stored : null;
  } catch {
    return null; /* localStorage unavailable */
  }
}

function clearLegacyLang() {
  try {
    localStorage.removeItem(LEGACY_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * Resolve the language that must be active before first paint:
 *  1. Shell choice (desktop.json) — the SoT; the legacy localStorage key is retired.
 *  2. One-time migration: an old explicit localStorage choice is pushed to the shell.
 *  3. Product default zh. The system locale no longer decides anything.
 */
async function resolveInitialLanguage(): Promise<Lang> {
  if (isTauri()) {
    const shellLang = await getLanguage();
    if (isSupported(shellLang)) {
      clearLegacyLang(); // shell SoT wins; the old key is retired
      return shellLang;
    }
  }
  const legacy = readLegacyLang();
  if (legacy) {
    // Upgrade path for existing users: persist their old explicit choice in the shell.
    clearLegacyLang();
    if (isTauri()) void setShellLanguage(legacy);
    return legacy;
  }
  return DEFAULT_LANG;
}

export async function initI18n() {
  const lang = await resolveInitialLanguage();
  await i18n.use(initReactI18next).init({
    resources: {
      en: { translation: en },
      zh: { translation: zh },
    },
    lng: lang,
    supportedLngs: [...SUPPORTED_LANGS],
    nonExplicitSupportedLngs: false,
    // en is a crash-insurance fallback only (ADR 0002): G2 reference guards keep both
    // catalogs complete, so a fallback hit is a bug to fix — not the normal path for
    // keys that are still awaiting translation.
    fallbackLng: "en",
    interpolation: { escapeValue: false }, // React already escapes
    returnNull: false,
    missingKeyHandler: (lng, ns, key) => {
      if (import.meta.env.DEV) {
        console.warn(`[i18n] missing key "${key}" in "${lng}/${ns}" — ADR 0002 G2 guard should have caught this`);
      }
    },
  });
  syncDocumentLang();
  return i18n;
}

/**
 * Switch language at runtime. Persists to the shell (SoT: desktop.json) which also rebuilds the
 * native tray menu, then flips the GUI language immediately.
 */
export async function setLanguage(lang: Lang) {
  if (isTauri()) void setShellLanguage(lang);
  await i18n.changeLanguage(lang);
  syncDocumentLang();
  const effective = getCurrentLanguage();
  if (effective !== lang && import.meta.env.DEV) {
    console.warn(`[i18n] language switch to "${lang}" did not take effect (got "${effective}")`);
  }
  return i18n;
}

/** The language currently in effect (two-state). */
export function getCurrentLanguage(): Lang {
  const l = i18n.language;
  return (l && l.startsWith("zh") ? "zh" : "en") as Lang;
}

/** BCP-47 tag following the app language, for Intl date/time APIs.
 *  Dates must render in the UI language — an English OS locale would otherwise
 *  leak "Sep 9" style output into a zh interface (ADR 0001/0002). */
export function intlLocale(): string {
  return getCurrentLanguage() === "zh" ? "zh-CN" : "en";
}

/**
 * Keep <html lang> in sync with the active language (a11y + document-level language
 * signal). Uses BCP-47 tags so screen readers pick the right locale (ADR 0002).
 */
function syncDocumentLang() {
  if (typeof document === "undefined") return;
  const raw = i18n.language;
  document.documentElement.lang = raw === "en" ? "en" : "zh-CN";
}

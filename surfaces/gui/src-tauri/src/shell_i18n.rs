//! Minimal shell-side i18n for native copy (tray menu).
//!
//! The renderer (SPA) uses i18next with full en/zh catalogs; the shell only owns a handful of
//! native strings, so a tiny static table beats porting a framework. The product default is zh
//! (see docs/adr/0001); the product name "OpenWorker" is a brand and is never translated.
//!
//! `LANGS` must stay in sync with `SUPPORTED_LANGS` in `surfaces/gui/src/i18n.ts`, and the
//! persisted `desktop.json` `lang` field is normalized through [`normalize`].

/// Supported UI languages (desktop.json `lang` values).
pub const LANGS: &[&str] = &["en", "zh"];

/// Product-default language — zh is the primary language; en is an explicit user choice.
pub const DEFAULT_LANG: &str = "zh";

/// True when `lang` is a supported language code.
pub fn is_supported(lang: &str) -> bool {
    LANGS.contains(&lang)
}

/// Normalize a language code to a supported one; unsupported/empty input falls back to the
/// product default (zh).
pub fn normalize(lang: &str) -> &'static str {
    if lang == "en" {
        "en"
    } else if lang == "zh" {
        "zh"
    } else {
        DEFAULT_LANG
    }
}

/// Native copy keys owned by the shell.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum CopyKey {
    /// Tray menu: reopen the main window.
    TrayOpen,
    /// Tray menu: open settings.
    TraySettings,
    /// Tray menu: quit the app.
    TrayQuit,
}


/// Human-readable copy for a language. The product name ("OpenWorker") is a brand and stays
/// untranslated inside the labels.
pub fn label(lang: &str, key: CopyKey) -> &'static str {
    match (lang, key) {
        ("en", CopyKey::TrayOpen) => "Open OpenWorker",
        ("en", CopyKey::TraySettings) => "Settings",
        ("en", CopyKey::TrayQuit) => "Quit",
        (_, CopyKey::TrayOpen) => "打开 OpenWorker",
        (_, CopyKey::TraySettings) => "设置",
        (_, CopyKey::TrayQuit) => "退出",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_lang_is_supported() {
        assert!(is_supported(DEFAULT_LANG));
        assert_eq!(LANGS.len(), 2);
    }

    #[test]
    fn normalize_passes_through_supported_and_falls_back_otherwise() {
        assert_eq!(normalize("zh"), "zh");
        assert_eq!(normalize("en"), "en");
        assert_eq!(normalize("fr"), DEFAULT_LANG);
        assert_eq!(normalize("ZH"), DEFAULT_LANG);
        assert_eq!(normalize(""), DEFAULT_LANG);
    }

    /// en and zh must cover the exact same copy keys — never let one language drift.
    #[test]
    fn zh_and_en_cover_the_same_copy_keys() {
        for key in [CopyKey::TrayOpen, CopyKey::TraySettings, CopyKey::TrayQuit] {
            let en = label("en", key);
            let zh = label("zh", key);
            assert!(!en.is_empty(), "missing en copy for {key:?}");
            assert!(!zh.is_empty(), "missing zh copy for {key:?}");
        }
    }

    #[test]
    fn zh_labels_are_chinese_and_untranslated_brand_is_kept() {
        assert!(label("zh", CopyKey::TrayOpen).contains("OpenWorker"));
        assert!(label("zh", CopyKey::TraySettings).contains("设置"));
    }
}

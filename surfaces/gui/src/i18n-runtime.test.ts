// ADR 0002 — 运行时语言一致性冒烟（真实双目录 + 默认单例实例）：
// 初始化语言、<html lang> 同步、zh↔en 往返切换后取值与语言状态一致。
import { describe, expect, it } from "vitest";
import { getCurrentLanguage, initI18n, setLanguage } from "./i18n";

describe("i18n runtime consistency (ADR 0002)", () => {
  it("initializes to zh by default and syncs <html lang>", async () => {
    const i18n = await initI18n();
    expect(getCurrentLanguage()).toBe("zh");
    expect(document.documentElement.lang).toBe("zh-CN");
    expect(i18n.t("rail.open_board")).toBe("打开看板");
  });

  it("round-trips zh → en → zh and stays consistent", async () => {
    const i18n = await initI18n();
    await setLanguage("en");
    expect(getCurrentLanguage()).toBe("en");
    expect(document.documentElement.lang).toBe("en");
    expect(i18n.t("rail.open_board")).toBe("Open the board");
    expect(i18n.t("composer.usage_custom_unavailable")).toBe(
      "Context meter unavailable for custom models.",
    );

    await setLanguage("zh");
    expect(getCurrentLanguage()).toBe("zh");
    expect(document.documentElement.lang).toBe("zh-CN");
    expect(i18n.t("rail.open_board")).toBe("打开看板");
  });
});

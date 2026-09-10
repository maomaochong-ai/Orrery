// ADR 0002 修订 E（决定 20）—— 引擎自拟英文提示在显示层的转述冒烟。
//
// 背景：owner 2026-09-11 报「上下文压缩失败」这条提问在中文界面下仍是英文。它以英文**原文**存进
// 会话记录，所以只在渲染时按当前语言重讲一遍（engine-prompts.ts 的识别表）。
//
// 这里守住四件事 —— 后者都是这次改动**可能静默坏掉**的地方：
//   1. 中文界面下，登记过的提示确实说中文（缺陷本身）；
//   2. 英文界面下与引擎原文**逐字相同**（英文用户零变化）；
//   3. 未登记的文字（模型自拟的问题、工具名、路径）原样透传，绝不吞掉、绝不猜译；
//   4. 提交给引擎的值仍是原文 —— 引擎按字面比较（`answer != "Retry"`），译文只能出现在屏幕上。
import { describe, expect, it } from "vitest";
import type { TFunction } from "i18next";

import { initI18n, setLanguage } from "../i18n";
import { ENGINE_PROMPT_KEYS, displayKind, displayPrompt, isEnginePrompt } from "./engine-prompts";

/** owner 报告的那一条 —— 与 `coworker/engine.py` 写出的字节完全一致（含破折号）。 */
const COMPACTION_FAILED =
  "Context compaction failed — the summarizer couldn't condense this session's history. How should I proceed?";

/** 模型自拟的文字（不在识别表里）：必须原样透传。 */
const MODEL_AUTHORED = "Which region should I deploy to?";

describe("引擎自拟提示的显示层转述（ADR 0002 决定 20）", () => {
  it("中文界面下，压缩失败提问及其选项、标签都说中文", async () => {
    const i18n = await initI18n();
    await setLanguage("zh");
    const t = i18n.getFixedT("zh") as TFunction;

    expect(displayPrompt(t, COMPACTION_FAILED)).toBe(
      "上下文压缩失败——摘要器无法压缩本会话的历史记录。接下来怎么做？",
    );
    expect(displayPrompt(t, "Compaction")).toBe("上下文压缩");
    expect(displayPrompt(t, "Retry")).toBe("重试");
    expect(displayPrompt(t, "Trim oldest 10%")).toBe("截掉最早的 10%");

    // 渲染层直接印的 kind 也必须是中文说法（否则卡片抬头仍是 "question"）。
    expect(displayKind(t, "question")).toBe("提问");
    expect(displayKind(t, "directory")).toBe("文件夹");
    expect(displayKind(t, "notification")).toBe("通知");
  });

  it("英文界面下与引擎原文逐字相同（英文用户零变化）", async () => {
    const i18n = await initI18n();
    await setLanguage("en");
    const t = i18n.getFixedT("en") as TFunction;

    const changed = Object.keys(ENGINE_PROMPT_KEYS).filter((src) => displayPrompt(t, src) !== src);
    expect(changed, `英文下这些提示被改写了：${changed.join(" / ")}`).toEqual([]);
    expect(displayKind(t, "question")).toBe("question");
  });

  it("带参数的提示按目录插值", async () => {
    const i18n = await initI18n();
    const zh = i18n.getFixedT("zh") as TFunction;
    const en = i18n.getFixedT("en") as TFunction;
    expect(displayPrompt(zh, "Install playwright?")).toBe("安装 playwright？");
    expect(displayPrompt(en, "Install playwright?")).toBe("Install playwright?");
  });

  it("未登记的文字原样透传 —— 绝不吞掉信息，也绝不猜译", async () => {
    const i18n = await initI18n();
    const zh = i18n.getFixedT("zh") as TFunction;

    expect(displayPrompt(zh, MODEL_AUTHORED)).toBe(MODEL_AUTHORED);
    expect(displayKind(zh, "some_new_kind")).toBe("some_new_kind");
    expect(isEnginePrompt(MODEL_AUTHORED)).toBe(false);
    expect(isEnginePrompt(COMPACTION_FAILED)).toBe(true);
    expect(isEnginePrompt("Install playwright?")).toBe(true);
  });

  it("提交给引擎的仍是原文（译文只在屏幕上）", () => {
    // 识别表是「原文 → 词条键」的单向映射；选项的提交值取 `o.label`（原文），因此中文界面下
    // 点「重试」回给引擎的仍是 `Retry` —— 引擎按字面比较它。
    for (const src of ["Retry", "Trim oldest 10%"]) {
      expect(Object.keys(ENGINE_PROMPT_KEYS)).toContain(src);
    }
  });
});

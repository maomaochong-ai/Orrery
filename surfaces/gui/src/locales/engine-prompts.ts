// ADR 0002 修订 E（决定 20）—— 引擎自拟英文提示的「识别表」。
//
// 背景：引擎（`coworker/`）运行时会**自己拼**面向用户的英文句子（提问、选项、入箱卡片标题、
// 小节标签），随物品一起写进 Inbox。这些句子的性质由「谁写的」决定：它们代表我们的产品在向
// 用户说话，所以中文界面下必须说中文（owner 2026-09-11 报：「上下文压缩失败」的提问仍是英文）。
//
// 为什么不在引擎里改成中文：引擎不知道语言（语言由 shell 拥有，ADR 0001），而且**已经落库**的
// 旧物品改不了。在渲染层识别原文、用**当前语言**重讲一遍，新旧物品一起复原，也不依赖重启 ——
// 与「历史 notice 的渲染期复述」（决定 19 / legacy-notices.ts）同一条思路。
//
// 为什么这张表放在 `locales/`：表里是英文**原文**，不是界面文案本身，所以它是「关于文案的表」
// （已在 G4·locales 白名单登记）。真正的文案在 en.json / zh.json 的 `inbox.*` 下，用 t() 取。
//
// 两条硬规矩：
//   1. 表中键必须与引擎写出的字符串**逐字节一致**（含破折号 —— 与弯撇号）。对不上只会退回
//      英文原文，不会崩、不会丢信息 —— 宁可显示英文，也不显示句式乱掉的中文；
//   2. 模型自拟的文字（用户真正问的问题、工具名、文件路径）**不在表里**，原样透传。它们是
//      内容而不是界面文案（同 humanize.ts 的原则）。用户自拟内容本来就是它自己写时的语言。
//
// 维护规则：引擎新增一处自拟提示 → 本表加一行 + en/zh 各加一条词条。更彻底的做法是让引擎改发
// 键名/结构字段（那时本表对应行即可删除）；在那之前，这里是渲染层的唯一收敛点。
//
// 英文值一律与引擎原文逐字相同 —— 英文界面下因此**零变化**，本表只为其他语言提供转述入口。

import type { TFunction } from "i18next";

/**
 * 引擎写出的英文原文 → 目录键。只增不改；键必须与 `coworker/` 里的字面量逐字节一致。
 */
export const ENGINE_PROMPT_KEYS: Record<string, string> = {
  // coworker/engine.py — 上下文压缩失败时的提问（owner 报告的那一条）
  "Context compaction failed — the summarizer couldn't condense this session's history. How should I proceed?":
    "inbox.prompt_compaction_failed",
  Compaction: "inbox.label_compaction",
  // 上一条提问的两个选项。屏幕上是中文，回给引擎的仍是 "Retry" / "Trim oldest 10%" 原文
  // （engine.py 按字面比较 `answer != "Retry"`）—— 翻译只发生在显示层。
  Retry: "inbox.option_retry",
  "Trim oldest 10%": "inbox.option_trim_oldest",
  // coworker/server/app.py、coworker/server/manager.py — 入箱卡片标题
  "Grant access to a folder?": "inbox.title_grant_folder",
  "Approve the plan?": "inbox.title_approve_plan",
  "Create this team?": "inbox.title_create_team",
  "Approve the proposed work items?": "inbox.title_approve_items",
  "Install a tool?": "inbox.title_install_tool",
};

/**
 * 带参数的引擎提示：先按注释的正则取值，再交给目录插值。
 * 放在表外是因为这类句子没有固定原文，正好也是「引擎该改发结构字段」的目标形态。
 */
const ENGINE_PROMPT_TEMPLATES: Array<{ re: RegExp; catalogKey: string }> = [
  // app.py: f"Install {name}?" if name else "Install a tool?"
  { re: /^Install (.+)\?$/, catalogKey: "inbox.title_install_named" },
];

/** 模板类提示在引擎源码里的字面形态（G8 用它盯住措辞漂移）。 */
export const ENGINE_PROMPT_TEMPLATE_LITERALS = ["Install {name}?"];

/** 模板类提示用到的目录键（G8 用它核对双语词条）。 */
export const ENGINE_PROMPT_TEMPLATE_KEYS = ENGINE_PROMPT_TEMPLATES.map((tpl) => tpl.catalogKey);

/**
 * 入箱物品的 kind（api.ts 的 `InboxItem.kind` 联合类型）→ 标签键。
 * 这不是英文文案，而是线上标识符（`directory`、`plan`…），但它会作为小节标题直接显示，
 * 因此同样需要一个本地化说法。
 */
export const INBOX_KIND_KEYS: Record<string, string> = {
  approval: "inbox.label_kind_approval",
  question: "inbox.label_kind_question",
  notification: "inbox.label_kind_notification",
  directory: "inbox.label_kind_directory",
  plan: "inbox.label_kind_plan",
};

/** 该串是否已被登记为引擎自拟提示（供测试与调用方判定，不依赖具体措辞）。 */
export function isEnginePrompt(key: string): boolean {
  if (key in ENGINE_PROMPT_KEYS) return true;
  return ENGINE_PROMPT_TEMPLATES.some((tpl) => tpl.re.test(key));
}

/**
 * 显示用文案：已登记的引擎原文按当前语言转述，未登记的原样返回。
 * 返回值**不是**用户要提交的答案 —— 提交值必须永远用原文（见 InboxItemCard 的选项处理）。
 */
export function displayPrompt(t: TFunction, key: string): string {
  const catalogKey = ENGINE_PROMPT_KEYS[key];
  if (catalogKey) return t(catalogKey);
  for (const tpl of ENGINE_PROMPT_TEMPLATES) {
    const m = tpl.re.exec(key);
    if (m) return t(tpl.catalogKey, { name: m[1] });
  }
  return key; // 未登记 → 原样透传（诚实失败：宁可英文，不要错译）
}

/** 显示用 kind 标签：未知 kind 原样返回，绝不吞掉信息。 */
export function displayKind(t: TFunction, kind: string): string {
  const catalogKey = INBOX_KIND_KEYS[kind];
  return catalogKey ? t(catalogKey) : kind;
}

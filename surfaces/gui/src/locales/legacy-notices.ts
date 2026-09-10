// ADR 0002（修订 D）—— 历史 notice 的「冻结英文句」识别表。
//
// 为什么这张表在 locales/ 而不在组件旁边：这些英文句子**不是 UI copy**，而是旧版本写进用户
// transcript 的**磁盘值**。渲染时只拿它做一件事——认出这是哪一条标记——随后交给目录用当前
// 语言重讲一遍（`app.notice.*`）。它们既不显示、也不翻译，因此：
//   1. 不放进 en.json/zh.json：进去就成了可翻译的 copy，日后改词条会静默让历史识别失效；
//   2. 也不该被 G4「硬编码文案」守卫当成漏网的 UI 文案 —— 与 hygiene-allowlist.ts 同处
//      locales/，语义就是「关于文案的表，不是文案」。
//
// 维护规则：只增不改，且必须与当年写出的字节完全一致（含破折号、句点）。最坏情况也只是多
// 一条历史记录按英文原样回放（诚实，但不理想），不会崩。**禁止**与 en.json/zh.json 对齐。
//
// 为何需要：旧版只写句子、不写结构字段（`reason` / `mode`），前端遇到这种标记只能原样回放
// 英文，于是中文界面里残留英文（owner 2026-09-11 报）。带结构字段的新标记不走这张表。

/** 压缩标记的 `reason` 取值（旧标记只有句子，没有 `reason`）。 */
export const LEGACY_COMPACTED_REASON: Record<string, "summarize" | "trim"> = {
  "Context compacted — earlier turns were summarized": "summarize",
  "Context trimmed — oldest turns dropped (summary unavailable)": "trim",
};

/** 权限模式标记的 `mode` 取值（旧标记只有句子，没有 `mode`）。 */
export const LEGACY_SWITCH_MODE: Record<string, string> = {
  "Discuss is on.": "discuss",
  "Plan is on.": "plan",
  "Ask for approval is on.": "interactive",
  // `auto` 与 `bypass-approvals` 显示同一个名字，旧标记只能是后者（前者是同一模式的旧拼写）。
  "Bypass approvals is on.": "bypass-approvals",
  "Auto-approve is on.": "auto-approve",
};

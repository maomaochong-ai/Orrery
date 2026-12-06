// ADR 0002 — zh 值合规豁免词表（G3 守卫共用）。
//
// zh 目录的值允许与 en 相同（或含这些拉丁词），仅当其中"实义英文"全部来自：
//   1. 品牌 / 产品名（仪象台 / Orrery、Slack…）
//   2. 计量单位（tokens、KB…）
//   3. 格式 / 协议 / 平台名（JSON、oauth、macOS…）
//   4. 语言自名（English）
// 或整条值只是插值模板（{{…}} 之外无实义英文）。
// 新增词条 = 人工确认该 token 确属上述类别（漏译会因此被静默放过，谨慎添加）。
export const BRAND_WORDS = [
  "Orrery",
  // 保留原因：产品品牌已改为「仪象台 / Orrery」，但仍有若干条目在讲上游服务与磁盘
  // 事实对象（OpenWorker Cloud / @OpenWorker 机器人 / ~/OpenWorker 路径），一律不改。
  // 见 ADR 0003（品牌迁移记录已随 docs/brand/ 删除）。
  "OpenWorker",
  "coworker",
  "Slack",
  "Gmail",
  "Jira",
  "Linear",
  "Notion",
  "GitHub",
  "GitLab",
  "MCP",
  "OW",
  "Claude",
  "Gemini",
  "GPT",
  "Bedrock",
  "AWS",
  "Ollama",
  "OpenRouter",
  "Anthropic",
  "OpenAI",
  "DeepSeek",
  "Luma",
  "Lumina",
  "Labs",
  "Chrome",
  "Firefox",
  "Safari",
  "Edge",
  "Zoom",
  "Teams",
  "Outlook",
  "Vercel",
  "Hugging",
] as const;

export const UNIT_WORDS = [
  "tokens",
  "token",
  "chars",
  "characters",
  "words",
  "lines",
  "items",
  "seconds",
  "minutes",
  "hours",
  "days",
  "weeks",
  "KB",
  "MB",
  "GB",
  "TB",
  "KiB",
  "MiB",
  "GiB",
  "TiB",
  "ms",
  "px",
] as const;

export const FORMAT_WORDS = [
  "English",
  "JSON",
  "YAML",
  "CSV",
  "PDF",
  "XML",
  "HTML",
  "CSS",
  "URL",
  "HTTP",
  "HTTPS",
  "SSH",
  "SQL",
  "oauth",
  "mcp",
  "npm",
  "pnpm",
  "macOS",
  "Windows",
  "iOS",
  "Android",
  "iPadOS",
  "Linux",
] as const;

/** 语言自名：合法地以拉丁字母出现在语言切换界面上。 */
export const LANGUAGE_SELF_NAMES = ["English"] as const;

export const ALLOWED_TOKENS: ReadonlySet<string> = new Set<string>([
  ...BRAND_WORDS,
  ...UNIT_WORDS,
  ...FORMAT_WORDS,
  ...LANGUAGE_SELF_NAMES,
]);

const ESCAPE = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 移除值中的 i18next 插值表达式 {{…}}（视为格式，不算实义英文）。 */
export function stripInterpolations(value: string): string {
  return value.replace(/\{\{[^}]*\}\}/g, " ");
}

/** 按整词边界（大小写不敏感）移除豁免表中的拉丁 token。 */
export function stripAllowedTokens(value: string): string {
  let out = value;
  for (const w of ALLOWED_TOKENS) {
    if (w.length < 2) continue;
    out = out.replace(new RegExp(`\\b${ESCAPE(w)}\\b`, "gi"), " ");
  }
  return out;
}

export function hasCjk(value: string): boolean {
  return /[\u3400-\u4dbf\u4e00-\u9fff]/.test(value);
}

export function latinTokens(value: string): string[] {
  return value.match(/[A-Za-z]+/g) ?? [];
}

/**
 * 剥掉插值、豁免词与单字母残余后，剩下的"实义拉丁词"。
 * 空数组 ⇒ 该值在合规意义上不是英文内容（格式/品牌/单位皆可）。
 */
export function residualLatinTokens(value: string): string[] {
  const stripped = stripAllowedTokens(stripInterpolations(value));
  return latinTokens(stripped).filter((w) => w.length > 1);
}

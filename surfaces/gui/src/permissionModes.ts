// ADR 0002（修订 F，编号 7）—— 权限模式的「名字归属」。
//
// 背景（owner 报 2026-09-11）：中文界面的输入框下方，模式胶囊显示的是原始枚举值
// `bypass-approvals`。根因不是缺译文——译文一直在（`composer.mode.*`）——而是渲染层拿一张
// 只认得旧别名 `auto` 的小表去查当前模式；服务端改用规范值后查不到，于是把标识符原样吐到
// 界面上。同类缺口还有 `plan` / `custom`：选择器当前不提供它们，但会话一旦已处于该模式，
// 胶囊、悬停标题与回放通知都还要显示名字。
//
// 所以这里的契约是**完备性**：服务端 `Mode` 枚举（coworker/permissions.py）里的每个值都必须
// 在这里有名字。少了就是守卫测试失败，而不是用户看到 `plan` 这样的标识符。
//
// 语言解析放在函数内取 i18n 实例（模块级固定语言是 ADR 0002 决定 6 明令禁止的）：语言主权
// 归主进程，渲染期按当前语言取值。
import { getI18n } from "react-i18next";

/** 服务端枚举的旧拼写 → 规范值。目前只有一条：`auto` 是 `bypass-approvals` 改名前的写法
 * （permissions.py:Mode._missing_ 同样接受它），旧会话与旧配置里存的是旧名。 */
const LEGACY_MODE: Record<string, string> = { auto: "bypass-approvals" };

/** 把一个线上的模式值归一成规范值（`auto` → `bypass-approvals`）。未知值原样返回。 */
export function normalizeMode(value?: string | null): string {
  if (!value) return "";
  return LEGACY_MODE[value] ?? value;
}

/** 服务端可上报的**每一个**模式 → 标签键。**选择器不提供的 `plan` / `custom` 也必须在列**：
 * 隐藏的是入口，不是名字。新增模式而不在此命名 = 用户直接看到英文标识符。 */
export const MODE_LABEL_KEY: Record<string, string> = {
  discuss: "composer.mode.discuss",
  plan: "composer.mode.plan",
  interactive: "composer.mode.interactive",
  "bypass-approvals": "composer.mode.auto",
  "auto-approve": "composer.mode.auto_approve",
  custom: "composer.mode.custom",
};

/** 模式的用户可见名字（`auto-approve` → 「自动审批」）。转写标记、助手详情等所有展示面都读
 * 这里，保证「用户选的时候叫什么，别处就叫什么」。
 *
 * 只有当这个构建压根不认识该模式时才回退成原值——对于一个真实存在的模式，回退成标识符正是
 * 本轮要消灭的缺陷，由守卫测试钉死。 */
export function modeLabel(value: string): string {
  const key = MODE_LABEL_KEY[normalizeMode(value)];
  return key ? getI18n().t(key) : value;
}

/** 模式的一句话说明（选择器里的副标题）。隐藏模式没有说明，返回 undefined。 */
export const MODE_DESCRIPTION_KEY: Record<string, string> = {
  discuss: "composer.mode.discuss_desc",
  plan: "composer.mode.plan_desc",
  interactive: "composer.mode.interactive_desc",
  "bypass-approvals": "composer.mode.auto_desc",
  "auto-approve": "composer.mode.auto_approve_desc",
  custom: "composer.mode.custom_desc",
};

# 实现方案 · Renderer 模块：首帧语言解析、默认中文与两态切换

> 主题模块：`renderer`（React GUI，`surfaces/gui/src`）
> 依据：ADR 0001 决定 2 / 3 / 5 / 6 / 7 与落地清单 P1。
> 状态：已实施（2026-09-09）

## 目标

1. 语言偏好单一事实来源 = Shell `desktop.json`；Renderer 首帧经 IPC `get_language` 取初值，主界面无英文闪烁窗口。
2. 产品默认中文：Shell 无显式选择（含浏览器开发模式）→ `zh`；**不再跟随系统 locale**。
3. 设置页语言选择收敛为两态：中文 / English（移除"跟随系统"）。
4. 一次性迁移旧 `localStorage["openworker.lang"]` 显式选择到 Shell 配置，随后退役该键。
5. 切换即生效：`changeLanguage`（界面即时）+ `invoke("set_language")`（落盘 + 托盘重建）。

## 改动文件

| 文件 | 动作 | 内容 |
| --- | --- | --- |
| `src/tauri.ts` | 修改 | 新增 `getLanguage()`、`setShellLanguage()` 外壳桥 |
| `src/i18n.ts` | 修改 | 重写语言解析：IPC 初值 → 默认 zh → 一次性迁移；`setLanguage` 双写；删 `getStoredLanguage` |
| `src/components/SettingsView.tsx` | 修改 | 两态选择器；状态初始化改用 `getCurrentLanguage()` |
| `src/locales/en.json`、`zh.json` | 修改 | 删除 `settings.language_system` 词条；更新 `settings.language_help` 文案 |

## 设计

### tauri.ts（外壳桥，沿用文件内 invoke 约定）

```ts
/** 外壳持久化的语言选择（desktop.json.lang）；用户从未显式选择时为 null。 */
export const getLanguage = () => invoke<string | null>("get_language");
/** 把语言选择持久化到外壳（desktop.json）——语言偏好的单一事实来源。 */
export const setShellLanguage = (lang: string) => invoke<void>("set_language", { lang });
```

浏览器（非 Tauri）下 `invoke` 返回 null / 静默失败，与现有桥一致。

### i18n.ts 解析顺序

```
生效语言 = shellLang(显式) ?? legacyLocalStorage(仅一次性，写回 Shell 后退役) ?? DEFAULT_LANG("zh")
```

- `DEFAULT_LANG: Lang = "zh"`，`SUPPORTED_LANGS = ["en", "zh"]` 保持不变。
- `resolveInitialLanguage()`：仅 Tauri 下调用 `get_language`；取到合法值时**同时清除**遗留 localStorage
  键（Shell 已胜出）；取不到且存在合法 legacy 值时，调 `setShellLanguage(legacy)` 落盘后返回 legacy；
  其余情况返回 `zh`。
- `initI18n()`：`await resolveInitialLanguage()` 后再 `i18n.init({ lng, fallbackLng: "en", ... })`。
  入口 `main.tsx` 本就 `await initI18n()` 后才渲染首帧——无闪窗。
- `setLanguage(lang: Lang)`：Tauri 下 `void setShellLanguage(lang)`（落盘 + 托盘重建）+ `return i18n.changeLanguage(lang)`。
- `getCurrentLanguage(): Lang`：按 `i18n.language` 归一到两态；供设置页初始化。
- 删除 `getStoredLanguage()` 与 localStorage 读写（迁移路径除外）。`STORAGE_KEY` 改名 `LEGACY_KEY` 并加注释说明一次性用途。

### SettingsView.tsx

- 状态：`useState<Lang>(() => getCurrentLanguage())`（renderer 渲染前 i18n 已初始化，天然拿到生效语言，含迁移后的结果）。
- `changeLang(lang: Lang)`：置状态 + `void setI18nLanguage(lang)`。
- 选择器映射改为 `(["en","zh"] as const)` 两态；选项文案取 `t("settings.language_zh")` / `t("settings.language_en")`
  （zh 选项"中文"、en 选项"English"两种语言下显示一致，无需翻译变化）。
- 移除对 `getStoredLanguage` 与 `"system"` 态的一切引用。

### locale 资源

- 两文件同时删除 `settings.language_system`（选项已不存在；en/zh 同步删除以维持 locales.test 键集一致）。
- `settings.language_help` 更新为声明默认中文的文案：
  en: `Chinese is the default. Switching takes effect immediately.`
  zh: `界面默认中文，切换语言立即生效。`

## 测试

- 保留 `src/locales/locales.test.ts`（en/zh base-key 一致，删除后仍须通过）。
- `cd surfaces/gui && npm test && npx tsc --noEmit`。
- 语言解析纯函数未单测（依赖 `__TAURI__` 与 localStorage，jsdom 环境与既有测试配置不匹配）；
  以手动验收 + Rust 单测覆盖两端行为。

## 手动验收

1. 全新安装/未选择语言：启动即中文界面、中文托盘（不再跟随系统英文）。
2. 设置切 English：界面即时变英文，托盘菜单变 `Open OpenWorker / Settings / Quit`。
3. 重启应用：语言保持，首帧无中文/英文闪烁。
4. 升级路径：老用户 localStorage 存过 `en` → 首次启动英文一次、`desktop.json` 写入 `en` 且
   `openworker.lang` 键被移除；此后以配置为准。
5. 浏览器 `npm run dev`（非 Tauri）：默认中文，切换仅作用于当前会话（不报错）。

## 风险与回滚

- IPC 取语言是异步的，但 `initI18n` 在首帧渲染前 await——不引入白屏/闪文。
- 迁移写盘失败（setShellLanguage 静默失败）→ 当次会话仍按 legacy 显示，下次启动重试，无数据损坏。
- 回滚：恢复 i18n.ts 旧实现即可；Shell 侧多余字段不影响运行。

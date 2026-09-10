# 0001 · 国际化：沿用 i18next，中文为主，语言偏好由外壳持有

> 状态：Accepted（2026-09-09）
> 参考实现：open-vetta ADR 0031《desktop i18n: i18next, semantic keys, main-owned language》；
> open-vetta ADR 0033（插件 NLS）在本仓库无对等面，不适用，其"多面 catalog + 宿主语言同步"思路留给未来引擎文本专项。
> 范围决定：2026-09-09 产品决策 —— ① 本轮覆盖 GUI 收尾 + Tauri 外壳原生文案；② 中文为主、默认中文；
> 范围决定：renderer + 外壳（托盘/原生文案）；引擎内部文案不译（另立 ADR 时评估）；plugin/iframe 面见实施计划说明。
>
> 修订注（2026-09-09）：决定 8 的"fallback 代价条款"与附录"守卫现状"已被 0002《国际化零盲区守卫》收紧——zh 零未译 UI copy 为产品不变量，新增 G2/G3/G4 三道 CI 守卫与运行时自检；冲突处以 0002 为准。
>
> 修订注（2026-09-11）：品牌名已按 **0003《品牌：「仪象台 / Orrery」》** 变更 —— `OpenWorker` 不再作为本产品对外品牌（降为上游归属与技术底座）。**「品牌名不翻译」的原则继续有效**（0003 明确沿用决定 8），但含义更新为：**一个语言一个官方拼写**（en `Orrery` / zh `仪象台`），两者**不是互译关系、均不机器翻译**。正文中引用旧品牌名的条目见下方行内标注。
>
> 读法约定：标题含「现状基线」的段落是**当时实测的历史事实**，保留原样不改字；**「沿用 / 拒绝 / 将来」等仍生效的条目**才带行内修订注（见决定 8）。

## 结论（TL;DR）

- **框架不再重选**：renderer 沿用上游已落地的 i18next / react-i18next，单一 `translation` 命名空间 + 域前缀嵌套 key。React 层**已完成**国际化（51 个生产组件中 46 个接 `useTranslation`，其余 5 个为无自身文案的展示原语），本轮只做收尾审计。
- **语言策略改为中文为主**：默认语言 zh；en 为可选语言；**默认不再跟随系统 locale**。`en.json` 保留为"键结构基准"（对齐上游 PR、含完整复数形态），`zh.json` 为产品主值；fallback 仍为 en，作为结构兜底。
- **语言偏好 SoT 迁移到外壳**（照搬 0031 的 main-owned 模式）：新增 `desktop.json` 的 `lang` 字段，Rust 启动即读 → 托盘菜单按其语言构建；renderer 在首帧渲染前经同步语义的 `invoke("get_language")` 取初值，无英文闪烁窗口。
- **Tauri 原生文案本地化**：托盘 3 项 + tooltip 等约 10 条文案建立 Rust 侧微型键表（zh/en 双份），与 renderer 同语言观感。
- **本轮边界**：coworker 引擎的内部文案、日志、LLM 提示词及 Slack/Teams/邮件等通道正文模板**不纳入**（与 0031 例外清单一致）；将来需要时另立 ADR（复用 0033 思路：按面 catalog + 宿主语言同步）。

## 背景：现状核查（基线事实，2026-09-09 复核）

### Renderer（React，surfaces/gui/src）

| 项 | 现状 | 说明 |
| --- | --- | --- |
| 框架 | i18next + react-i18next | 上游已完成基建，勿重写 |
| key 形态 | 单 ns + 域前缀嵌套（`sidebar.*`、`settings.*`、`rail.*`…） | 54 个顶层域；与 0031"每域一文件"的差异属可接受偏离（见"关键取舍"） |
| 覆盖 | 51 个生产组件中 46 个 import react-i18next | 未接的 5 个（Icon / personaIcon / Dropdown / brandIcons / Toggle）均为无自身文案的展示原语 |
| 资源文件 | `src/locales/en.json`、`zh.json` | 叶子键各 1500+；二者差集 = 35 个 `_one` 复数变体（zh 合法省略，见下） |
| 语言来源 | `localStorage["openworker.lang"]`；显式选择优先，否则跟随系统 locale（`navigator.language` 以 zh 开头→zh，否则 en） | 见 `src/i18n.ts` |
| fallback | en | 保留 |
| 切换 UI | 设置页三态选择（中文 / English / 跟随系统），`getStoredLanguage() ?? "system"` | 需收敛为两态 |
| 一致性守卫 | `src/locales/locales.test.ts`：按**剥离复数后缀后的 base key** 断言 en/zh 键集一致 | 已在 CI 门禁（ci.yml → `npm test`，vitest run） |

**关于"zh 缺 35 个 key"的澄清**：zh 缺失的 35 个全部是 `key_one` 复数变体。中文没有"单数/复数"语法范畴，i18next 对 zh 的 count=1 也解析 `_other` 形态，故 zh 合法地只存 `_other`，**不是缺口**。代码中另有 24 个静态标记"缺失"的引用，逐一核验后全部为带 `{count}` 的复数基名调用（如 `t("rail.board_chip_active", { count })`），运行期由 i18next 复数解析命中 `_one`/`_other`，**亦非缺口**。即：renderer 文案层无真实缺口。

### Tauri 外壳（Rust，surfaces/gui/src-tauri，`openworker-desktop`，lib.rs 约 900 行）

- Tauri v2；plugins：dialog / autostart / single-instance / updater。
- 托盘：3 个菜单项 `Open OpenWorker` / `Settings` / `Quit` + tooltip `OpenWorker`，**文案硬编码英文**，无任何 i18n 机制；设置项通过 `window.eval` 派发 `coworker:open-settings` CustomEvent。
- 窗口标题 `OpenWorker`（品牌名，见"决定：沿用"）。
- 关闭即隐藏到托盘（sidecar 保活），托盘在窗口关闭/首窗未建时仍可见 → **原生文案必须先于 renderer 确定语言**。
- **已有桌面偏好文件** `desktop.json`（`state_dir()/desktop.json`；Windows `%APPDATA%\coworker`，POSIX `~/.config/coworker`，`COWORKER_STATE_DIR` 可覆盖），目前仅存 `keep_awake`，且 `write_keep_awake_pref` 是**整文件覆写**（写入 `{"keep_awake": …}`）——新增 `lang` 时必须升级为"读-改-合并写"。

### coworker 引擎（Python）

全仓 0 个含中文的 .py 文件，对外文本均为英文且无 i18n 机制。本轮明确不纳入（边界见"决定：拒绝/边界"）。

## 目标与不做什么

**目标**
1. 中文为主的产品语言：默认中文；英文用户可显式切到 en。
2. 语言偏好单一事实来源（SoT）在外壳配置；renderer、托盘菜单、后续通知/对话框同语言、同一次切换生效。
3. 首帧与托盘零"英文闪烁"。
4. 保留回馈上游的可行路径（结构上不与上游 en-source 脱钩）。
5. 收尾验证 renderer 现有实现并建立语言相关测试守卫。

**不做什么（本轮边界，同 0031 例外清单）**
- coworker 引擎内部文案、注释、日志、LLM 提示词 → 不抽（回传模型的文本属于数据通道，翻译会破坏语义）。
- Slack/Teams/邮件等通道对外正文模板 → 不抽（另立 ADR 时按 0033 思路做"每面 catalog + 宿主语言同步"）。
- CLI / TUI / Web 前端、e2e 测试文案、图标/无障碍标注中与文案无关的部分。
- 不引入新 i18n 框架、不做 renderer 资源文件重构（单文件嵌套沿用）。

## 决定

### 采用

1. **框架与 key 风格沿用现状**（i18next 单 ns + 域前缀语义 key）。renderer 已完成抽离，本轮不迁移资源结构；新文案一律语义 key，禁止组件内直写文案。

2. **中文为主、默认中文、显式才切英文**：
   - `desktop.json` 无 `lang` 或值非法 → 默认 `zh`（不再按系统 locale 推断）。
   - 设置页语言选择收敛为**两态**（中文 / English），移除"跟随系统"。
   - `zh.json` 为产品主语言值，`en.json` 为键结构基准（见决定 8）。

3. **语言 SoT = 外壳配置文件 `desktop.json.lang`**（照搬 0031"main-owned language"）：
   - 启动序：Rust 读 `desktop.json` 得到 `lang`（缺省 zh）→ 按该语言构建托盘菜单与 tooltip → 建窗。
   - Renderer 首帧：`initI18n` 先经 `invoke("get_language")` 取外壳语言作为 `lng` 初值，完成后再渲染内容（现有入口本就 await initI18n，无可见英文闪窗）。
   - renderer **不再读写** `localStorage["openworker.lang"]`，该键退役。

4. **Rust 侧原生文案微型键表**：托盘 `open/settings/quit`、tooltip 等约 10 条，在 `src-tauri` 内以 `zh/en` 双份键表（`LangKey` 枚举 + `t(key)`，或等价的最小实现）提供；不做完整 i18next 移植（10 条键不值得）。以单元测试断言 zh/en 键集一致。

5. **切换协议**：设置页 → `i18n.changeLanguage(lang)`（即时生效）+ `invoke("set_language", lang)` → Rust 合并写 `desktop.json`（读-改-写，**不覆写 `keep_awake`**）→ 用新语言重建托盘菜单（`TrayIcon::set_menu`）与 tooltip。renderer 与托盘由同一次用户动作驱动，无需事件广播。

6. **旧用户数据迁移（一次性）**：renderer 首启时若外壳配置无 `lang` 且旧 `localStorage["openworker.lang"]` 存在 → 以该值为初值并 `invoke("set_language")` 落盘，随后移除旧键。尊重老用户显式选择，避免升级后被重置为中文的突兀感。

7. **测试与守卫**：
   - 保留 `locales.test.ts`（en/zh base-key 一致），继续在 CI 的 `npm test` 中运行。
   - 新增：Rust 键表 zh/en 对称测试；`desktop.json` `lang` 解析与合并写入单测（含 keep_awake 共存用例）。
   - 语言切换路径（含托盘菜单重建、首帧语言）纳入手动验收清单（见"落地清单 P2"）。

### 拒绝

- **语言 SoT 留在 renderer localStorage** —— 0031 已论证：托盘/原生 UI 先于窗口内容出现（本仓托盘在首窗未建、关闭隐藏后仍存活），renderer 存储无法在正确时机喂给原生层；且双 SoT 必漂移。
- **默认跟随系统 locale** —— 主语言优先原则：英文系统用户首启也见中文（可在设置切换），与 open-vetta 默认主语言的做法一致；产品语言不该被 OS 语言劫持。
- **托盘/原生菜单交给 OS 或系统菜单语言** —— 托盘是产品 UI 的一部分，语言应跟随产品语言而非系统语言。
- **本轮把 coworker 引擎文本纳入 i18n** —— 见"不做什么"；范围失控会拖垮本轮闭环。

### 沿用

- **`en.json` 为键结构基准 / 开发源语，`zh.json` 为产品主值；`fallbackLng` 仍为 en。** 理由：上游（openworker 开源仓）与社区 PR 以 en 为源、含完整复数形态；以 en 为结构源可零摩擦同步上游新增 key。中文 UI 偶遇未译新键时短暂回退英文显示，直到补译 —— 这是"对齐上游"与"zh 零英文"之间刻意选择的代价。新增文案流程：**结构键先落 en.json，同时补 zh.json**；`locales.test.ts` 强制键集一致，漏补即 CI 红。
- **窗口标题与品牌名 `OpenWorker`、`coworker` 等产品标识不翻译**（品牌名原则，同 0031；`Open OpenWorker` 菜单项中的产品名部分同理不译）。
  > 行内修订（2026-09-11，0003）：品牌名已由 `OpenWorker` 改为 **`Orrery` / `仪象台`**，托盘项亦已由 `Open OpenWorker` 改为 `Open Orrery` / `打开仪象台`。**本条的原则不变**（品牌名作为专有名词不参与翻译、不作为可翻译词条进入 renderer 文案目录）；仅**所引品牌名与新口径以 0003 为准**。注意 `coworker` / `OpenWorker` 作为**引擎内部标识**（包名、环境变量、HTTP 头、状态目录）仍不译 —— 它们是内部标识而非品牌。
- **renderer 现有资源结构、i18n.ts 的导出契约**（`SUPPORTED_LANGS` / `initI18n` / `setLanguage` / `getCurrentLanguage`），改造只动其内部实现（存储后端从 localStorage 换成外壳 IPC），外部调用点尽量不动。

### 将来（不在本轮承诺）

- coworker 引擎对外文本的 i18n 专项：按面（通道）建 catalog，语言由宿主（外壳配置）同步 —— open-vetta 0033 的移植版，需另立 ADR。
- 若原生文案规模超过 ~30 条或出现多语言平台差异，把 Rust 微型键表升级为与 renderer 同源生成的 catalog 子集。

## 关键取舍

| 取舍 | 选择 | 代价 | 收益 |
| --- | --- | --- | --- |
| 语言 SoT 位置 | 外壳 `desktop.json`（照搬 0031） | i18n.ts 启动路径改异步取 IPC；外壳需实现合并写 | 托盘/首帧语言一致、单一事实来源、为将来多进程/多面铺路 |
| 默认语言 | zh（不跟随系统） | 英文系统用户首启见中文，需自行切换一次 | 主语言优先，中文产品观感稳定；与 open-vetta 一致 |
| 结构源 vs 主语言 | en 结构基准 + zh 产品主值 + fallback en | 上游新键未译前中文 UI 短暂回退英文 | 与上游 PR 零摩擦同步；键结构永不丢 |
| renderer 资源形态 | 沿用单文件嵌套（不迁每域一文件） | 与 0031 文件组织不一致 | 零迁移成本；parity 测试按扁平 base-key 工作，两种形态等价 |
| 原生文案方案 | Rust 微型键表（~10 条） | 键表与 renderer 目录不同源 | 不为 10 条键引入 i18next Rust 移植；够用到 ~30 条 |

## 若改变主意（何时应回头）

- **若决定以英文为主回馈上游**（en 默认 + 跟随系统）：只需把默认语言改回 en 并让 `resolveLang` 恢复系统推断 —— renderer 抽离成果全部保留，外壳 SoT 也可保留（配置写 en 即可）。本 ADR 决定 2、3 的语言策略部分撤销，决定 1、4、5、6、7 不变。
- **若原生文案规模显著增长**：放弃微型键表，改共享 catalog（见"将来"），决定 4 撤销。
- **若上游不再同步**（仓库转为纯中文产品线）：可把 zh 提升为结构源、en 降为可选 —— 决定 8 中"en 为结构基准"撤销，其余不变。

## 落地清单（后续执行顺序）

- **P0 外壳**：`desktop.json` 读/合并写（保留 keep_awake）→ `get_language` / `set_language` command → Rust 键表 + 托盘菜单按语言构建与重建。
- **P1 renderer**：`initI18n` 首帧经 IPC 取语言（默认 zh）→ `setLanguage` 双写（changeLanguage + IPC）→ 移除"跟随系统"态与 localStorage 读写 → 一次性旧值迁移 → 设置页文案收敛两态。
- **P2 验证**：Rust 单测（键表对称、desktop.json 合并）、vitest 全绿、macOS/Windows 手动验收（托盘文案、切换后托盘重建、首帧无英文闪、关闭到托盘后再开语言正确）。
- **P3 审计附录收尾**：按上文复核口径复查 24 个复数基名调用与 5 个展示原语组件，输出验收结论。

## 附录：核查方法（可复跑）

- 键集差异：对 en/zh.json 递归展平叶子键，比较时剥离 `_one`/`_other` 复数后缀；en-only 35 = `_one` 变体（合法省略），zh-only = 0。
- 静态引用盘点：正则抽取生产代码 `t("…")` 字面量（排除 locales/测试），与 en.json 基名比对，24 处差异全部为复数基名调用。
- 组件覆盖：按目录扫描 `*.tsx`（排除 .test.）中 `react-i18next` import。
- 守卫现状：ci.yml `npm test`（vitest run，含 locales.test.ts）已在门禁。

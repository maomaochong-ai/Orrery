# 中文界面残留英文明细（清查清单）

> 范围：surfaces/gui renderer（Tauri shell 侧另见 ADR 0001/0031）。
> 方法：以「用户可见」为判定，逐类扫描 tsx/ts；G2/G3/G4 守卫（ADR 0002）与 locales 键集一致性已纳入 `npm test`。
> 结论口径：**边界分类**（UI copy / 产品名 / 内容槽 / 用户数据 / 区域格式），凡非「UI copy」者不属于漏译。
>
> **修订（2026-09-10，编号 2）**：本文首发时的结论「renderer 静态残留已无必修项」**已被推翻**。漏掉的三处真实来源：纯逻辑 `.ts` 模块（`humanize.ts` 整模块英文模板）、对话回放通知、服务端下发文案。教训：把「扫描未命中」当成「无残留」；且 G4 基线里 24 条全是假阳性（Tailwind 类串 / 类型断言），把豁免额占满而掩盖了真债。修正后：扫描范围显式覆盖 `.ts`，基线归零，新增 G5（日期语言）/G6（扫描范围）守卫。详见 §2 第 10–14 行与 ADR 0002 修订 A。
>
> **修订（2026-09-11，编号 3）**：编号 2 之后又出现一类漏项——**「有译文、没接线」**。中文界面里内置助手的名字/简介仍是英文（侧边栏「按同事筛选」下拉列 `OpenWorker` / `Cloud Posture Coworker`，会话初始化菜单里中文名旁边跟着英文简介）。`personaNames.<id>` 目录早就齐了、`personaScope.ts` 也早就提供了 helper，只是若干渲染点没调用（`personaTagline` 甚至一次都没被调用过）。本行第 3 行的旧决策「维持英文」因此**已被推翻**，改为「显示层按目录本地化」；新增守卫 **G7**，把「目录覆盖」与「渲染接线」分别断言。详见 §2 第 15–17 行、§4、ADR 0002 修订 B。

---

## 1. 边界分类（判断一项英文是否需要处理，先对号入座）

| 类别 | 定义 | 中文界面是否必须中文 | 处理 |
|---|---|---|---|
| **UI copy** | 界面标签、按钮、提示、菜单项、分组标题 | **必须** | 键化并双语 |
| **产品名 / 品牌** | OpenWorker、Slack、GitHub、Claude、MCP 等 | 否（豁免词表） | `hygiene-allowlist.ts` |
| **内容槽（示例正文）** | 仿真的队友消息、示例频道帖（如 Slack 场景里的英文消息） | 否 | `CONTENT_SLOT_KEYS`（按键豁免） |
| **用户数据** | 用户改过的助手名、会话标题、频道名、人为撰写的正文 | 否（尊重原样） | 不译（内置助手名例外，见 §4） |
| **区域格式** | 日期/时间的呈现语言（月份、星期、AM/PM） | **跟随应用语言** | `intlLocale()`（见 §3） |
| **标识符/技术** | 类型名、类名、URL、路径占位、代码示例 | 否 | 形态豁免 |

---

## 2. 本轮核查结论总表

| # | 位置 | 现状 | 判定 | 状态 |
|---|---|---|---|---|
| 1 | 侧边栏分组标题「最近 / 已置顶 / 定时任务」等 | 已键化（`recent/pinned/scheduled`… zh 译文正确） | UI copy ✅ | 无残留 |
| 2 | 侧边栏**助手分组标题**：Coworker / Chat / Code（persona 加载前 SURFACES 兜底） | 硬编码英文 | **UI copy**（加载前闪现代理人类型名） | ✅ 本轮已键化（`personaName.*`） |
| 3 | 内置助手**显示名与简介**（persona.name / tagline / description，后端下发英文） | 目录（`personaNames.<id>`）已有译文，但部分渲染点未调用 helper → 中文界面出现英文名/英文简介 | **UI copy**（显示层本地化；**推翻**旧「维持英文」决策） | ✅ 本轮接线（详见第 15–16 行） |
| 4 | `SlackHowItWorks` 仿真队友英文消息 | 有意保留 | 内容槽 | 豁免（G3 CONTENT_SLOT_KEYS） |
| 5 | 4 处日期/时间格式化 | 默认走系统区域 → 英文系统显示 "Sep 9" | 区域格式（应跟 zh） | ✅ 本轮修复 `intlLocale()` |
| 6 | 输入占位示例（路径/URL 等） | 双语同值 | 形态豁免 | 豁免 |
| 7 | 品牌徽标 alt（Slack/Gmail…） | 英文 | 产品名 | 豁免 |
| 8 | CloudSignIn 兜底英文 | 已键化 | UI copy | ✅（上轮修复） |
| 9 | G2/G3/G4 代码静态引用 | 守卫测试覆盖 | — | 已自动化 |
| 10 | `humanize.ts`（工具调用/审批/提问的呈现句，约 40 条英文模板） | 整模块硬编码英文，在对话页直渲 | **UI copy** | ✅ 本轮键化（`humanize.*`，函数改为接收 `t`） |
| 11 | 对话回放通知（`itemsFromMessages.ts`：Interrupted / Model switched / Context compacted / Auto-approve paused / Error …） | 回放路径硬编码英文；实时路径优先用服务端英文 | **UI copy** | ✅ 本轮改为「服务端发结构化字段 + renderer 发键」 |
| 12 | 会话标题 `New session`（后端 `conversations.title_from` / `manager.py`） | 服务端下发英文文案 | 用户数据（标题）但初值为 UI copy | ✅ 本轮改为结构化初值 + 渲染期 `t()` |
| 13 | `App.tsx:893/933`、`TeamChatView:29`、`BoardPanel:513`、`RightRail:938` 裸 `toLocale*` | 跟随系统区域 | 区域格式 | ✅ 本轮修复 `intlLocale()` |
| 14 | G4 基线 `reviewed-hardcoded.json` 24 条 | **全为假阳性**（Tailwind 类串 / `as any` / import 行），棘轮上限被噪声占满 | 守卫误报 | ✅ 本轮收紧检测器，基线归零、上限=0 |
| 15 | 侧边栏「按同事筛选」下拉的同事名（[Sidebar.tsx](/Users/zhugeyue/Desktop/project/bigdate/github-source-code/openworker/surfaces/gui/src/components/Sidebar.tsx) 原样渲染 `p.name`） | 直出后端英文名：`OpenWorker` / `Cloud Posture Coworker` / `Security Coworker` … | **UI copy**（含品牌串泄漏：`cowork` 应显示助手族短名） | ✅ 本轮改走 `shortPersonaName` |
| 16 | 会话初始化同事菜单的简介（[SessionSetupRow.tsx](/Users/zhugeyue/Desktop/project/bigdate/github-source-code/openworker/surfaces/gui/src/components/SessionSetupRow.tsx) 原样渲染 `p.tagline`） | 名字已本地化、简介仍英文 → **同一行中英混杂** | **UI copy** | ✅ 本轮改走 `personaTagline` |
| 17 | 助手详情页 / 设置页助手标签 / 云端画廊（卡片、列表、详情、搜索）/ 授权确认卡的名称与简介 | 同上，直出英文；画廊搜索只匹配英文原文 | **UI copy** | ✅ 本轮改走 helper；画廊搜索同时匹配中英 |

---

## 3. 区域格式修复（本轮落地）

**问题**：`toLocaleString/toLocaleDateString/toLocaleTimeString` 不传 locale 时跟随**操作系统区域**。中文用户若系统为英文，界面里会混入英文月份/星期（如 2026/9/9 显示为 "Sep 9, 2026"）——属日期英文泄漏，且与 UI 语言无关。

**修复**：[i18n.ts](/Users/zhugeyue/Desktop/project/bigdate/github-source-code/openworker/surfaces/gui/src/i18n.ts) 新增

```ts
export function intlLocale(): string {
  return getCurrentLanguage() === "zh" ? "zh-CN" : "en";
}
```

### 3.1 本轮新增的五个站点（编号 2）

同属「区域格式跟随应用语言」，与首次四个站点同口径：

- [App.tsx](/Users/zhugeyue/Desktop/project/bigdate/github-source-code/openworker/surfaces/gui/src/App.tsx)（运行中提示时间、休眠到点时间）
- [TeamChatView.tsx](/Users/zhugeyue/Desktop/project/bigdate/github-source-code/openworker/surfaces/gui/src/components/TeamChatView.tsx)（团队频道消息时间）
- [BoardPanel.tsx](/Users/zhugeyue/Desktop/project/bigdate/github-source-code/openworker/surfaces/gui/src/components/BoardPanel.tsx)（看板事件时间）
- [RightRail.tsx](/Users/zhugeyue/Desktop/project/bigdate/github-source-code/openworker/surfaces/gui/src/components/RightRail.tsx)（侧栏活动时间）

同时新增守卫 **G5**：扫描全部源码，禁止缺省 locale 的 `.toLocaleString/.toLocaleDateString/.toLocaleTimeString`（必须显式传 `intlLocale()`）。至此该纪律不再依赖人工记忆。

四个调用点改为显式传参（应用语言，而非系统区域）：
- [ScheduledView.tsx](/Users/zhugeyue/Desktop/project/bigdate/github-source-code/openworker/surfaces/gui/src/components/ScheduledView.tsx)（日期时间）
- [ConnectorMessageCard.tsx](/Users/zhugeyue/Desktop/project/bigdate/github-source-code/openworker/surfaces/gui/src/components/ConnectorMessageCard.tsx)（日期 + 时间）
- [InboxConfigure.tsx](/Users/zhugeyue/Desktop/project/bigdate/github-source-code/openworker/surfaces/gui/src/components/InboxConfigure.tsx)（时间戳）
- [Transcript.tsx](/Users/zhugeyue/Desktop/project/bigdate/github-source-code/openworker/surfaces/gui/src/components/Transcript.tsx)（气泡时间戳 + title）

测试镜像同步（Transcript.test 期望值同口径）。日期→语言跟随已由守卫 **G5** 固化为机器强制（见上文），不再依赖人工记忆。

---

## 4. 内置助手命名策略（编号 3 已落地）

**判定要点：后端下发的助手 name / tagline / description 是「内容」，不是 UI copy，但在界面上必须按语言呈现。**因此归口到**显示层目录**，而不是在源处改文案（那些英文同时被 API 与测试使用）。

- 内置助手（17 条 manifest + `cowork` / `code` 等注册表内置）的名字与简介，一律经 [personaScope.ts](/Users/zhugeyue/Desktop/project/bigdate/github-source-code/openworker/surfaces/gui/src/personaScope.ts) 从 `personaNames.<id>` 目录取；组件**不得**直接渲染 persona 的 `name` / `tagline` / `description` 字段。
- 出口固定为 `shortPersonaName`（列表/顶栏短名）、`fullPersonaName`（详情页全名）、`personaDisplayName`（混合来源目录，不做 ` Coworker` 后缀变换）、`personaTagline`、`personaDescription`。
- **第三方 / 发布者自撰写的助手**（云端画廊）没有目录条目 → **原样透传**（app-store 惯例）。既不译名，也不做后缀改写，否则等于改写别人的产品名；画廊搜索同时匹配原文与本地化名，中英任一写法都能搜到。
- 侧边栏在 persona 数据到达前短暂显示的类型名仍走 `personaName.*` 静态键（zh：同事 / 对话 / 代码），与目录互不冲突。
- **已知边界**：「用户是否改过名」没有信号，目录按 id 命中会覆盖用户改名。补齐后端 `isDefaultName`（或等价物）前，**目录名优先**是明知取舍（宁可名字统一，也不让中文界面回落英文名）；详见 §5 与 ADR 0002 决定 17。

---

## 5. 已知边界与未来改进（P3，暂不阻塞）

| 项 | 说明 |
|---|---|
| `toLocale*` 无参调用防回归 | ✅ 已实现为守卫 G5（静态扫描，缺省 locale 即失败）；不需要单独的 lint 规则 |
| persona 默认名检测 | 目录本地化已落地（编号 3）；但「用户是否改过名」目前仍无标志，因此改名会被目录名覆盖。要做到「改了名就原样显示」，需先在 persona 数据中加 `isDefaultName` 或等价信号 |
| 富文本/用户文档正文 | 始终原文展示，不参与 UI 词表 |
| 插件 NLS 占位符 | 宿主加载语义见 ADR 0033（open-vetta 侧），renderer 无直接责任 |

---

## 6. 复现与验证

```bash
cd surfaces/gui
npx tsc --noEmit        # 0 错误
npx vitest run          # 28 文件 / 201 用例（含 G2/G3/G4/G5/G6/G7 + 检测器行为 + locales 键集一致性 + i18n 运行时冒烟）
```

验证「侧边栏最近」类词条：`zh.json` 中 `recent/pinned/scheduled/search/…` 译文正确；若担心回退，切换 zh↔en 走一遍 `i18n-runtime.test.ts` 的往返冒烟。

验证助手名/简介（编号 3）：`npx vitest run src/personaScope.test.ts` —— 守卫 **G7** 同时断言两件事：① 17 条内置助手在 en/zh 的名字、简介、长简介非空且 zh 不是英文拷贝；② 在 zh 下调用 helper 真的拿到含中文的目录值（而非回退英文）。另：英文输出与 manifest 原文逐条比对，17 条无一条改写。

后端通知文案（编号 2）：`.venv/bin/python -m pytest tests/test_server.py tests/test_project_bindings.py tests/test_engine.py tests/test_interactions.py tests/test_compaction_smoke.py tests/test_model_errors.py tests/test_engine_stop.py -q` —— 本机 92 passed。

> 注：本机 venv 未装可选依赖 `boto3/botocore`，`tests/test_bedrock_provider.py` 与 `tests/test_github_installs.py` 共 8 条用例因 `ModuleNotFoundError` 失败，与本轮改动无关（未触碰 bedrock / github 安装路径）。

G4 基线重刷（仅在修掉残留后、并有意识地确认债务规模时）：`REFRESH_I18N_SEED=1 npx vitest run src/locales/i18n-hygiene.test.ts`。当前基线为空，棘轮上限为 0。

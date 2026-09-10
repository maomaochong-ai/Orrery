# 0002 · 国际化零盲区守卫：zh 完整性、混杂防护与切换一致性

> 状态：Accepted（2026-09-09）
> 修订关系：**修订 0001** 决定 8 的"fallback 代价条款"与附录"守卫现状"——冲突处以本 ADR 为准。
> 触发：产品反馈「切换语言后仍有页面不显示合理语言、或中英混杂不统一」；要求对整个应用建立**无死角**的国际化保证。

## 结论（TL;DR）

- **提出产品不变量**：zh（主语言）界面下，任何**可达的 UI copy**（组件直写文案、title/aria/placeholder、托盘等原生文案）都不得以英文或原始 key 形态出现；en 为显式选择时同理。数据面（品牌、占位符、单位、通道示例/引擎输出）按既定边界显式分流，不属"混杂缺陷"，但**必须可登记、可审计**，禁止裸奔进本地化句子。
- **现状基线（2026-09-09 实测）**：键 parity 守卫已在 CI；zh 目录 1560 叶子 / en 1595 叶子（差 35 = `_one` 复数变体，合法）；zh 值与 en 完全相同者仅 20 个且全部可入豁免清单；启发式判定"读起来像英文句子"的 zh 值 **0 个**；本轮已完成 ~60 个组件直写英文清零。→ **值级现状干净，缺的是防回归机制与运行时一致性自检**。
- **新增三道 CI/测试守卫**（G2 引用完整性、G3 zh 值语言合规、G4 直写文案 diff 门禁），把 0001 附录的"人工核查"固化为自动门禁；运行时补 missing-key 告警、切换自检、`documentElement.lang` 同步、模块级 `getFixedT` 禁令。
- **不做**：不换框架、不拆资源文件、不把引擎/LLM/通道正文纳入翻译（边界沿用 0001），不用"跟随系统"态（0001 已拒）。

## 背景：问题根因分类与缺口核查

用户反馈的"切换后不显示合理语言 / 中英混杂"，可归为五类根因。逐一对照现状：

| # | 根因 | 机制 | 现状（2026-09-09） | 缺口 |
| --- | --- | --- | --- | --- |
| R1 | **直写字符串**绕过 i18n | 组件 JSX 硬编码英文 | 本轮已清零 ~60 个 tsx，但靠人工 grep，无自动门禁 | **G4** |
| R2 | **键缺失**（en/zh 都缺或引用拼错） | i18next 显示原始 key（如 `composer.usage_aria`）或落回 fallback | 无守卫校验"生产代码静态引用的键 ⊆ 两个目录"；0001 附录仅一次性人工盘点（24 处复数基名调用） | **G2** |
| R3 | **zh 值未译/混杂**（键在但值是英文、或整句英文嵌进中文句） | 键 parity 只保证"键存在"，不保证"zh 值译过"；拷贝漏译与 `en` 值雷同是典型形态 | 实测 0 个句子级混杂、20 个雷同值全部合法 → 现状干净，但**零防回归** | **G3** |
| R4 | **切换不同步/滞留旧语言** | ① 无切换后自检（`changeLanguage` 未断言生效）；② `document.documentElement.lang` 未随语言同步（现仅同步 data-theme/data-platform）；③ 8 处生产代码用模块/调用点 `getI18n().getFixedT(...)`——不订阅语言变化的渲染路径可能滞留旧语言（SlackHowItWorks.tsx:7 为模块级 `tr`） | 设置页 `setLanguage` 已双写（changeLanguage + shell IPC，0001 决定 5），无上述三点 | **运行时策略** |
| R5 | **数据面英文混入 UI 句** | provider registry 标签、连接器示例、通道模板等英文被插值拼进已翻译句子（此前修复实例：`在 the AWS Bedrock console 创建一个`） | 已修该实例；无统一豁免登记与"插值只传名词/数字"约定 | **内容分流 + allowlist** |

其余健全项（沿用不动）：G1 键 parity 与插值占位符对齐测试（locales.test.ts + i18n.test.ts，vitest/CI）；en 为键结构基准；语言 SoT = 外壳 `desktop.json.lang`；托盘键表 zh/en 对称 + desktop.json 合并写的 Rust 单测。

## 目标与不做什么

**目标**
1. 把"zh 界面零未译 UI copy"确立为产品不变量，以 CI 门禁 + 运行时自检共同保证，不依赖人工审计。
2. 切换语言的正确性可自动验证：渲染语言 == SoT 语言，`<html lang>` 同步，无滞留旧语言面。
3. 数据面/品牌/单位有单一豁免登记表，新文案接入时有明确归属路径（UI copy / 品牌 / 内容）。

**不做什么（边界，沿用 0001）**
- coworker 引擎内部文案、注释、日志、LLM 提示词、Slack/Teams/邮件等通道**正文模板**不抽译（另立 ADR 时按 0033 思路做按面 catalog）。**但**：这些英文内容若被渲染进 UI，必须落入"内容槽"并登记豁免（见决定 6），不得混入 UI copy 键或用整句英文插值进本地化句子。
- 不引入新 i18n 框架、不重构资源文件形态、不做按域拆文件。
- e2e / 测试内的断言文案不在 G2–G4 范围；约定 e2e 优先用语义 `data-testid` 或 i18n 键断言，避免与文案耦合（列入评审约定，不新造守卫）。

## 决定

### 1. 产品不变量（提级，修订 0001 决定 8 的代价条款）

- zh（或 en）界面下，**可达的 UI copy 不得显示为英文、原始 key、或与所选语言不符的其它语言**。
- `fallbackLng: "en"` 降级为"崩溃保险"：仅当某键在 zh 中**确实不存在**（按 G2 应不可达）时才可能触发；它不是"新键等补译期间的常态显示路径"。补译滞后不再被接受为代价——新键必须在**同一提交**内同时落 en 与 zh（G1 强制），引用它的代码必须与键同批合入（G2 强制）。
- zh 值**禁止**与 en 值雷同（G3 强制），除非命中豁免清单（语言自名、品牌、单位、占位符、纯插值格式）。

### 2. G1 保留：键 parity 与插值对齐（不改）

`locales.test.ts`（base-key 一致）、`i18n.test.ts`（占位符对齐、重要键渲染无残留 `{{}}`）继续作为第一道门禁。

### 3. G2 新增：静态引用完整性（消灭"原始 key / 落回 en"）

- 规则：扫描生产代码 `surfaces/gui/src/**/*.{ts,tsx}`（排除 `locales/**`、`*.test.*`、`*.spec.*`）中的 `t("字面量键")`、`<Trans i18nKey="…">`、`getFixedT(…)(…"字面量键")` 引用，抽取键集合；剥离复数后缀后，每个键必须同时存在于 en 与 zh 目录（与 G1 同口径）。
- 命中（引用不存在的键）→ 测试失败并列出键与引用位置。这同时覆盖"拼写错误"与"en/zh 同步删除"。
- 实现建议：vitest 内用 glob + 正则（复用 0001 附录方法），或用轻量 TS AST；能并入 `npm test` 即自动进 CI 门禁。

### 4. G3 新增：zh 值语言合规（防拷贝漏译与混杂）

- 规则 A（雷同检测）：zh 叶子值 === 对应 en 值 且 en 值含 ≥3 个拉丁词 → 命中，除非在豁免清单。
- 规则 B（句子检测）：zh 叶子值经"品牌/单位/占位符剥离"后仍含 ≥4 个连续拉丁词 → 命中。
- 豁免清单（初始版来自 2026-09-09 实测的 20 个合法雷同值，分类收录）：
  - 语言自名：`中文` / `English`；
  - 品牌与产品名：OpenWorker、coworker、MCP、Slack、GitHub…；
  - 平台/格式名：macOS、Windows、JSON、oauth、mcp、v{{version}}；
  - 占位符与路径/URL 形态：`~/OpenWorker`、`owner/repo`、`https://github.com/…`、`/path/to/…`、`{{first}} +{{more}}` 等；
  - 纯单位/插值模板：`{{value}} tokens`、`v{{version}} · {{publisher}}`（无实义英文词）。
- 清单落点：`src/locales/hygiene-allowlist.ts`（导出分类数组/正则），G3 测试引用；新增豁免须人工确认该值确属品牌/格式/内容而非漏译。

### 5. G4 新增：直写文案 diff 门禁（防 R1 回归）

- 机制：静态扫描（vitest 或独立 node 脚本，进 `npm test`）产出"疑似直写英文 UI copy"候选（JSX 文本节点、可见属性 title/aria-label/placeholder/alt、模板字符串中的英文句），与 **`src/locales/reviewed-hardcoded.json`**（已人工复核并接受的候选快照，含 file:line 与原因分类）比对。
- **新候选且不在快照 → 测试失败**，提示"评审：键化，或确属品牌/数据/豁免后加入快照"。旧候选不阻塞（快照内可含历史豁免项）。
- 豁免口径与既有审计一致：注释、className/data-*、代码标识符、纯品牌词、内容槽文件（见决定 6）不产生候选；扫描启发式尽量保守（宁漏勿误报，漏报靠人工抽查兜底），首版快照由本轮回溯审计结果一次性灌入。
- 效果：任何新增直写英文都必须经过"键化 or 显式登记"的人工裁决，杜绝静默回归。

### 6. 内容/数据面分流（防 R5）

- UI 句子中**只允许把名词/数字/时间/品牌作为插值变量**传入；禁止把整句英文模板或长英文短语拼进 `t()` 句子（`在 {{label}} 创建一个` 中的 label 只能是品牌名或主机名等 allowlist 项，不得是英文短语）。
- 需要整段展示英文内容（通道示例消息、registry 数据、引擎输出）的面 = **内容槽**：在 G4 快照或 allowlist 中登记为内容，UI 上如无本地化版本则保持原样，**不作为 i18n 缺陷**；但内容槽组件不得把它误当 UI copy 键化，反之亦然。

### 7. 运行时策略（防 R4）

- `initI18n`：`supportedLngs: ["en","zh"]`、`nonExplicitSupportedLngs: false`；dev/build 注入 `missingKeyHandler`（console.warn + 计数），生产不静默吞 key。
- `setLanguage(lang)`：`changeLanguage` resolve 后自检 `i18n.language` 以 `lang` 开头，不符则 dev 告警（防"切换没生效"被吞）；同时写 `document.documentElement.lang = lang`（补无障碍与文档级语言信号）。
- **禁止模块级/长生命周期的 `getFixedT`**：文案函数必须取自渲染期 `useTranslation()`；现有 8 处 `getI18n().getFixedT` 调用点需逐个核对（组件体内每次渲染调用、且该组件订阅语言变化者可保留，如 SlackHowItWorks.tsx:7 模块级 `tr` 则必须改为组件内 hook）。G4 扫描同时覆盖模块级 `getFixedT` 形态。

### 8. 切换一致性验收（把手动项固化为可复跑）

- vitest smoke（jsdom，真实双 catalog）：zh→en→zh 往返后，抽样键返回对应语言值、`getCurrentLanguage()` 与请求一致、`documentElement.lang` 同步。
- Rust 单测保留（托盘键表 zh/en 对称、desktop.json 合并写、keep_awake 共存）。
- 手动验收清单（0001 P2）保留：托盘与窗口同语言、切换后托盘即时重建、首帧语言正确、重启保持、旧 localStorage 一次性迁移。每轮发布前过一遍。

## 拒绝

- **接受"新键等补译期间 zh 回退英文"为常态**（0001 决定 8 曾以此换取上游零摩擦同步）——被本 ADR 修订：补译滞后改为 CI 红（G1/G2 同批强制），不再以用户可见英文为代价。
- **为通过 G3 而把 en 值复制进 zh**（"假译"）——雷同即命中，除非真属豁免类。
- **用"跟随系统 / OS 语言"缓解混杂观感**——0001 已拒，产品语言不随系统漂移。
- **本轮把引擎/通道正文强译**——边界沿用 0001；误入 UI 的内容槽必须显式登记，而非悄悄豁免。
- **换框架 / 拆文件 / 每组件自造条件渲染**——不解决任何根因，徒增成本。

## 若改变主意（何时应回头）

- 产品转 en 为主（回馈上游）：撤销不变量中的 zh 侧重，G3 降为"警告/人工"级别，G2/G4 不变；0001"若改变主意"第 1 条适用。
- 上游同步节奏极快、zh 补译跟不上：可为 G2/G3 设**带上限的 pending 白名单**（如 ≤10 键、每条挂 issue、限期清理），而非整体放开 fallback。
- G4 快照膨胀（历史豁免堆积）：定期重审快照；本 ADR 修订 A 已把上限钉为 0，并把「快照膨胀」改为「快照必须为空」的硬约束。

## 落地清单（执行顺序）

- **P0 文档与本轮残余**：本 ADR + 0001 修订指针；确认本轮 5 组件修复与 2 处兜底修复均已合入（Composer/SettingsView/Markdown/ModelChecklist/SlackHowItWorks + ProviderSetup/CustomMcp）。
- **P1 守卫实现**：`hygiene-allowlist.ts`（按分类收录 20 个合法雷同值 + 品牌/单位/格式词表）→ G2 引用完整性测试 → G3 值合规测试 → G4 diff 门禁（`reviewed-hardcoded.json` 以回溯审计结果灌入首版）→ vitest run 全绿。
- **P2 运行时**：i18n.ts 增 supportedLngs/missingKeyHandler(dev)/setLanguage 自检与 `documentElement.lang` 同步；SlackHowItWorks 模块级 `tr` 改 hook；其余 7 处 getFixedT 调用点核对；i18n.test.ts 增切换往返 smoke。
- **P3 验收**：`cargo test`（Rust 键表/合并写单测）全绿；手动清单（托盘同语言、重启保持、迁移）过一遍；更新 0001 附录与本文档状态为已执行。

## 附录：基线复跑口径（2026-09-09）

- 叶子键：递归展平 en/zh JSON；en 1595 / zh 1560，差 35 全部为 `_one` 复数变体（zh 合法省略）。
- 雷同值：基键口径下 en==zh 值 20 个；逐条核验全部为品牌/占位符/单位/纯插值格式/语言自名 → 构成豁免清单初始版。
- 句子级混杂：启发式（≥5 个拉丁词、剥离品牌/停用词/全大写缩写后 ≥4 词）命中 0。
- 直写残留：本轮修复后 5 个目标组件重扫清零；全仓 ~60 tsx 审计无真实残留（命中均为注释/Tailwind/键调用/代码标识符）。
  - **⚠️ 此条已被修订 A 推翻**：当时扫描范围漏了纯逻辑 `.ts` 模块（`humanize.ts`），且 G4 基线被假阳性占满而自证「通过」。修订后扫描覆盖 `.ts`，基线归零，并由 G6 钉住范围。
- `getFixedT` 生产调用点 8 处：Sidebar.tsx:160、ManageTabs.tsx:29、SettingsView.tsx:168、ApprovalCard.tsx:40/120/226、Transcript.tsx:163/230、connectors/SlackHowItWorks.tsx:7（模块级，重点整改）。

---

## 修订 A（2026-09-10）：服务端不下发文案；G4 检测器收紧；新增 G5/G6

**触发的事故**：上一轮审计结论为「renderer 静态残留已无必修项」。但用户随后再次反馈侧边栏与对话页中英混杂 —— 审计漏了三个真实来源，说明原来把「扫描未命中」当成了「无残留」。

### 决定 9（新增不变量）：服务端不下发用户可见文案

服务端（`coworker/**`）**只下发结构化字段**，不得下发让用户直接读的英文句子。具体：

- 通知事件改发枚举与数据：`model_switch` 带 `model`/`vision_warning`；`compacted` 带 `reason`（`summarize`/`trim`）；`mode_notice`/`mode_switch` 带 `kind`/`mode`；`project_presence` 带 `label`/`memories`/`board`；`reviewer_paused` 带 `count`；`error` 带 `error_kind`/`model`。
- renderer 统一用 `textKey`/`titleKey` + `textParams` 在**渲染期** `t()` 解析。
- **不把语言快照存进 state**：通知条目只存键与参数，否则切语言后旧条目仍是旧语言。
- 例外：会话标题、频道名等**用户数据**当然存原文；但它们由 UI 生成的**初值**仍走键。
- 误报口径：英文句子仍可作为 dev 可读的 fallback 字段保留，但渲染**不得优先取它**。

### 决定 10（修订决定 5）：G4 基线不是「已清零」证明

- **教训**：事后重刷基线会把当前未修的直写文案冻结为「已评审」；本次首版基线 24 条经逐条回溯**全为假阳性**（Tailwind 类串、`as any`、import 行），棘轮上限被噪声吃满，真正的 `humanize.ts` 残留反而被它掩盖。
- **修正一（检测器）**：扫描前先标记「非文案区间」（样式字面量——用工具类词表判定；类型断言——`as any/const/…`、`as X` 仅当后紧跟代码标点时才算），并对词中命中做起点校验（避免 `(globalThis as any)` 被切成 `This as any`）；`import` 行整行置空。
- **修正二（棘轮）**：`MAX_REVIEWED_HARDCODED` 为豁免数硬上限，**当前为 0**（基线归零）。只允许减小；调大必须回到本 ADR 说明理由。
- **修正三（漂移）**：新增断言：基线里不得存在「已不存在」的旧条目；并要求重刷后同步下调上限。
- 基线不能证明网还在，因此新增**检测器行为测试**：用合成源码分别验证「英文散文被报」与「类名/断言/导入行不被报」两侧。

### 决定 11（新增 G5）：日期/数字必须跟随应用语言

- 源码中禁止缺省 locale 的 `.toLocaleString/.toLocaleDateString/.toLocaleTimeString`；必须显式传 `intlLocale()`（决定 7 落地为可执行守卫，不再依赖人工记忆）。
- 理由：中文界面 + 英文系统的组合下，缺省 locale 会渲染出英文月份/AM-PM，属高频混杂观感来源。

### 决定 12（新增 G6）：纯逻辑 `.ts` 模块同等扫描

- G4 的扫描范围显式覆盖 `.ts`，不只是 `.tsx`；并断言 `humanize.ts` 在列（`humanize.ts` 曾是整模块硬编码英文的盲区，因键面在 `.ts` 而不在组件里）。
- 同时断言排除项不被误纳入：`.d.ts` 声明文件与 `*.test.tsx?`。

### 决定 13：呈现函数接收 `t`，不在函数内取语言

- 纯函数（`humanizeTool(t, …)` / `humanizeApprovalTitle(t, …)` / `humanizeAsk(t, …)`）由调用方传入渲染期的 `t`，避免模块级固定语言。
- 本次实际修复的三个盲区：`humanize.ts`（约 40 条模板）、`itemsFromMessages.ts` 回放通知、后端 `New session` 类初值。

### 修订后的验证口径（本日实际跑过）

```bash
cd surfaces/gui && npx tsc --noEmit    # 0 错误
cd surfaces/gui && npx vitest run      # 27 文件 / 196 用例全绿（含新增 G5/G6 与检测器用例）
.venv/bin/python -m pytest tests/test_server.py tests/test_project_bindings.py tests/test_engine.py \
  tests/test_interactions.py tests/test_compaction_smoke.py tests/test_model_errors.py tests/test_engine_stop.py -q
  # 92 passed（boto3 类 8 条为环境缺依赖，与本修订无关）
cd surfaces/gui/src-tauri && cargo test # Rust 侧键表/合并写
```

重刷基线（仅在修掉残留后）：`REFRESH_I18N_SEED=1 npx vitest run src/locales/i18n-hygiene.test.ts`。

---

## 修订 B（2026-09-11，编号 3）

触发：中文界面里，**内置助手的名字与简介仍是英文**。侧边栏「按同事筛选」下拉列出 `OpenWorker` / `Cloud Posture Coworker` / `Security Coworker`…；会话初始化菜单里名字已是中文（同事 / 代码同事 / 云配置巡检同事），紧邻的简介却还是 `Produce a deliverable — research, analysis, scripts`。即**同一行里中文名 + 英文简介**。

与修订 A 的差异值得记下：这次不是「没有译文」，也不是「服务端下发文案」。`personaNames.<id>` 目录里译文早就齐了，`personaScope.ts` 也早就提供了 `localizedPersona` / `shortPersonaName` / `fullPersonaName` / `personaTagline`；**只是若干渲染点没调用它们**，其中 `personaTagline` 甚至一次都没被调用过。

### 决定 14（新增 G7）：助手名/简介按目录本地化，且「有译文」与「已接线」分别断言

- 内置助手的 `name` / `tagline` / `description` 来自后端 `manifest.md` 的英文 front-matter（或 registry builder 内置定义），**那是内容（content），不是 UI copy**——在原处翻不了，也不该翻（它们同时被 API 与测试使用，见 personaScope 顶部注释）。
- 因此定归口：**显示层**经 `personaNames.<id>` 目录解析；新增守卫 **G7**（[personaScope.test.ts](/Users/zhugeyue/Desktop/project/bigdate/github-source-code/openworker/surfaces/gui/src/personaScope.test.ts)），对两个方向分别断言：
  1. **目录覆盖**：每个内置助手的 `short/full/tagline/description` 在 en + zh 均非空、且 zh 与 en 不同值（防止「有条目但还是英文」静默通过）；
  2. **渲染接线**：在 zh 下调用 helper 必须取到目录值（而非回退英文），且值里确实含中日韩字符。
- 教训（新增不变量）：**目录有译文 ≠ 渲染已接线**。只断言目录一致性（G2/G3）无法发现「helper 没被调用」；必须有一条测试把「渲染结果」当作断言对象。

### 决定 15：展示 helper 家族是唯一出口

- 出口固定为 [personaScope.ts](/Users/zhugeyue/Desktop/project/bigdate/github-source-code/openworker/surfaces/gui/src/personaScope.ts) 的 `shortPersonaName`（列表/顶栏短名）/ `fullPersonaName`（详情页全名）/ `personaDisplayName`（混合来源目录，无 ` Coworker` 后缀变换）/ `personaTagline`（一行简介）/ `personaDescription`（详情页长简介）。
- **禁止**在组件里直接渲染 persona 的 `name` / `tagline` / `description` 字段。本次接线点：侧边栏筛选下拉、会话初始化行、助手详情页、设置页助手标签、云端画廊（卡片/列表/详情/搜索）、授权确认卡。

### 决定 16：混合来源目录（第三方/发布者内容）原样透传

- 云端画廊同时展示内置助手与**发布者自撰写**的助手。后者的名字与简介是内容作者的产出，按 app-store 惯例**不译**，也**不做** ` Coworker` 之类的后缀改写——否则等于改写别人的产品名。
- 判定依据是「有没有目录条目」：无条目的 id 一律原样渲染；搜索同时匹配原文与本地化名，保证中英任一写法都能搜到。

### 决定 17（已知边界，非本轮修复）：改名后的内置助手

- 目录按 `id` 命中，因此**用户给内置助手改的名字会被目录名覆盖**。这与「用户数据原样展示」的既定边界存在冲突。
- 未在本轮解决：后端 persona 数据里没有「这个名字是默认值还是用户改过的」这一信号。补齐该信号（`isDefaultName` 或等价物）之前，改名尊重无法安全实现；在此之前，目录名优先是**有意识的取舍**（宁可名字统一，也不让中文界面回落到英文名）。

### 修订 B 的验证口径（本日实际跑过）

```bash
cd surfaces/gui && npx tsc --noEmit   # 0 错误
cd surfaces/gui && npx vitest run     # 28 文件 / 201 用例全绿（含新增 G7）
```

- 目录覆盖：内置助手清单 17 条（`coworker/personas/builtin/`，16 个目录 + `ops.md`）**全部**在 en/zh 具备名字、简介、长简介。
- **英文输出零变化**：17 条 manifest 助手的 en 目录值逐条与 manifest 英文比对，short / tagline / description **全部一致**（无一条改写）。
- **唯一有意的英文变化**：`cowork`（即默认「同事」）在**侧边栏筛选下拉**里的短名从后端品牌串 `OpenWorker` 改为助手族短名 `Coworker`——顶栏与会话副标题早就在用同一 helper 输出 `Coworker`，此前只有这个下拉在漏网显示品牌串。改后英文界面自身也一致了（中文界面则为「同事」）。
- 补充 `ops` 的中英长简介：此前目录里缺 `description`，详情页只能回落到英文散文；现在中英都走目录（en 值与 manifest 原文一致，英文无变化）。

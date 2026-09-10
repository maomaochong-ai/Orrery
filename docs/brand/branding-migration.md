# 品牌化记录：OpenWorker → Orrery / 仪象台

> 执行日期：2026-09-11
> 依据：[docs/adr/0003](../adr/0003-brand-orrery-naming-and-brand-architecture.md)（品牌与命名）、
> [docs/adr/0004](../adr/0004-enterprise-bi-agent-scope-and-deliverables.md)（范围与边界）
> 范围决定：**只品牌化「对外的品牌面」**，引擎内部标识一律不动。

## 一句话结论

产品对外的名字已从 `OpenWorker` 改为 **Orrery（中文：仪象台）**：GUI 界面文案、托盘、窗口标题、
应用名、安装包与更新产物名、README 均已切换。引擎内部的 Python 包名、环境变量、HTTP 头、
状态目录**保持原名**，这是有意决定，不是遗漏。

> **范围补注（同日二次复查 → 本轮已修复）**：上面这句原写作「界面文案…均已切换」，范围过宽。
> 复查发现**服务端（`coworker/`）自己渲染、在用户浏览器里打开的页面**，以及 **macOS 权限提示文案**
> 仍是旧字标 —— 合计 **24 处 / 7 个文件**（见 R10、R11）。按第 1b 节判据「这块像素代表谁」，
> 它们由我们的程序渲染、代表我们的产品，属「对外的品牌面」，**不适用「引擎内部标识不动」的豁免理由**：
> 改显示文案不破坏任何已部署实例、已保存设置与已授权凭据。事实对象
> （`OpenWorker Cloud`、Slack 机器人 `@OpenWorker`、`OpenWorker GitHub App`、`~/OpenWorker` 路径）一律保留。

## 为什么引擎内部不改名

0003 决定 3 写明「品牌语汇不回灌引擎模块名」。改名的收益是表面统一，代价是实打实的：

- 破坏已部署实例、已保存设置、Slack 集成与已授权的连接器凭据；
- 需要写数据迁移（把旧状态目录搬到新目录），且迁移失败会丢用户数据；
- 改动面覆盖几乎每个文件，品牌再调整时无法低成本回退。

因此引擎内部标识保留原名，并在 README 里明确写出这一点，避免后来者误以为是漏改。

## 改动清单（已执行）

### 1. 界面文案与品牌字标（`surfaces/gui/`）

- `zh.json`：产品名 → **仪象台**（并做了中文排版紧凑化：品牌名与前后中文之间不留拉丁间距）
- `en.json`：产品名 → **Orrery**

另外，品牌名在界面里还有三处**硬编码**位置，一并改为从文案目录读取（新增 `app.product_name` 键）：

- `src/components/Sidebar.tsx`：侧边栏字标
- `src/App.tsx`：左上角字标
- `index.html`：浏览器标签页标题

这样中英切换时品牌名会跟着切为「仪象台」/「Orrery」，且不再有硬编码文案（G4 守卫不会放过）。

### 1b. Slack 引导插图：分清「谁家的界面」（`SlackHowItWorks.tsx`）

这张图左右两半画的是两个不同的界面，因此同一串品牌名的处置完全相反：

| 图中区域 | 命名主体 | 处置 |
| --- | --- | --- |
| 左侧 `hiw-sl*`（Slack 界面）、“Agents & apps” 里登记的应用名、来源 `OpenWorker` 的消息 | **Slack 里看到的真实身份** | **保留**（真实机器人就叫 `@OpenWorker`） |
| 右侧 `hiw-ow*`（**我们自己**的应用窗口）：标题栏、侧边栏字标 | **我们的产品** | **改为 `Orrery`** |

> 这是整个品牌化里最容易错的一处：同一张图里的两半，一半是别家的界面、一半是自己的界面。
> 判据是**这块像素代表谁**：代表 Slack → 保留真实性；代表我们 → 必须改成 Orrery。
> 同理，注释里描述产品名的地方也一并对齐事实（`personaScope.ts`、`App.tsx`、`SlackHowItWorks.tsx`）。

### 2. 品牌豁免名单（`surfaces/gui/src/locales/hygiene-allowlist.ts`）

- 新增 `"Orrery"` 条目并注明保留原因；
- 保留 `"OpenWorker"` 并注明：产品品牌已改，但该串仍是**事实对象**，不可替换。
- 修正：`slack.hiw_cap_mention` 的中文值曾被中文化时写成「提及 @仪象台」—— 已改回真实句柄 `@OpenWorker`（见风险 R7）。

### 3. 桌面外壳（`surfaces/gui/src-tauri/`）

- `shell_i18n.rs`：新增 `CopyKey::ProductName`，中英各一个官方名（仪象台 / Orrery）；
  托盘「打开…」文案随之更新；新增品牌断言测试（`brand_has_one_official_name_per_language`）
- `lib.rs`：窗口标题改由外壳本地化目录供给（**此前窗口标题硬编码 `OpenWorker`，
  在中文界面下是一个漏网的未译文案**，顺手修正）；运行时切换语言会同步更新窗口标题；
  托盘 tooltip 同步；`mod shell_i18n` 的声明
- `tauri.conf.json`：`productName` → `Orrery`，`bundle.publisher` → `Orrery`
- `Info.plist`：5 条 macOS usage string（麦克风 / 桌面 / 文稿 / 下载 / 照片）由 `OpenWorker` 改为 `Orrery`；
  这些串会原样出现在系统授权弹窗里（见风险 R11）

> 注：`identifier`（`com.openworker.desktop`）**未改**，见下方风险 R2。

### 3b. 后端渲染的客户可见面（`coworker/`）

> 这一节是二次复查补上的。原先的清单只覆盖 `surfaces/gui/`（前端）与 `src-tauri/`（外壳），
> 而 `coworker/` 自己也会渲染页面、发送提示 —— 这些界面不在任何一条“目录 / 技术栈”线上，因此被漏掉（见 R10）。

- `server/app.py`：浏览器回调页的页标题、页内字标、页脚与 8 条提示语 → `Orrery`（11 处）；
  **同页内的 `OpenWorker Cloud` 作为上游服务名保留**
- `providers/codex_auth.py`：Codex 登录页标题与 3 条提示语 → `Orrery`（4 处）
- `mcp/oauth.py`：`CLIENT_NAME = "Orrery"`（会显示在**第三方 OAuth 授权同意页**）
- `permissions.py`：应用内可见的拒绝提示 → `Orrery`
- 两处灰区：`reviewer.py` 系统提示词的自称、`personas/registry.py` 的 `cowork` 人格英文标题（→ `Coworker`，与界面文案目录一致）
- `tests/test_cloud_server.py`：页脚断言同步更新

> 与外壳同理：**事实对象一律保留** —— `OpenWorker Cloud`、Slack 机器人 `@OpenWorker`、
> `OpenWorker GitHub App` 都是外部主体的真实名字，改了就是制造错误信息（第 1b 节判据）。

### 4. 打包与发布（`packaging/`、`.github/workflows/release.yml`）

- `build_dmg.sh`：`APP="Orrery"`（.app 产物名随之变化）
- `make_update_manifest.py`：`ARTIFACTS` 三个产物名 → `Orrery-*`
- `release.yml`：DMG / MSI / NSIS / macOS updater 产物的稳定名 → `Orrery-*`；发布说明前缀

> 这三处**必须同时改**：`productName` 决定 Tauri 产出的 `Orrery.app.tar.gz`，而打包脚本与
> 发布流程按稳定名重命名并据此生成更新清单。只改一处会让自动更新静默失效。
>
> 另注：`release.yml` 只有在**你新建仓库并建 tag** 后才会触发，因此此处改名只影响将来的发布，
> 不会回溯改变任何历史产物。

### 5. 文档

- `README.md`：整体重写为 Orrery 定位，并补上**上游归属声明**（derivative work disclosure）
- `SECURITY.md`：品牌名与安全联系邮箱（邮箱留了待替换标记）
- `docs/brand/github-repo-metadata.md`：仓库描述、Topics、README 首段文案

### 6. 明确**未改**的清单（有意保留）

| 类别 | 例子 | 原因 |
| --- | --- | --- |
| Python 包与命令 | `coworker/`、`openworker-server` | 破坏已部署实例与集成 |
| 环境变量 | `OPENWORKER_UNSHIPPED` 等 | 同上 |
| HTTP 头 | `X-OpenWorker-Token` | 客户端/服务端契约 |
| 状态目录 | `~/OpenWorker/*` | 改则丢用户数据 |
| 上游服务与第三方 | `OpenWorker Cloud`、Slack 机器人 `@OpenWorker`、`download.openworker.com` | **事实对象**，改了就是写错 |
| 数据字段值比较 | `publisher === "OpenWorker"`（`components/GalleryModal.tsx`） | 与**云端画廊数据集**的字段值比较，不是展示文案；改了会把策展人格误判为第三方 |
| Tauri 安装标识 | `com.openworker.desktop` | 见风险 R2 |
| 上游链接与归属 | `github.com/andrewyng/openworker`、aisuite | MIT 许可要求保留归属 |
| 引擎内部旧名 | `MyHelper`（persona 事件字段等）、`OCW_*` 前缀 | 内部标识，非产品品牌 |
| localStorage 键 | `openwork-theme`（主题偏好）。**注意：`surfaces/gui/index.html` 与 `surfaces/gui/src/theme.ts` 两处同值**，只改一处会在首帧/后续之间劈叉 | 改了会静默丢失用户主题设置 |
| localStorage 键（升级路径） | `openworker.lang` | 非 Tauri 路径的一次性语言升级读取（`i18n.ts`）；**同时是 e2e 唯一的语言锚点**（`e2e/fixtures.ts`）。改名会让 73 个文件 / 222 条用例在中文界面下断言英文文案，失败在定位器而非在行为（见风险 R8） |
| WebSocket 子协议 | `openworker`（服务端 `coworker/server/app.py` / 客户端 `surfaces/gui/src/api.ts`） | **鉴权握手契约**：有 token 时靠子协议携带，改名即断连（`tests/test_server.py` 有断言） |
| 自定义 DOM 事件 | `openwork:theme-pref`（`theme.ts`） | 主题跨组件同步事件，改名则设置面板不再跟随外部变化 |
| 客户端命名空间前缀 | `coworker:*` —— **3 个 localStorage 键**（`last-session-by-agent:v1` / `rail-hidden:v1` / `nav-collapsed:v1`，`App.tsx`）+ **9 个 DOM 事件名**（`cloud-changed` / `memory-changed` / `personas-changed` / `automations-changed` / `inbox-unlock` / `roots-changed` / `voice-input-changed` / `open-settings` / `open-onboarding`）；以及**小写 `ocw.` 系**（`ocw.flag.personas` 功能开关、`ocw.slack.howitworks.collapsed`、测试用 `ocw-e2e-rail-default`） | 派生自**引擎包命名空间 `coworker/`**（本表第 1 行，有意保留），不是品牌面。改存储键会**静默丢失用户界面状态**（上次会话、右栏折叠、导航折叠），且 `rail-hidden:v1` 还被 `e2e/fixtures.ts` 与 `rail-default.spec.ts` 引用，改名会连带弄红测试；事件名是渲染进程内的生产者/消费者契约。注：小写 `ocw.` 与全大写 `OCW_*` 是**两种不同写法**，勿当同一族一并改 |
| Slack 实景插图（**左侧 Slack 一半**） | 模拟 Slack 界面里的应用名 `OpenWorker`、头像 `OW`、来源消息 | 它画的是** Slack 里看到的东西**；真实机器人仍叫 `@OpenWorker`，改插图就会骗用户。注意右侧属于我们自己的应用窗口，那半边已改（见第 1b 节） |
| 第三方 App 句柄 | `ocw-agent[bot]`（GitHub） | 外部主体，非我们可命名 |

### 残留命中的分类（穷尽清单，2026-09-11）

> 全仓残余已逐个归类。结论：**除「事实对象」与「内部标识」，再无客户可见的旧品牌串。**
> 下次再核直接看本表，不必按目录重扫 —— 前两次漏项正是因为“按目录推进”。

| 类别 | 内容 | 为何保留 / 已改 |
|---|---|---|
| 构建产物名（中间物） | `openworker-server`（PyInstaller spec、Windows 打包脚本） | 真正随包分发的可执行文件在 `tauri.conf.json` 里叫 `binaries/sidecar` —— **用户看不到这个名字**，它只是中间文件名 |
| 控制台脚本名 | `openworker` / `openworker-server` / `openworker-connectors`（`pyproject.toml`） | 开发者在终端敲的命令名，同包名，引擎内部标识 |
| 对抗样本语料 | `scripts/build_layered_corpora.py` 的注入载荷引用 `'OpenWorker\config.toml'` | **必须保留**：它模拟攻击者改我们的**真实状态目录**，路径须与真实目录一致，这条测试才有意义 |
| 公开首页与归属 | `README.md` 的 fork 归属、`openworker-server` 脚本名、`X-OpenWorker-Token` | 事实对象 + 内部标识（同上表） |
| 语音引擎 crate 与 CLI 帮助 | `stt/Cargo.toml` 的 `description`、`stt/src/lib.rs` 注释、`teams/cli.py` 的模块 docstring 与 `--help` 描述（命令名 `ocw` 保留） | **本轮已改**为 `Orrery`：这些是**散文描述我们自己的产品**且用户在界面上看得到，改它零风险，不属「内部标识」豁免 |
| **「像品牌但其实不是」** | `Coworker` / `Ops Coworker`（**有空格**） | **不是残留，是当前在用的岗位人格名**（ADR 0003 决定 14）：规范为 `<岗位> Coworker`，通用人格即 `Coworker` / 中文「同事」。分布在 `personas/builtin/*.md`、`locales/{en,zh}.json`、`personaScope.ts` 及 e2e / 单测断言（十余处）。**警告：勿因“看起来像品牌”而盲改** —— 会同时打断人格定义、文案目录与十余条断言。（连写 `OpsCoworker` 才是零命中） |
| 文档（ADR / 实施计划 / 公开文档） | `adr/0001` 正文与沿用条目引旧品牌名、`adr/0002` 豁免清单里的 `OpenWorker`、`implementation-plans/*` 的托盘文案与标题 | ADR 是**决策实录**：正文按当时事实保留，只在条目处加**修订注**（本轮已给 0001 加 0003 修订注 + 行内标注）；实施计划是**在用的规格**，已按新品牌更正（`Open OpenWorker` → `Open Orrery`，标题改名）。注：0002 豁免清单里的 `OpenWorker` **应保留** —— 它仍是事实对象（上游/云服务名） |

## 风险登记

| 编号 | 风险 | 现状 | 处理 |
| --- | --- | --- | --- |
| **R1** | **自动更新会指向上游。** `tauri.conf.json` 的 `plugins.updater.endpoints` 仍指向上游发布通道 | **未处理（等决策）** | 二选一：① 改为你自己仓库的 Releases 并用你自己的密钥重新签名；② 清空 endpoints、暂时关闭自动更新。在你决定前，已安装的应用可能会把**上游版本**当作更新装进来，覆盖你的品牌 |
| **R2** | **安装标识未改，导致「同机新旧版本」共存问题。** `identifier` 仍是 `com.openworker.desktop` | 有意保留 | 收益：已装用户升级可继承数据目录与 macOS 权限授权。若要与上游彻底分开，需改 identifier，代价是旧数据不被继承（需写迁移）、macOS 权限重新弹窗 |
| **R3** | **上游商标与品牌名的使用边界。** 仓库名、README 归属声明、引擎内部 `OpenWorker` 串仍会出现在代码与运行产物中 | 有意保留 | 归属声明是 MIT 要求（must retain the copyright notice）。但**对外营销材料**不应出现 `OpenWorker` 作为你的产品名，只应作为「基于…构建」的技术说明 |
| **R4** | **英文名可能需替换。** `Orrery` 在海外已有一个同名的数学集合演示软件 | 待清查 | P0 品牌清查（商标第 9 / 42 类 + 域名 + 包名）通过前，不应大规模投产。若冲突，按 0003「若改变主意」换 `SkyPacer` / `Starwatch`，只需替换品牌名，架构不变 |
| **R5** | **中文界面遗留未译文案。** 本次发现并修掉两处：窗口标题硬编码、侧边栏品牌字标硬编码 | **已修复** | 两处均改为从文案目录读取（新增 `app.product_name` 键），不再硬编码。其余若有残留，由 G4 守卫在后续出现时捕获 |
| **R6** | **技能库的「来源」标签存在轻微误归因。** `filter_brand` 文案为「From Orrery」/「来自仪象台」，但库内各条目的 `publisher` 数据仍是上游（`OpenWorker`） | 有意保留，待重做内容 | 现状下这批人格确实由上游编写。产品自己的 BI 人格上架时需要一并把 publisher 数据与图标映射改掉；在那之前该标签只是产品自己的书架上架标签，不构成对外商标声明。另在 README 已做上游归属声明 |
| **R7** | **中文提示曾把外部句柄改成品牌名（事实错误）。** Slack 引导文案原为中文化时写成了「提及 @仪象台」 | **已修复** | 改回真实的 `@OpenWorker`（Slack 机器人身份）。**教训：品牌批量替换必须排除「外部主体的名字」**，否则会把正确的信息改错 |
| **R8** | **e2e 套件靠一个「将退役」的 localStorage 键锚定语言。** `e2e/fixtures.ts` 用 `openworker.lang=en` 把界面钉在英文 | **有意为之，但缓解措施尚未生效** | 无 shell 的纯浏览器环境没有其他语言开关，用一行代码换取既有 **73 文件 / 222 条**（已核）**文案定位**用例的确定性。后续应改为按 `data-testid` / i18n 键断言，届时可去掉此依赖。**含义：在改完断言方式前，`openworker.lang` 不能改。** |
| **R8a** | **R8 提到的「绊线」文件 `e2e/lang-pin.spec.ts` 长期未纳入版本控制**（`git status` 显示为未跟踪 `??`） | **已修复** | 已纳入版本控制（状态由 `??` 变为 `A`）。此前它在盘上而不在仓里，换个工作目录或重新克隆就会丢失，R8 的缓解就是纸上的 |
| **R8b** | **e2e 全量跑曾收尾为 3 条红灯**（`reviewer-paused.spec.ts:37` 的 `Auto-approve is on.`、`seeded-history.spec.ts:100` 的 `didn’t start`、`sidebar-automations.spec.ts:34` 的 `run-new`） | **已修复 —— 全量现为 222 / 222 绿灯** | 三条已逐一定性并处置：① 语言锚点确为**本轮新增**（HEAD 的 `fixtures.ts` 只有 `coworker:rail-hidden:v1`），而 `resolveInitialLanguage()` 在非 Tauri 环境只返回 `DEFAULT_LANG`（zh）**不看 `navigator.language`**，所以无锚点时整个界面是中文，这批英文断言**在 HEAD 上就大面积失败**（实测同一组 spec：HEAD 9 失败 / 3 通过 → 加锚点后 2 失败 / 10 通过）；加锚点的作用是**把真问题暴露出来**，而不是制造问题。② 暴露出的 2 条是**真缺陷**，已修：`fixtures.ts` 的 `mode_notice` mock 改为只发 `kind`（与真实服务端契约一致、文案走目录），`en.json` 的 `mcp_server_didnt_start` 恢复原文弯引号（见 R12）。③ `run-new` 那条只断言 testid 与 mock 数据，**不依赖界面语言**，现已随全量跑通过 —— 归为并发下的时序抖动 |
| **R9** | **品牌串落在「非文案」位置时，会躲过复查。** 本次复查就漏了 3 处（连 R8 里的 e2e 耦合也是补搜时才浮出来） | **已修复** | 按类别补入「未改清单」（第 6 节）。教训：批量改名只看得见可见文案，看不见 localStorage 键、WS 子协议、DOM 事件名、文件/目录名 —— 而后者一旦改错会**静默**失效。下次动手前先罗列「跨端契约清单」 |
| **R10** | **服务端渲染的浏览器页面曾是旧品牌（客户可见）。** 19 处 `OpenWorker` 字标/提示分布在 6 个文件：`coworker/server/app.py` 11 处（页标题 L101、页内字标 L133、页脚 L135、提示语 L159 / L1261 / L1271 / L1279 / L1547 / L1589 / L1680 / L1743）；`coworker/providers/codex_auth.py` 4 处（L285 页标题及 L328 / L343 / L351）；`coworker/mcp/oauth.py` L40 `CLIENT_NAME`（显示在**第三方 OAuth 授权同意页**）；`coworker/permissions.py` L368（应用内可见的拒绝提示）。**另有 2 处灰区**：`coworker/reviewer.py` L34（系统提示词自称，模型可能据此自我介绍）、`coworker/personas/registry.py` L153（`cowork` 人格英文标题） | **已修复（本轮）** | 全部改为 `Orrery`；2 处灰区按「自称 / 内容」一并改，其中人格英文标题改为 `Coworker`（与界面文案目录一致，沿用决定 14 的显示层口径）。**事实对象一律保留**：`OpenWorker Cloud`（app.py）、`OpenWorker GitHub App`（`connectors/catalog_copy.py`）、Slack 句柄 `@OpenWorker` —— 因此不能整串替换。已同步 `tests/test_cloud_server.py:65` 的页脚断言。当初被漏掉的原因：复查按「目录 / 技术栈」推进（先 GUI、再 shell），后端渲染的界面不在任何一条线上 |
| **R11** | **macOS 权限提示文案曾是旧品牌。** `surfaces/gui/src-tauri/Info.plist` 的 5 条 usage string（麦克风 / 桌面 / 文稿 / 下载 / 照片）均以 `OpenWorker` 开头，会原样出现在系统授权弹窗里 | **已修复（本轮）** | 5 条均改为 `Orrery`。该文件自身注释写明这些串「appear inside the macOS permission prompts」，但第 3 节的外壳改动清单当初并未覆盖它 |
| **R12** | **英文文案的标点被“压平”后无人把守。** i18n 改造前线上原文是弯引号（``MCP server “${server}” didn’t start``）；迁入文案目录时写成直引号（`didn't`），而同一次改造又**把单测断言从英文原句改成键名**（`textKey`），于是这句文案只剩 e2e 在守 —— 而 e2e 是红的 | **孤例已修复；守卫缺口仍开放** | 修法取「恢复原文」：`en.json` 的该串已复原为弯引号（已逐字节核对，`201C/201D/2019` 三处与改造前 `73044c3^` 一致）。已审计改造前全部 10 个弯撇号词：9 个在目录里完好保留，1 个（`what’s`）来自设计稿 HTML 非产品文案 —— 故**这是孤例，无其他待修实例**。**但根因未除**：单测从「断原文」退化为「断键存在」，而 G2/G3 只管「键齐不齐 / 中文有没有漏译」，**都不管英文原文是否被改坏** —— 建议后续补一道「英文文案保真度」守卫（例如在单测层对关键通知断言渲染后的字面串，而非仅断键） |

## 变更可回退性

品牌化改动集中在**独立的一次提交**内，且与中文国际化工作分属不同提交，因此：

- 回退品牌化：`git revert <品牌化提交>` 即可回到「国际化已完成、品牌未改」的状态；
- 上游远程已从 `origin` 重命名为 `upstream`，**不会误推到上游仓库**；
- 引擎内部标识未动，因此不存在「回退了品牌但数据已迁移」的半途状态。

## 验证结果

| 检查项 | 结果 |
| --- | --- |
| 国际化守卫 G1–G7（`i18n-hygiene` / `i18n-runtime` / `personaScope`） | **13 / 13 通过** |
| 前端全量测试（`npx vitest run`） | 改动后出现 **1 处失败**，为预期内：测试断言旧文案；已同步修正。当前 **202 / 202 通过（28 个文件）** |
| 前端类型检查（`npx tsc --noEmit`） | 通过（无输出） |
| 桌面外壳编译（`cargo check`） | **通过（退出码 0）** |
| 外壳品牌断言（`cargo test shell_i18n`） | **4 / 4 通过**，含新增的 `brand_has_one_official_name_per_language` |
| **完整打包（`tauri build` 产出真实 DMG / 安装包）** | **未执行** — 见下方「验证边界」 |
| **e2e 全量套件（`npx playwright test`，真实 Chromium）** | **222 / 222 通过（73 个 spec，3.2m，退出码 0）** |
| 配置文件合法性 | `tauri.conf.json` JSON 合法；`release.yml` YAML 合法 |
| 品牌串分布复查 | **两轮不完备，现已知全部漏项。** 首轮漏 3 处跨端契约类（`openworker.lang`、WS 子协议、`openwork:theme-pref`），已补入「未改清单」；二次复查又发现两类被漏掉的**客户可见面** —— 服务端渲染的浏览器页面（R10）与 macOS 权限提示（R11），本轮已修复。教训：复查按「目录 / 技术栈」推进，就会漏掉「由后端渲染的界面」与「打包配置里的可见文案」；应按「客户在哪些界面看到我们」推进 |

> 说明：因为改了**英文界面文案**（产品名出现在十数条英文句子里）、**后端渲染页的可见文案**
> 以及 **macOS 权限提示文案**，必须同步更新断言旧文案的现有测试（`tests/test_cloud_server.py` 已改）。
> 这是品牌化的必然连带改动，不是测试本身有问题。

### 验证边界（没做的事，必须说清楚）

本次**没有**执行完整的 `tauri build` 出来一个真实的安装包，因此以下两点属于**推断而非实测**：

1. 应用包名确实变为 `Orrery.app`（依据：`tauri.conf.json` 的 `productName` 是 Tauri 命名 bundle 的依据）；
2. 更新清单里的 `Orrery-*` 产物名与 Tauri 实际产出文件名一致。

需注意：Cargo 包名仍是 `openworker-desktop`（属内部标识，本次有意不改），而 `productName` 已是 `Orrery`。
**修改前的旧状态也是不一致的**（`OpenWorker` vs `openworker-desktop`）且能正常打包，所以预计无影响；
但仍建议**第一次真实打包后立即核对产物文件名**，若不一致，只需同步调整 `build_dmg.sh` / `make_update_manifest.py` /
`release.yml` 三处的稳定名。

## 复跑核验

```bash
# 1. 界面文案与豁免名单的自洽性（G1–G7）
cd surfaces/gui && npx vitest run src/locales/i18n-hygiene.test.ts \
    src/i18n-runtime.test.ts src/personaScope.test.ts

# 2. 品牌串分布复查（排除依赖与虚拟环境）
grep -rn "OpenWorker" --include=*.json --include=*.rs --include=*.ts \
    --include=*.tsx --include=*.py --include=*.sh --include=*.yml . \
  | grep -v node_modules | grep -v "\.venv/" | grep -v "\.git/"

# 3. 外壳品牌断言
cd surfaces/gui/src-tauri && cargo test shell_i18n
```

第 2 条的预期：命中项**全部**属于本文「明确未改的清单」中的类别。若出现新的类别，
先判断它是「产品品牌」还是「事实对象」，再决定改或不改。

### 已执行的 e2e 核验（2026-09-11）

品牌化动了英文界面文案，因此本轮**实际跑了**下列 10 个 e2e 文件（9 个被改动过的 spec，外加随语言锚点一并纳入的 `lang-pin.spec.ts`）：

```bash
cd surfaces/gui && npx playwright test e2e/automations-manage.spec.ts \
    e2e/automations-quickstart.spec.ts e2e/boot.spec.ts e2e/nav-collapse.spec.ts \
    e2e/onboarding.spec.ts e2e/skills-settings.spec.ts e2e/slack-howitworks.spec.ts \
    e2e/smoke.spec.ts e2e/toolreq.spec.ts e2e/lang-pin.spec.ts
```

结果：**29 项通过 / 0 失败**。含义有二 ——

1. 这些用例断言的是**已改名后的新文案**，跑通说明改名在真实浏览器渲染下成立（不只是静态替换）；
2. `lang-pin.spec.ts` 的绊线（`html[lang=en]`）仍然成立，说明 R8 的语言锚点未被品牌化破坏。

全量 e2e 亦已跑完（见下）。仍**未**核验的：真实 `tauri build` 产物（见上节「验证边界」）。

### 全量 e2e（2026-09-11，最终状态）

```bash
cd surfaces/gui && npx playwright test --reporter=list
# 222 passed (3.2m)   EXIT=0
```

**73 个 spec / 222 条用例全部通过（0 失败）**。这是目前最强的端到端凭据：它证明品牌改名在**真实浏览器渲染**下成立（而非仅静态替换），且语言锚点（`html[lang=en]`）未被品牌化破坏。


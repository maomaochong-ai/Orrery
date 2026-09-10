# 品牌化记录：OpenWorker → Orrery / 仪象台

> 执行日期：2026-09-11
> 依据：[docs/adr/0003](../adr/0003-brand-orrery-naming-and-brand-architecture.md)（品牌与命名）、
> [docs/adr/0004](../adr/0004-enterprise-bi-agent-scope-and-deliverables.md)（范围与边界）
> 范围决定：**只品牌化「对外的品牌面」**，引擎内部标识一律不动。

## 一句话结论

产品对外的名字已从 `OpenWorker` 改为 **Orrery（中文：仪象台）**：界面文案、托盘、窗口标题、
应用名、安装包与更新产物名、README 均已切换。引擎内部的 Python 包名、环境变量、HTTP 头、
状态目录**保持原名**，这是有意决定，不是遗漏。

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

> 注：`identifier`（`com.openworker.desktop`）**未改**，见下方风险 R2。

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
| Tauri 安装标识 | `com.openworker.desktop` | 见风险 R2 |
| 上游链接与归属 | `github.com/andrewyng/openworker`、aisuite | MIT 许可要求保留归属 |
| 引擎内部旧名 | `MyHelper`（persona 事件字段等）、`OCW_*` 前缀 | 内部标识，非产品品牌 |
| localStorage 键 | `openwork-theme`（主题偏好） | 改了会静默丢失用户主题设置 |
| Slack 实景插图 | `SlackHowItWorks.tsx` 里模拟 Slack 界面中的 `OpenWorker` 与头像 `OW` | 它画的是** Slack 里看到的东西**；真实机器人仍叫 `@OpenWorker`，改插图就会骗用户 |
| 第三方 App 句柄 | `ocw-agent[bot]`（GitHub） | 外部主体，非我们可命名 |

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

## 变更可回退性

品牌化改动集中在**独立的一次提交**内，且与中文国际化工作分属不同提交，因此：

- 回退品牌化：`git revert <品牌化提交>` 即可回到「国际化已完成、品牌未改」的状态；
- 上游远程已从 `origin` 重命名为 `upstream`，**不会误推到上游仓库**；
- 引擎内部标识未动，因此不存在「回退了品牌但数据已迁移」的半途状态。

## 验证结果

| 检查项 | 结果 |
| --- | --- |
| 国际化守卫 G1–G7（`i18n-hygiene` / `i18n-runtime` / `personaScope`） | **13 / 13 通过** |
| 前端全量测试（`npx vitest run`） | 改动后出现 **1 处失败**，为预期内：测试断言旧文案；已同步修正，**全量 201 / 201 通过（28 个文件）** |
| 前端类型检查（`npx tsc --noEmit`） | 通过（无输出） |
| 桌面外壳编译（`cargo check`） | **通过（退出码 0）** |
| 外壳品牌断言（`cargo test shell_i18n`） | **4 / 4 通过**，含新增的 `brand_has_one_official_name_per_language` |
| **完整打包（`tauri build` 产出真实 DMG / 安装包）** | **未执行** — 见下方「验证边界」 |
| 配置文件合法性 | `tauri.conf.json` JSON 合法；`release.yml` YAML 合法 |
| 品牌串分布复查 | 残留项**全部**落入上述「未改清单」的已知类别 |

> 说明：因为改了**英文界面文案**（产品名出现在十数条英文句子里），必须同步更新断言旧文案的测试。
> 这是品牌化的必然连带改动，不是测试本身有问题。

### 验证边界（没做的事，必须说清楚）

本次**没有**执行完整的 `tauri build` 出来一个真实的安装包，因此以下两点属于**推断而非实测**：

1. 应用包名确实变为 `Orrery.app`（依据：`tauri.conf.json` 的 `productName` 是 Tauri 命名 bundle 的依据）；
2. 更新清单里的 `Orrery-*` 产物名与 Tauri 实际产出文件名一致。

需注意：Cargo 包名仍是 `openworker-desktop`（属内部标识，本次有意不改），而 `productName` 已是 `Orrery`。
**修改前的旧状态也是不一致的**（`OpenWorker` vs `openworker-desktop`）且能正常打包，所以预计无影响；
但仍建议**第一次真实打包后立即核对产物文件名**，若不一致，只需同步调整 `build_dmg.sh` / `make_update_manifest.py` /
`release.yml` 三处的稳定名。
> 这是品牌化的必然连带改动，不是测试本身有问题。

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

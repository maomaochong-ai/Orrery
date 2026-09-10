# 图标来源统一与替换方案

- 对应决策：[ADR 0005 · 图标来源统一](../adr/0005-icon-source-unification.md)
- 状态：已完成（P0–P3 全部验收；守卫十条规则全绿，可辨认性脚本退出 0）
- 基线日期：2026-09-11
- 清点工具：`python3 scripts/icon_inventory.py --out docs/assets/icon-inventory.md`
- 目标仓库：`surfaces/gui`（实现）、`ui-mocks`（静态稿）、`surfaces/gui/src-tauri`（应用图标）

---

## 0. 一句话

把今天散落在 **9 类来源**里的图标，收敛成 **3 个出口**：界面图标走 `Icon`（Solar 集合）、品牌记号走 `BrandMark`（官方矢量集合）、产品记号走 `AppMark`（自有矢量资产）；并用一条守卫防止回退。

---

## 1. 范围与不做

### 做

| 编号 | 内容 | 落点 |
| --- | --- | --- |
| W1 | 构建接线：Iconify 集合 + Tailwind 动态图标插件 | `tailwind.config.js`、`package.json` |
| W2 | `Icon` 出口改造：42 个手绘 SVG → Solar 映射表 | `src/components/Icon.tsx` |
| W3 | 品牌出口改造：4 处来源 → 一张品牌表 | `src/components/BrandMark.tsx`、`src/connectors/ConnectorIcon.tsx`（旧 `brandIcons.tsx`、`registry.tsx` 已删） |
| W4 | 字形清理：30 种 / 94 处（生产代码） | 见第 7 节 |
| W5 | 产品记号资产化：`✦` → 自有矢量 | `docs/assets/brand/`、`src/brand/mark.ts` |
| W6 | 应用图标母版 + 导出脚本 | `docs/assets/brand/app-icon.svg`、`scripts/gen_brand_assets.py` |
| W7 | 守卫 G10.1–G10.10 | `scripts/icon_guard.py`、`.github/workflows/ci.yml`（`icon-guard` 作业） |
| W8 | 静态稿同步 + 规则文档 | `ui-mocks/*.html`、`surfaces/gui/README.md` |

### 不做（本次刻意排除）

- **不重新设计任何图形。** `Icon`、品牌记号、产品记号的形状一律照抄现有设计或官方矢量；本次只换来源与交付机制。
- **不动业务代码里 `<Icon name=…>` 的调用点。** 109 处调用保持原样——`Icon` 对外 API 不变，这是本次能一次做干净的前提。
- **不动样式体系。** 不引入组件库、不重排布局、不改配色。
- **不动测试文件里的 23 处字形。** 它们出现在测试名与断言字符串里，不参与渲染，改了只增加 diff 噪音。守卫对测试文件放行。
- **不动文案。** 所有可见文案继续走 i18n；图标不带文案，属于装饰（`aria-hidden`）。

---

## 2. 构建接线（W1）

```
surfaces/gui/
  package.json          + @iconify/tailwind        (devDependency)
                        + @iconify-json/solar      (devDependency)
                        + @iconify-json/logos      (devDependency)
                        + @iconify-json/simple-icons (devDependency)
  tailwind.config.js    + import { addDynamicIconSelectors } from "@iconify/tailwind"
                        + plugins: [addDynamicIconSelectors()]
```

接线后的机制：

- 源码里写**字面量**类名 `icon-[solar--magnifer-linear]`，Tailwind 在构建期把它编译成一条 `mask-image` 规则，颜色由 `currentColor` 决定。
- 集合数据（`@iconify-json/*`）**只存在于构建期**：运行时不发请求、不加载图标字体、不注入样式表。桌面离线可用性不受影响。
- 类名不能拼接（`icon-[${x}]`）。Tailwind 扫描的是字面量，拼出来的字符串扫不到，会静默产出空样式，图标直接消失。**这是本机制唯一的坑**——第 4 节的出口组件就是为堵这个坑设的。
- 集合清单必须与 `package.json` 里的 `@iconify-json/*` 保持一一对应。加集合要在 PR 里说明理由。

---

## 3. 基线（2026-09-11 实测）

### 3.1 总量

| 来源 | 数量 | 完整清单 |
| --- | --- | --- |
| `Icon.tsx` 手绘图标定义 | 42 个（在用 34，死代码 8） | [基线快照 → 手绘注册表](../assets/icon-inventory-baseline.md) |
| `<Icon name=…>` 调用点 | 109 处 / 34 个名字 | 同上（基线快照）§ 使用频次 |
| 品牌记号来源 | 4 处（运行时导入 25 / 内联路径 4 / 手绘 9 / 功能图标 4） | 本文件 § 6 |
| 生产代码字形 | **94 处 / 30 种** | 本文件 § 7 |
| 测试文件字形 | 23 处 / 7 种 | 不处理 |
| 静态稿字形 | 38 处 / 30 种（4 份 HTML） | § 8.2 |
| CSS 字形 | 1 处（`styles.css` 的 `content:`） | § 7 |
| 应用／托盘二进制图标 | 19 个文件 | § 8.4 |

### 3.2 品牌记号的真实状态（关键发现）

今天 38 个连接器位的记号由四种来源拼起来，其中 **13 个不是官方矢量**：

| 来源 | 数量 | 例子 | 问题 |
| --- | --- | --- | --- |
| `simple-icons` v16 运行时具名导入 | 25 | `siNotion`、`siStripe` | 依赖第三方包的「导出名」，升级即破；且只有单色 |
| 手工内联路径（抄自 v9 后冻结） | 4 | Slack / Salesforce / Outlook / Canva | 与上游已脱节 |
| **凭记忆手绘** | 9 | Attio / monday / Descript / Clay / Close / Docusign / Amplitude / Apollo / Hunter | **不是官方标记**，是「像它」的形状 |
| 手绘功能图标（非品牌） | 4 | Email / Browser / MCP / Plug | 混在品牌表里，语义错位 |

同时，`src/components/brandIcons.tsx` 另有一套**全彩硬编码**品牌记号（Gmail、Slack、GitHub 等 12 个），与上面的单色表并行——同一个品牌在两处有两种画法。

### 3.3 官方集合的实测覆盖与比例风险

对每个品牌逐一核验 `logos` 与 `simple-icons` 的命中情况，并**实际渲染测量墨迹包围盒**（下表 ratio = 宽 ÷ 高，SQUARE 指 0.7–1.3 区间）：

| 品牌 id | `logos`（官方彩） | 墨迹比例 | 判定 | `simple-icons` 兜底 |
| --- | --- | --- | --- | --- |
| asana | `asana`（字标） / **`asana-icon`（标记）** | 5.06 / **1.08** | 字标不可当图标 | `asana` |
| box | `box` | 1.85 | 偏宽 | `box` |
| clickup | `clickup`（字标） / **`clickup-icon`** | 4.08 / **0.83** | 用 `-icon` | `clickup` |
| confluence | `confluence` | 1.04 | 方形 ✓ | `confluence` |
| datadog | `datadog` / `datadog-icon` | 1.00 / 0.93 | 方形 ✓ | `datadog` |
| discord | `discord`（字标） / **`discord-icon`** | 5.17 / **1.29** | 用 `-icon` | `discord` |
| dropbox | `dropbox` | 1.18 | 方形 ✓ | `dropbox` |
| figma | `figma` | 0.67 | 竖长，需目视复核 | `figma` |
| github | `github`（字标） / **`github-icon`** | 3.69 / **1.03** | 用 `-icon` | — |
| gitlab | `gitlab`（字标） / **`gitlab-icon`** | 4.63 / **1.04** | 用 `-icon` | — |
| gmail | `google-gmail` | 1.26 | 方形 ✓ | `gmail` |
| google calendar | `google-calendar` | 1.01 | 方形 ✓ | `googlecalendar` |
| google drive | `google-drive` | 1.16 | 方形 ✓ | `googledrive` |
| hubspot | `hubspot`（字标） | 3.45 | **需复核 `-icon` 变体** | `hubspot` |
| jira | `jira` | 1.00 | 方形 ✓ | — |
| linear | `linear`（字标） / **`linear-icon`** | 4.00 / **1.00** | 用 `-icon` | — |
| mixpanel | `mixpanel`（字标） | 3.05 | 需复核 | `mixpanel` |
| notion | `notion`（字标） / **`notion-icon`** | 2.88 / **0.96** | 用 `-icon` | — |
| pagerduty | `pagerduty` / `pagerduty-icon` | 4.87 / 0.69 | 两个都不方，**目视复核** | `pagerduty` |
| posthog | `posthog` / `posthog-icon` | 5.72 / 1.81 | 两个都宽，**目视复核** | `posthog` |
| quickbooks | — | — | **缺口 → 阶梯** | — |
| stripe | `stripe`（字标） | 2.40 | 需复核 | — |
| telegram | `telegram` | 1.00 | 方形 ✓ | `telegram` |
| whatsapp | `whatsapp` / `whatsapp-icon` | 4.32 / **1.00** | 用 `-icon` | `whatsapp` |
| zendesk | `zendesk` / `zendesk-icon` | 5.21 / 1.32 | 用 `-icon`（仍偏宽） | `zendesk` |
| slack | **`slack-icon`** | 1.00 | 方形 ✓ | `slack` |
| salesforce | `salesforce` | 1.43 | 偏宽，**目视复核** | `salesforce` |
| outlook | — | — | **缺口 → 阶梯** | — |
| canva | — | — | **缺口 → 阶梯** | — |
| attio | — | — | **缺口 → 阶梯** | — |
| monday | `monday-icon` | 1.66 | 偏宽，**目视复核** | `monday` |
| descript | `descript` / `descript-icon` | 4.12 / **0.85** | 用 `-icon` | `descript` |
| clay | — | — | **缺口 → 阶梯** | — |
| close | `close` | 1.00 | 方形 ✓ | `close` |
| docusign | — | — | **缺口 → 阶梯** | — |
| amplitude | `amplitude-icon` | 1.00 | 方形 ✓ | `amplitude` |
| apollo | `apollostack-icon` | — | 需复核 | — |
| hunter | — | — | **缺口 → 阶梯** | — |

**这张表本身就是一条结论**：`logos` 集合里同一个品牌往往并存「字标」与「标记」两条记录，字标比例可达 5:1，直接塞进 20px 方框会被压成一条线。**这就是为什么 13 个手绘/内联缺口当初会出现——作者不知道怎么从集合里取到方形的那一个，于是自己画了一个。** 替换时必须以「标识（icon）优先、字标（wordmark）不用」为选名规则，并对每个品牌做 15px 实尺目视验收。

验收产物：`.probe/brandsheet.html` 生成的品牌实尺对照表（`30px` / `15px` 两档并排渲染）。

---

## 4. 出口设计

### 4.1 `Icon`（界面图标）——API 不变，实现换掉

```tsx
// src/components/Icon.tsx（改造后形态）
import { markPathD } from "../brand/mark";

export type IconName = /* 41 个语义名，去掉 logo */;

/** 语义名 → 集合内图标名。集合前缀只允许出现在这一张表里。 */
const SOLAR: Record<IconName, string> = {
  search: "magnifer-linear",
  warning: "danger-triangle-linear",
  // …见第 5 节完整表
};

export function Icon({ name, size = 16, className }: Props) {
  // 唯一例外：产品记号不是界面图标，走 AppMark
  return (
    <span
      aria-hidden
      className={`icon-[solar--${SOLAR[name]}] ${className ?? ""}`}
      style={{ width: size, height: size }}
    />
  );
}
```

> ⚠️ 上例中的 `icon-[solar--${SOLAR[name]}]` 是**拼接**类名，Tailwind 扫不到，会产出空样式。实现时必须写成**字面量**：把表定义为 `{ search: "icon-[solar--magnifer-linear]" }`，或在构建期把表展开成字面量常量。**这是本方案唯一必须在实现时格外小心的一处**，验收里专门有一条检查它。

要点：

- 对外签名保持 `{ name, size?, className? }`，109 处调用零改动。
- `size` 默认 16，同时写入 `width/height`；图标因此仍可精确对齐现有布局。
- `aria-hidden` 常驻：图标是装饰，语义由文案承载。纯图标按钮必须有 `aria-label`。
- 删除 8 个死代码图标（定义但无调用的名字），`IconName` 随之收窄。

### 4.2 `BrandMark`（品牌记号）

- 输入品牌 id，输出官方矢量。
- **不做染色**：官方彩标记保真（唯一例外是禁用态，整体降透明度）。
- 单色（`simple-icons`）兜底时用 `currentColor`，跟随文字色。
- 表只有两列：`id → 集合内图标名`。不再有 SVG 组件、不再有路径常量。

### 4.3 `AppMark`（产品记号）

- 6 角星产品记号从 `Icon.tsx` 里搬出来，母版落在 `docs/assets/brand/mark.svg`（矢量，纳入版本管理）。
- 生成 `src/brand/mark.ts`（导出 `markPathD`），文件头注明来源与「勿手改」。
- 用途：应用内品牌位、关于页、Tauri 应用图标母版共用同一份 `d`。
- 原 `IconName` 中的 `logo` 与 `diamond` 都属于「产品记号」语义，从界面图标集合中移除。

---

## 5. 映射表 A · 42 个界面图标 → Solar

命名规则：统一 `-linear` 风格。**同一界面里出现 `-bold` / `-outline` / `-broken` 视为缺陷。**

| # | 语义名 | 采用 | 备选（不可用时替换） | 语义依据 |
| --- | --- | --- | --- | --- |
| 1 | `sparkle` | `stars-linear` | `star-fall-linear`、`magic-stick-3-linear` | AI／生成 |
| 2 | `sidebar` | `sidebar-minimalistic-linear` | `slider-vertical-linear` | 左侧栏开关 |
| 3 | `sidebarRight` | `mirror-right-linear` | `mirror-left-linear` | 右侧栏开关（镜像） |
| 4 | `signOut` | `logout-3-linear` | `logout-linear` | 退出 |
| 5 | `chat` | `chat-round-line-linear` | `chat-line-linear` | 会话 |
| 6 | `book` | `notebook-linear` | `book-2-linear` | 技能＝手册 |
| 7 | `search` | `magnifer-linear` | — | 搜索（Solar 拼作 magnifer） |
| 8 | `folder` | `folder-linear` | `folder-2-linear` | 目录 |
| 9 | `folderPlus` | `add-folder-linear` | — | 新建目录 |
| 10 | `plus` | `add-linear` | `add-circle-linear` | 新增 |
| 11 | `clock` | `clock-circle-linear` | — | 时间／排程 |
| 12 | `sliders` | `tuning-2-linear` | `tuning-square-linear` | 偏好设置 |
| 13 | `gear` | `settings-linear` | `settings-minimalistic-linear` | 系统设置 |
| 14 | `inbox` | `inbox-linear` | `inbox-in-linear` | 收件箱 |
| 15 | `code` | `code-square-linear` | `code-linear` | 代码 |
| 16 | `wrench` | `toolbox-linear` | `broom-linear`、`sledgehammer-linear` | 工具／修复 |
| 17 | `pencil` | `pen-linear` | `pen-new-square-linear` | 编辑 |
| 18 | `branch` | `branching-paths-up-linear` | — | 分支／分派 |
| 19 | `arrowLeft` | `arrow-left-linear` | `alt-arrow-left-linear` | 返回 |
| 20 | `copy` | `copy-linear` | `documents-linear` | 复制 |
| 21 | `refresh` | `refresh-linear` | `restart-linear` | 刷新 |
| 22 | `panelClose` | `maximize-square-linear` | `maximize-square-minimalistic-linear` | 收起面板 |
| 23 | `panelOpen` | `minimize-square-linear` | `minimize-square-minimalistic-linear` | 展开面板 |
| 24 | `plug` | `plug-circle-linear` | `routing-3-linear` | 接入／连接 |
| 25 | `audit` | `clipboard-list-linear` | `notes-linear`、`checklist-linear` | 审计记录 |
| 26 | `chevronRight` | `alt-arrow-right-linear` | — | 展开下一层 |
| 27 | `chevronDown` | `alt-arrow-down-linear` | — | 展开 |
| 28 | `moreHorizontal` | `menu-dots-linear` | — | 更多操作 |
| 29 | `pin` | `pin-linear` | `map-point-linear` | 固定 |
| 30 | `archive` | `archive-linear` | `archive-minimalistic-linear` | 归档 |
| 31 | `trash` | `trash-bin-trash-linear` | `trash-bin-minimalistic-linear` | 删除 |
| 32 | `shield` | `shield-check-linear` | `shield-linear` | 信任／授权 |
| 33 | `file` | `document-text-linear` | `file-linear` | 文档 |
| 34 | `fileCode` | `code-file-linear` | — | 代码文件 |
| 35 | `image` | `gallery-linear` | `gallery-wide-linear` | 图片 |
| 36 | `table` | `widget-5-linear` | — | 表格 |
| 37 | `mic` | `microphone-linear` | `microphone-3-linear` | 语音 |
| 38 | `stop` | `stop-linear` | `stop-circle-linear` | 停止 |
| 39 | `warning` | `danger-triangle-linear` | — | 风险提示 |
| 40 | `x` | `close-linear` | `close-circle-linear` | 关闭 |
| 41 | `diamond` | `star-fall-minimalistic-linear` | — | 产品记号替代（原 4 角菱形） |
| 42 | `logo` | **移出集合 → `AppMark`** | — | 产品自有记号，非界面图标 |

新增（供第 7 节字形替换使用）：

| 用途 | 采用 |
| --- | --- |
| 复选框选中（`☑`） | `check-square-linear` |
| 复选框未选（`☐`） | 原生 `<input type="checkbox">` |
| 信息（`ⓘ`） | `info-circle-linear` |
| 外链（`↗`） | `square-arrow-right-up-linear` |
| 锁定（`🔒`） | `lock-linear` |
| 文档附件（`📄`） | `document-text-linear`（复用 `file`） |
| 目录（`📁`） | `folder-linear`（复用 `folder`） |
| 邮箱（功能图标） | `letter-linear` |
| 浏览器（功能图标） | `global-linear` |
| MCP（功能图标） | `routing-3-linear` |
| 发送（`➤`） | `plain-2-linear` |
| 链条（`⛓`） | `link-linear` |
| 闪电（`⚡`） | `bolt-linear` |

---

## 6. 映射表 B · 38 个品牌位 → 四级阶梯

选名规则：**优先 `-icon` 后缀的标识，禁用字标**；两个集合都有时取 `logos`（官方彩、可染色路由两套）。

| # | 连接器 id | 今天 | 替换后 | 级别 | 复核 |
| --- | --- | --- | --- | --- | --- |
| 1 | `asana` | simple-icons 导入 | `logos--asana-icon` | 1 | 1.08 ✓ |
| 2 | `box` | simple-icons 导入 | `logos--box` | 1 | 1.85 目视 |
| 3 | `clickup` | simple-icons 导入 | `logos--clickup-icon` | 1 | 0.83 ✓ |
| 4 | `confluence` | simple-icons 导入 | `logos--confluence` | 1 | 1.04 ✓ |
| 5 | `datadog` | simple-icons 导入 | `logos--datadog` | 1 | 1.00 ✓ |
| 6 | `discord` | simple-icons 导入 | `logos--discord-icon` | 1 | 1.29 ✓ |
| 7 | `dropbox` | simple-icons 导入 | `logos--dropbox` | 1 | 1.18 ✓ |
| 8 | `figma` | simple-icons 导入 | `logos--figma` | 1 | 0.67 目视 |
| 9 | `github` | simple-icons 导入 | `logos--github-icon` | 1 | 1.03 ✓ |
| 10 | `gitlab` | simple-icons 导入 | `logos--gitlab-icon` | 1 | 1.04 ✓ |
| 11 | `gmail` | simple-icons 导入 | `logos--google-gmail` | 1 | 1.26 ✓ |
| 12 | `google_calendar` | simple-icons 导入 | `logos--google-calendar` | 1 | 1.01 ✓ |
| 13 | `google_drive` | simple-icons 导入 | `logos--google-drive` | 1 | 1.16 ✓ |
| 14 | `hubspot` | simple-icons 导入 | `logos--hubspot` | 1 | 3.45 目视＋找 `-icon` |
| 15 | `jira` | simple-icons 导入 | `logos--jira` | 1 | 1.00 ✓ |
| 16 | `linear` | simple-icons 导入 | `logos--linear-icon` | 1 | 1.00 ✓ |
| 17 | `mixpanel` | simple-icons 导入 | `logos--mixpanel` | 1 | 3.05 目视 |
| 18 | `notion` | simple-icons 导入 | `logos--notion-icon` | 1 | 0.96 ✓ |
| 19 | `pagerduty` | simple-icons 导入 | `simple-icons--pagerduty` | 2 | 单色更稳 |
| 20 | `posthog` | simple-icons 导入 | `simple-icons--posthog` | 2 | 单色更稳 |
| 21 | `quickbooks` | simple-icons 导入 | 阶梯 | **4** | 缺 |
| 22 | `stripe` | simple-icons 导入 | `logos--stripe` | 1 | 2.40 目视 |
| 23 | `telegram` | simple-icons 导入 | `logos--telegram` | 1 | 1.00 ✓ |
| 24 | `whatsapp` | simple-icons 导入 | `logos--whatsapp-icon` | 1 | 1.00 ✓ |
| 25 | `zendesk` | simple-icons 导入 | `logos--zendesk-icon` | 1 | 1.32 目视 |
| 26 | `slack` | 内联 v9 路径 | `logos--slack-icon` | 1 | 1.00 ✓ |
| 27 | `salesforce` | 内联 v9 路径 | `logos--salesforce` | 1 | 1.43 目视 |
| 28 | `outlook` | 内联 v9 路径 | 阶梯 | **4** | 缺 |
| 29 | `canva` | 内联 v9 路径 | 阶梯 | **4** | 缺 |
| 30 | `attio` | 手绘 | 阶梯 | **4** | 缺 |
| 31 | `monday` | 手绘 | `logos--monday-icon` | 1 | 1.66 目视 |
| 32 | `descript` | 手绘 | `logos--descript-icon` | 1 | 0.85 ✓ |
| 33 | `clay` | 手绘 | 阶梯 | **4** | 缺 |
| 34 | `close` | 手绘 | `logos--close` | 1 | 1.00 ✓ |
| 35 | `docusign` | 手绘 | 阶梯 | **4** | 缺 |
| 36 | `amplitude` | 手绘 | `logos--amplitude-icon` | 1 | 1.00 ✓ |
| 37 | `apollo` | 手绘 | `logos--apollostack-icon` | 1 | 目视 |
| 38 | `hunter` | 手绘 | 阶梯 | **4** | 缺 |

### 6.1 第 4 级缺口（7 个）的处理

| 品牌 | 处理 | 登记位置 |
| --- | --- | --- |
| `quickbooks` | 集合均无 → 优先查官方品牌中心是否有可下载 SVG；有则升为第 3 级（`docs/assets/brand/` 白名单） | 本节 + ADR 0005 |
| `outlook` | 集合无 `microsoft-outlook`，但 Microsoft 官方有可下载矢量 → 第 3 级 | 同 |
| `canva` | Canva 官方品牌资源页有 SVG → 第 3 级 | 同 |
| `attio` | 无公开矢量 → 第 4 级：取一张中性「盒子／立方」图标 | 同 |
| `clay` | 无公开矢量 → 第 4 级：取一张中性「方块堆叠」图标 | 同 |
| `docusign` | 官方有矢量但集合无 → 第 3 级 | 同 |
| `hunter` | 无公开矢量 → 第 4 级：取一张中性「放大镜＋信封」图标 | 同 |

**7 个缺口一律不得手绘冒充满标。** 第 4 级的三个（attio / clay / hunter）必须：① 就地注释引 ADR 0005；② 显示名旁边保留文字标签（不允许只显示图标）。

### 6.2 功能图标（4 个）归位

`EmailLogo`、`BrowserLogo`、`McpLogo`、`PlugLogo` 今天混在品牌表里。它们不是品牌，迁到界面图标集合：`letter-linear`、`global-linear`、`routing-3-linear`、`plug-circle-linear`。

---

## 7. 映射表 C · 30 种字形 / 94 处（生产代码）

三类处理。**每一处都必须归入其中一类并留痕**；白名单之外的例外视为缺陷。

### 7.1 真图标语义（→ 换 `Icon`）

| 字形 | 处数 | 采用 | 备注 |
| --- | --- | --- | --- |
| `✓` U+2713 | 15 | `check` 新增（`check-read-linear`） | 选择态勾选、成功态 |
| `✕` U+2715 | 8 | `x`（`close-linear`） | 关闭按钮 |
| `⚠` U+26A0 | 6 | `warning`（`danger-triangle-linear`） | 风险提示 |
| `↗` U+2197 | 4 | `external-link` 新增（`square-arrow-right-up-linear`） | 外链 |
| `▾` U+25BE | 3 | `chevronDown` | 下拉 |
| `←` U+2190 | 3 | `arrowLeft` | 返回 |
| `◷` U+25F7 | 3 | `clock` | 时间 |
| `⌕` U+2315 | 3 | `search` | 搜索 |
| `⌄` U+2304 | 2 | `chevronDown` | 下拉 |
| `⚙` U+2699 | 1 | `gear` | 设置 |
| `↻` U+21BB | 1 | `refresh` | 刷新 |
| `▸` U+25B8 | 1 | `chevronRight` | 展开 |
| `📁` U+1F4C1 | 1 | `folder` | 目录 |
| `ⓘ` U+24D8 | 1 | `info` 新增（`info-circle-linear`） | 说明 |
| `🔒` U+1F512 | 1 | `lock` 新增（`lock-linear`） | 锁定 |
| `☑` U+2611 | 1 | 原生 `checkbox` 已选态 | 见 7.3 |
| `☐` U+2610 | 1 | 原生 `checkbox` 未选态 | 见 7.3 |
| `📄` U+1F4C4 | 1 | `file` | 附件 |
| `⛓` U+26D3 | 1 | `link` 新增（`link-linear`） | 依赖链 |
| `➤` U+27A4 | 1 | `send` 新增（`plain-2-linear`） | 发送 |
| `⌃` U+2303 | 1 | `chevronDown`（旋转 180°）或直接 `chevronDown` | 折叠 |
| `▼` U+25BC | 1 | `chevronDown` | 展开 |

### 7.2 排版标点（→ 保留为文本，就地注释）

| 字形 | 处数 | 理由 |
| --- | --- | --- |
| `→` U+2192 | 6 | 句子里的流向（A → B）。去掉破坏文意，且它不是按钮 |
| `⌘` U+2318 | 4 | 键位图例：它就是那个按键的字符，换成图标反而错 |
| `↑` U+2191 | 1 | 文案里的方向词（同 `→`） |

> `⌘` 保留的附加条件：必须**与稳定字体栈搭配**，避免在未安装该字形的平台显示为豆腐块。建议在样式里为键位图例显式声明字体回退链。

### 7.3 状态标记（→ 换成不依赖字体的元素）

| 字形 | 处数 | 处理 |
| --- | --- | --- |
| `●` U+25CF | 14 | 状态点 → `<span class="dot">` + 语义色 token（成功／警告／错误／空闲） |
| `◆` U+25C6 | 1 | 同上，菱形改用圆点或 `absolute` 旋转方块 |
| `◉` U+25C9 | 1 | 同上（填充圆点） |
| `▴` U+25B4 | 1 | 折叠指示 → 与 `▾` 同一套旋转 caret |

`☑` / `☐`（TodoPanel，1 处各 1）走原生 `<input type="checkbox">`：语义正确、可键盘操作、自动消失。

### 7.4 特例：产品记号 `✦`（6 处）

不属于以上任何一类。`✦` 是**产品自有记号**，今天以文本字形出现，渲染形状取决于用户机器上装了哪个字体——在不同电脑上形状不同，与品牌架构直接冲突。

处理：改为 `AppMark`，取值来自 `docs/assets/brand/mark.svg`（6 角星），禁止再用文本字形。落点：`App.tsx`（2）、`FolderGate.tsx`、`Onboarding.tsx`、`SessionIntro.tsx`、`WorkspaceTrustPrompt.tsx`。

### 7.5 CSS 字形

| 位置 | 字形 | 处理 |
| --- | --- | --- |
| `src/styles.css` `content:` | `✓` | 改为 `Icon` 元素或 `mask-image`，不再用文本内容伪元素 |

### 7.6 逐文件清单（生产代码，94 处）

| 处数 | 文件 | 字形构成 |
| --- | --- | --- |
| 16 | `components/connectors/SlackHowItWorks.tsx` | `⌕×3 ▾×2 ◷×2 →×2 ✕×2 ▼ ✓ ⛓ ➤ ↑` |
| 11 | `components/Transcript.tsx` | `●×2 ✓×2 ✕×2 → ⚠ ⌃ ⌄ 📄` |
| 8 | `components/connectors/CustomMcp.tsx` | `●×7 ✓` |
| 6 | `components/connectors/ConnectorsList.tsx` | `●×5 ⚠` |
| 5 | `App.tsx` | `✦×2 ⚙ ↻ ✕` |
| 5 | `components/Sidebar.tsx` | `⌘×3 ✓×2` |
| 4 | `providers/ProviderSetup.tsx` | `↗×2 ✓ ⌄` |
| 4 | `components/Composer.tsx` | `✕×2 ⚠ ✓` |
| 3 | `components/ApprovalCard.tsx` | `▴ ▾ ✓` |
| 3 | `components/Onboarding.tsx` | `✓ ◷ ✦` |
| 3 | `components/TodoPanel.tsx` | `☑ ◉ ☐` |
| 2 | `components/AccessSection.tsx` | `→ ⚠` |
| 2 | `components/FolderGate.tsx` | `✦ 📁` |
| 2 | `components/InboxItemCard.tsx` | `✓×2` |
| 2 | `components/ScheduledView.tsx` | `ⓘ →` |
| 1 | `humanize.ts` | `→` |
| 1 | `itemsFromMessages.ts` | `▸` |
| 1 | `styles.css` | `✓` |
| 1 | `components/AutomationQuickstart.tsx` | `↗` |
| 1 | `components/BoardPanel.tsx` | `↗` |
| 1 | `components/Dropdown.tsx` | `✓` |
| 1 | `components/InboxView.tsx` | `⚠` |
| 1 | `components/ManageTabs.tsx` | `←` |
| 1 | `components/PersonasTab.tsx` | `⚠` |
| 1 | `components/SearchModal.tsx` | `⌘` |
| 1 | `components/SelectMenu.tsx` | `✓` |
| 1 | `components/SessionIntro.tsx` | `✦` |
| 1 | `components/SkillsTab.tsx` | `✕` |
| 1 | `components/SubscriptionsChip.tsx` | `🔒` |
| 1 | `components/TeamRequestCard.tsx` | `◆` |
| 1 | `components/WorkspaceTrustPrompt.tsx` | `✦` |
| 1 | `components/connectors/GithubDetail.tsx` | `←` |
| 1 | `components/connectors/SlackDetail.tsx` | `←` |

---

## 8. 文件改动清单

### 8.1 `surfaces/gui` 实现

| 动作 | 文件 |
| --- | --- |
| 改配置 | `tailwind.config.js`、`package.json` |
| 重写 | `src/components/Icon.tsx` |
| 重写 | `src/components/brandIcons.tsx` → 品牌表 |
| 重写 | `src/connectors/registry.tsx`（去 SVG，留 `id → 名` 与 `id → 记号`） |
| 改 | `src/connectors/ConnectorIcon.tsx`（渲染出口改为 `BrandMark`） |
| 新增 | `src/brand/mark.ts`（生成的 `markPathD`） |
| 新增 | `src/components/AppMark.tsx` |
| 改 | 第 7.6 节 33 个文件 |
| 改 | `src/styles.css`（去掉 `content:` 字形，加状态点 token） |
| 改 | `ConnectorIcon.test.tsx`（断言从 SVG 结构改为类名/角色） |
| 新增 | `src/components/Icon.test.tsx`（映射表完整性 + 字面量检查） |

### 8.2 `ui-mocks` 静态稿（38 处 / 30 种）

| 文件 | 处数 |
| --- | --- |
| `redesign.html` | 14 |
| `voice-input-settings.html` | 12 |
| `connectors-redesign.html` | 9 |
| `voice-input-composer-states.html` | 3 |

静态稿不接构建管线，因此**不引 Tailwind 插件**：把字形替换为内联 SVG（从 `@iconify-json/solar` 取 `body` 生成），字形本身照第 7 节规则处理。

### 8.3 文档

| 动作 | 文件 |
| --- | --- |
| 新增 | `docs/adr/0005-icon-source-unification.md` |
| 新增 | `docs/implementation-plans/icon-source-unification-and-replacement.md`（本文件） |
| 新增 | `docs/assets/icon-inventory.md`（生成物，当前状态） |
| 新增 | `docs/assets/icon-inventory-baseline.md`（**冻结**基线快照；本文与 ADR 引用的 42 / 109 / 117 等基线数字均出自此文件，不再重跑） |
| 改 | `surfaces/gui/README.md`（写入硬规则：集合、出口、缺口阶梯） |
| 不再需要 | 交接文档（曾有一份 `HANDOFF-*.md`，已删除）。它的实质内容是「决策与理由」与「任务与验收」两部分，现在分别落在 ADR 与本文里；两份都随代码进版本控制，不会像一次性交接文档那样收尾后就脱节。 |
| 生成 | `docs/assets/brand/mark.svg`（产品记号母版） |

### 8.4 应用图标（`src-tauri`）

今天 19 个二进制图标**没有矢量源**，尺寸族不可再生。

| 动作 | 文件 |
| --- | --- |
| 新增 | `docs/assets/app-icon.svg`（母版，与 `mark.svg` 同一 `d`） |
| 新增 | `scripts/export_app_icons.sh`（母版 → icns / ico / png 全尺寸族） |
| 重新生成 | `src-tauri/icons/*`（19 个文件） |

图形本身不改，只补母版与导出链路。

---

## 9. 分批执行与验收

| 批次 | 内容 | 验收判据 |
| --- | --- | --- |
| **P0** | W1 构建接线 · W2 `Icon` 改造 · W5 产品记号资产化 | ① 应用可构建、类型检查通过；② 109 处 `<Icon>` 调用零改动；③ 页面里所有界面图标均来自 Solar；④ 无拼接类名（专门检查）；⑤ 15px 实尺对照图目视通过 |
| **P1** | W3 品牌出口改造 · 6.1 七个缺口定级 | ① 品牌位都能在表里查到级别与依据 ✅；② 品牌实尺对照表 15px 档无可辨认性回退——字标部分已改为两条机械断言（见 9.2）✅，对比度部分 6 项自选色失败已归零（见 9.3）✅；③ `brandIcons.tsx` 与 `registry.tsx` 里不再有 `<svg>` / 路径常量 ✅ |
| **P2** | W4 字形清理（94 处）· W8 静态稿 | ① 生产代码字形归零（保留项全部在 7.2 白名单）；② 状态点改用语义色 token；③ 静态稿与实现视觉一致 |
| **P3** | W6 应用图标导出 · W7 守卫 G10 · 文档规整 | ① 守卫能在 CI 里拦住新引入的字形、越界集合与二进制脱钩；② 母版可一键重建全套尺寸（再生成命令见 ADR 0005 D8）；③ README 规则与 ADR 一致 |

每批结束都跑一次覆盖全量的验证命令（见 9.1），任何一项不通过不进下一批。

### 9.1 验证命令

```bash
# 1) 构建与类型
cd surfaces/gui && npm run build && npx tsc --noEmit

# 2) 清点复跑（数字应逐批下降）
python3 scripts/icon_inventory.py --out docs/assets/icon-inventory.md

# 3) 守卫（带构建产物才包含 G10.3 与 G10.8；G10.9 / G10.10 只读源码即可）
python3 scripts/icon_guard.py --dist surfaces/gui/dist

# 4) 品牌资产与母版一致
python3 scripts/gen_brand_assets.py --verify

# 5) 品牌实尺对照表（15px 档目视验收）
python3 scripts/gen_brand_sheet.py --png

# 6) 拼接类名检查（必须无输出）
grep -rn 'icon-\[solar--\$' surfaces/gui/src ui-mocks || true

# 7) 品牌可辨认性（82 项；官方色披露项不影响退出码）
python3 scripts/check_brand_legibility.py
```



### 9.2 执行中的偏差登记

计划是 2026-09-11 写的，实现时又对着**已安装的集合实测了一遍**。凡是实测与计划不符的，以实测为准，并记在这里（ADR 0005 的原则是「证据优先于计划」）。

| 项 | 计划写的 | 实测 | 处置 |
| --- | --- | --- | --- |
| `teams` 连接器 | 按品牌位处理 | 仓库里**根本没有**这个连接器 | 删除，不为它虚构一条记录 |
| `google-calendar` / `google-drive` / `google-gmail` | `gcal` / `gdrive` / `ms_outlook` 等别名 | 这些别名集合里不存在 | 用集合里真实的记录名；换名靠 `BRAND_ALIAS` 一层间接 |
| `apollo` | 走 `logos--apollostack` | 那是 Apollo **GraphQL**，不是 Apollo.io | 降到中性兜底，不用错公司的标 |
| Apollo／Attio／Clay／Hunter | 四级缺口（手绘） | 无官方方标可用 | 走中性兜底（`neutral` 级） |
| GitHub／Notion | 未特别说明 | 官方近黑标识在深色面上会消失，而 `data-dark-mark` 的补偿走 `color`，`background-image` 不响应 | 归入 `mono` 级（可染色，可随主题补偿） |
| PagerDuty／PostHog | 未特别说明 | `logos` 虽有方标变体，但分别为 0.69:1 与 1.80:1，不是方标 | 同样归入 `mono` 级；理由写进 `BrandMark.tsx` 注释 |
| 缺口数 | 7 个 | 又有 4 个（Stripe／Mixpanel／HubSpot／PagerDuty 类）实测是**非方比例** | 从 `logo` 级改归 `mono` 级，合计 8 个单色位 |
| 出口命名 | 未收口 | — | 统一为 `Icon.tsx` / `BrandMark.tsx` / `AppMark.tsx`，并成为 G10.6 的判据 |
| 深色阈值 | 单一常量 `0.25` | 用**含伽马线性化**的亮度重算，且深色与浅色要分开取值 | `DARK_MARK_MAX = 0.15`、`LIGHT_MARK_MIN = 0.3`，两者都是从 3:1 等值线下解出来的；推导与读数见 9.3 |
| `isDarkMark` 的伽马 bug | 列为待决策的真 bug | 已在本次修复，组件与 `check_brand_legibility.py` 用**同一个**公式 | 不再是待办；由 G10.9 钉住两处不得漂开 |
| 守卫条数 | 八条（G10.1–G10.8） | 收口时又添两条 | 成为**十条**：G10.9（补偿链路接线）、G10.10（注册表之外的手绘图标） |
| 浅色标记补偿 | 只处理深色标记 | 浅色四个品牌（canva／hubspot／apollo／browser）在浅底失败，原因正是缺镜像规则 | 补上浅色规则，与深色规则同构（混向 `--ink`） |
| 可读性脚本进 CI | 未表态 | 本次已把阈值改成机械断言，回归风险从「有人不跑脚本」变成「有人改常量」 | 脚本自身仍不入 CI（见 9.3 末行），改由 G10.9 守住其口径 |

#### 对计划初稿的一个纠正（值得单独记）

初稿把「字标被当图标用」列为风险，缓解手段写的是**目视**。实测表明目视不够：`monday` 的记录名是 `monday-icon`，测出来 **1.64:1**，既不是方标又不是字标（是那个偏宽的 `m`）。而 `logos` 对同一个品牌常常并存「字标 + 标记」两条记录（`monday` 5.39:1 / `monday-icon` 1.64:1；`slack` 3.94:1 / `slack-icon` 1.00:1）。因此把风险改成**两条机械断言**写进 `BrandMark.test.tsx`：

1. 表里引用 `logos` 记录时，不得取到有 `-icon` 方标兄弟的那个字标成员；
2. 彩标记级（`logo`）的宽高比上限 1.70:1——这是量出来的空档：本批最宽的真标记是 1.64:1，最近的字标是 Box 的 1.85:1。

第 2 条的阈值之所以不是 1.64 也不是 1.85，是因为它必须同时容得下真标记、卡得住字标，并且留一点像素舍入余量。它曾经是本次唯一的「量出来的阈值」；收口时 `DARK_MARK_MAX` 与 `LIGHT_MARK_MIN` 也成了同一类——三个阈值都不是拍的，都能回推到一条具体的线（比例门是实测空档，阈值对是 3:1）。

需要单独说明的是 9.2 里那条「深色阈值」：计划写的 0.25 是拿**未线性化**的亮度算的，而它恰好把 box（0.332）与 datadog（0.253）放进阈值之上，因此这两个品牌拿不到深色补偿。换成正确公式后两者分别是 0.134 与 0.072，阈值也随之从 0.25 降到 0.15。这不是调参，是把一个算错的数换成算对的数；**浅色的 0.3 同理反推**。两个常量各自对应自己那块底色上的 3:1 等值线，所以不能合并成一个。


### 9.3 品牌可辨认性实测（P1② 的机械半边，已收口）

目视之外，`scripts/check_brand_legibility.py` 把「能不能看见」变成数字：每个标记单独渲染在真实面板底色上，取**最亮像素**对底色的 WCAG 对比度，阈值 3.0:1（41 个品牌 × 2 主题 = 82 项检查）。

判定按**我们是否有权改这个颜色**分两类，阈值相同：

| 类别 | 品牌与实测 | 为什么结论不同 |
| --- | --- | --- |
| 官方色（`logo` 级） | salesforce 2.93、whatsapp 2.77（浅色）；amplitude 1.23（深色） | 官方矢量色随 `background-image` 烘焙，`color` 管不着。按 WCAG 1.4.11「标识不受对比度下限约束」记为**披露项**，不改色 |
| 我们自选色（`mono`/`neutral` 级） | 修复前 6 项失败，均为**整块字形 100% 低于线**：浅色 canva 2.1、hubspot 2.6、apollo 1.7、browser 2.8；深色 box 2.9、datadog 1.9。修复后 6 项全部 ≥3.0，最紧的两处是浅色 pagerduty 3.0、深色 email／mcp 3.5 | 掩膜 + `color`，颜色由本仓库决定 |

脚本按这个区分分层报告：官方色的低分进「披露」区、不影响退出码；自选色的低分进 stderr 并以非零退出码失败。**当前退出码 0**。

脚本另外报告每格的 `blk`（仍低于线的字形像素占比），但它**不参与判定**：判定取的是最亮的那个像素，等价于 WCAG 对「前景色声明值」的计算方式，而 `blk` 里的大头是抗锯齿边缘，属于渲染产物而非颜色声明。同一张表里两个数要一起看：自选色中 `max` 最低的浅色 pagerduty 仍有 29% 的像素在线下，深色 email 是 46%——都过关，也都谈不上宽裕，这正是把阈值钉成机械断言、而不是写成「尽量深」的原因。


#### 收口（2026-09-12）：6 项自选色失败归零

1. **亮度公式补上伽马线性化**（真 bug）。`isDarkMark` 与其 Python 镜像原先直接对 sRGB 分量加权，系统性高估深色：`box` 算得 0.332（实际 0.134）、`datadog` 算得 0.253（实际 0.072），两者因此拿不到深色补偿。修正后深色标记集合 7 → 11，且是**超集**（只增不减）：新增 box、datadog（自选色，裸图标在面板上 2.92 → 8.2、1.94 → 7.5）与 close、jira（官方色，见下）。
2. **补上镜像规则**。「深色标记遇上深色底」原有补偿，「浅色标记遇上浅色底」原先没有（全仓无 `data-light-mark`）。新增对称出口：`data-light-mark` + `html[data-theme="light"]` 下的同构 `color-mix(in srgb, var(--brand) 35%, var(--ink))`。裸图标在面板（白底）上：canva 2.15 → 8.5、hubspot 2.57 → 9.3、apollo 1.67 → 7.4、browser 2.77 → 9.6。

两个改动都不碰官方色的可见结果：浅色侧 `color` 对 `logo` 级是空操作（官方色烘焙在 `background-image` 里）；深色集合现在有 4 个 `logo` 级成员（close、confluence、jira、slack），其中 close/jira 是本次新进的，但对它们而言标记只是记账。上表的 3 项披露项因此逐字不变，全表 82 项检查中 79 项达标（修复前因 6 项自选色失败而退出码非零）。

#### 阈值不是拍的，是 3:1 等值线在**标记实际所处的底色**上的解

| 侧 | 底色 | 3:1 等值线 | 采用值 | 空档依据 |
| --- | --- | --- | --- | --- |
| 深 | `#1c1e22`（L=0.0129） | L < 0.1387 | `DARK_MARK_MAX = 0.15` | 该区间没有品牌：`box` 0.1335 与 `amplitude` 0.1512 之间任取阈值翻转的是同一批标记 |
| 浅 | `#ffffff`（L=1.0） | L > 0.300 | `LIGHT_MARK_MIN = 0.30` | 落在 `asana` 0.2987 与 `salesforce` 0.3087 之间 |

两个阈值两侧各写了一条机械断言（`ConnectorIcon.test.tsx`：`box`/`datadog` 必须为真、`amplitude` 必须为假；`apollo`/`canva` 为真、`asana` 为假），色值再调也不会把一个品牌悄悄挪到错误的补偿侧。

#### 底板的对称性是单向的

深色主题的浅色底板（`#eef0f3`）只给**深色标记**用，用 `:has(> .connector-icon[data-dark-mark])` 收口——因为浅色标记放上去反而更差：canva 在浅色底板上 1.88:1，而在现有的 12% 品牌色底板上是 6.30:1。浅色主题的混色规则**不排除**徽章：那里徽章底板本身就是 12% 品牌色叠在白底上（≈ 近白），与裸图标同一底色（canva 在徽章里 1.94:1，混色后 7.69:1）。两边都是量出来的，不是对称性推出来的。

#### 顺带修掉的两处

- `scripts/check_brand_legibility.py` 用的 Pillow `Image.getdata()` 已弃用，改为 `get_flattened_data()`。
- `.probe/` 此前只在文档 §9.1 里写着「已入 `.gitignore`」，实际未入；现已补上，工作区不再留下一次性证据的噪音。

---

## 10. 守卫 G10（W7）

实现为 `scripts/icon_guard.py`，**十条规则**，已接入 CI 的 `icon-guard` 作业（`npm ci` → `vite build` → 守卫带 `--dist`）。下表是实际口径，与本节初稿的差异见 9.2。

| 规则 | 判据 | 卡住的是哪种静默失败 |
| --- | --- | --- |
| G10.1 | 生产 `.ts/.tsx/.css` 出现 emoji／符号字形且不在 7.2 白名单 | `文件:行号 · 字形 · 建议替换` |
| G10.2 | 调用点／表里的**字面量**图标名必须在该出口的联合类型里 | 手误拼错名字——Tailwind 扫不到，图标直接空白 |
| G10.3 | 每个映射名都真的出现在构建产物 CSS 里（构建期、离线） | 映射表加了名但类没生成，本地看着对、打包后消失 |
| G10.4 | `Icon.tsx` 自身不画图形，且只用一个集合、一个字重 | 有人「临时」在出口里内联一个手绘 SVG，从此出口不再是单源 |
| G10.5 | 运行时不变量（渲染结果里不得出现 `<svg>`）仍接线 | 守卫自己被删掉或被改成恒真 |
| G10.6 | 前缀归属（仅 `Icon.tsx`／`BrandMark.tsx`／`AppMark.tsx`）、集合 ∈ {solar, logos, simple-icons}、无拼接类名 | 新增第四个出口；引入第四家集合；拼接类名 |
| G10.7 | 品牌表保持已发布、分级、完整 | 品牌被当场内联成 SVG；缺了级别依据；缺口被悄悄删掉 |
| G10.8 | 二进制图标族仍携带记号（几何量测，见 ADR D9 第 5 条） | 改了母版却没重新导出，`.png` 无人 diff |
| G10.9 | 品牌低对比补偿的整条链路仍在：两个判定函数与两个 `data-*` 标记、伽马线性化、两个 3:1 阈值、三条 CSS 规则与两处同构混色、单测覆盖、`check_brand_legibility.py` 与组件同式（见 ADR D9 第 6 条） | 有标记没规则（CSS 删了）／有规则没标记（判定函数改名或不再写入）——两种都只在一个主题上失效，代码评审看不出来 |
| G10.10 | 只有 `DRAWING_ALLOWED` 里逐条列名的文件可以产出 SVG 几何；名单中过期（不再画／文件已删）的条目同样报错 | 在 `Icon.tsx` 之外手绘一个图标，尤其是藏在文件名与图标无关的组件里（发送箭头、聊天插图）——G10.4 只看注册表内部，按文件名清点永远扫不到（见 ADR D9 第 7 条） |

范围与放行：

- **扫描**：`surfaces/gui/src`，跳过测试文件（G10.1）、注释、字符串常量里的文档示例。
- **白名单**：7.2 的排版标点（`→ ↑ ⌘`）。白名单是**唯一**的例外机制，改动必须在 ADR 0005 留痕。
- **零容忍**：与 i18n 的 G1–G7 同样口径——不放行「暂时」、不放行「下个版本修」。

---

## 落地记录（2026-09-12）

P0–P3 全部关闭。命令清单不在这里重复，见 9.1 与 9.3；下表只记**实得结果**，即收口时那份可复核的验收快照：

| 项 | 实得 |
| --- | --- |
| 构建、类型 | 通过 |
| 单测 | 261 通过 / 34 文件 |
| 守卫 G10.1–G10.10 | 全绿，退出 0 |
| 母版几何 | app icon IoU 0.967、tray IoU 1.000 |
| 品牌探测 | 41 项全部解析、0 缺失、0 超比例门 |
| 可辨认性 | 退出 0；82 项中 79 项双主题过 3.0:1，3 项为披露项 |
| 生产代码字形残留 | 仅白名单排版标点（见 7.2），无功能性字符 |

守卫条款本身也做了**违规试验**（改错色调、压扁标记、删家族成员、给托盘上色、删 `.ico`、删 StoreLogo 等），确认每条都会咬而不是恒真；其中 G10.9 试了 12 个接线断点 + 4 个文件删除 = 16 种破法，G10.10 试了 5 种（新建组件自带画、已收口文件又长回画、陈旧豁免项两种、为已删文件留豁免项），试验后均已还原。

### 收口时暴露的两个真问题

都不是「写错了」，而是「机制本身有盲区」——代码评审看不出来，所以都改成了机械断言：

1. **补偿只做了一半，且亮度公式漏了伽马线性化**（详见 9.3 末两条与 ADR D7 补充）。公式系统性高估深色亮度，恰好把 box／datadog 顶到阈值之上，于是它们拿不到补偿——两个 bug 叠在一起反而看上去「阈值不准」。修好后深色阈值从 `0.25` 降到 `0.15`（box raw 0.332→0.134、datadog 0.253→0.072），并由 G10.9 钉住链路。
2. **三处手绘图标漏在清点之外**：发送箭头在 `Composer.tsx`，Slack 插图的两个在 `SlackHowItWorks.tsx`。原因是清点按**文件名**找图标，而这三个文件名里都没有「icon」。已全部换为共享集合，并由 G10.10 改成按「哪里有画」反查——`DRAWING_ALLOWED` 只留三处有理由的例外（产品标记的字符串与渲染组件、生成型插画）。

两件事的教训一致：**别把可验证的东西写成注意事项**。注意事项会被下一轮的人情流程淡掉，断言不会。

---

## 11. 风险与回滚

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| **拼接类名导致图标消失** | 图标静默不渲染，构建不报错 | G10.5 守卫 + P0 验收④；`Icon.test.tsx` 断言每个映射值都是字面量且包含 `icon-[` |
| 官方字标被当图标用 | 20px 方框里被压成一条线 | 第 3.3 节比例表 + 15px 实尺目视验收 |
| 品牌记号染色错误 | 官方彩标记被 `currentColor` 吃掉变成单色 | `BrandMark` 默认不染色；单色兜底才用 `currentColor` |
| 图标尺寸与既有布局错位 | 行内对齐错乱 | 保留 `size` 默认 16 与 `width/height` 写入；不引入新的行高 |
| 集合包升级改名 | 图标批量失效 | 集合锁定版本；映射表集中在单文件，改一处即可 |
| 静态稿与实现漂移 | 稿子失去参考价值 | P2 同批复核静态稿 |
| 缺口被「看起来像」的手绘填上 | 回到改版前的状态 | G10.4 + ADR 0005 明确禁止；缺口必须走四级阶梯并登记 |

**回滚**：本次改动全部集中在图标来源，不涉及数据与接口。

- 单文件回滚：`Icon.tsx`、`brandIcons.tsx`、`registry.tsx` 三个文件互为独立单元，`git revert` 任一文件即可回到旧行为（旧文件的 42 个 SVG 完整保留在版本历史里）。
- 整体回滚：`git revert` 本方案的提交序列；`tailwind.config.js` 的插件一行删掉即恢复原状，无残留副作用。
- 构建接线是纯增量（新增 devDependency + 一行 plugin），删掉不影响其它功能。

---

## 12. 附录 · 可复跑命令

```bash
# 全仓库图标清点（含 ui-mocks / src-tauri）
python3 scripts/icon_inventory.py --out docs/assets/icon-inventory.md

# 只输出到终端
python3 scripts/icon_inventory.py

# 指向别的仓库
python3 scripts/icon_inventory.py --root /path/to/other/repo

# 给一个新连接器挑标（读已安装的集合，列出全部候选及其宽高比）
python3 scripts/brand_icon_probe.py --id slack
python3 scripts/brand_icon_probe.py --check     # 选定的字形有一个不存在就非零退出

# 品牌实尺对照表（P1 验收；15px 实尺 + 4× 放大，亮/暗两套）
python3 scripts/gen_brand_sheet.py --png        # → .probe/brandsheet-{light,dark}.html + .png
python3 scripts/check_brand_legibility.py       # 对同一批做逐位量测，不靠眼睛

# 空缺校验：确认映射表里每个 id 都真实存在
python3 scripts/icon_guard.py                   # G10.7 的第 3 条就是这件事
```

> 图系列全部落在根目录 `.probe/`（scratch，已入 `.gitignore`）。口径是**能重复跑、不靠看**的进 `scripts/`，一次性的中间稿用完即弃；P3 收尾时两个 `.probe/` 目录已清空，`scripts/` 里保留 `gen_brand_sheet.py` / `check_brand_legibility.py`。
> 注意：`.probe/` 里的数字只是证据的**来源**，最终的硬约束写在 `BrandMark.test.tsx` 里——测试直接读已安装的集合，比一次性脚本更结实。

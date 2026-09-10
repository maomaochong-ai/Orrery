# GitHub 仓库元信息文案（Orrery / 仪象台）

> 用途：新建 GitHub 仓库时直接复制。品牌依据见 [0003](/Users/zhugeyue/Desktop/project/bigdate/github-source-code/openworker/docs/adr/0003-brand-orrery-naming-and-brand-architecture.md)。
> 使用纪律（来自 0003 决定 6）：中文写「仪象台（Orrery）」，英文写 `Orrery`；**不要把中英文并列混排成 `Orrery 仪象台`**。

---

## 1. 仓库字段

| 字段 | 值 | 说明 |
| --- | --- | --- |
| Repository name | `orrery` | 0003 决定 6：代码命名空间统一 `orrery`，**不用** `yixiangtai` 拼音 |
| Description | 见下方第 2 节，选一版粘贴 | 上限 350 字符；仓库卡片与搜索结果约在 110–130 字符处截断，短版更保险 |
| Website | 待定（品牌清查通过后再挂） | 品牌 VI 与官网视觉已列为 0003「将来」项 |
| Topics | 见第 3 节 | |

---

## 2. 描述文案（Description）

### 2.1 中文·短版（推荐，约 60 字符，完整显示）

```
仪象台（Orrery）——企业级 BI 智能体：从你的数据源直接产出可投产、可版本管理的数据看板与大屏。
```

### 2.2 中文·备选（强调"交付物是代码"）

```
仪象台（Orrery）——企业级 BI 智能体。把数据源变成可投产的看板与大屏，交付物是可评审、可私有化部署的代码工程。
```

### 2.3 英文·短版（约 108 字符，完整显示）

```
Orrery — an enterprise BI agent that turns data sources into production-ready dashboards and wall displays.
```

### 2.4 英文·长版（贴 About 区或社交分享预览）

```
Orrery — an enterprise BI agent that turns your data sources into production-ready dashboards and video-wall displays as version-controlled code. Read-only by design, self-hosted, fully auditable.
```

### 2.5 极短版（适合侧边栏、导航、包管理器 summary）

```
仪象台（Orrery）——企业级 BI 智能体
```

---

## 3. Topics（仓库标签）

```
business-intelligence  data-visualization  dashboard  analytics  ai-agent  llm-agent  self-hosted  mcp  metrics  data-engineering
```

避坑：
- **不要用 `echarts` / `react` 等技术标签** —— 可视化技术选型尚未决定（0004「待决」第 1 条），打上即等于提前承诺，选型变更时要改。
- **不要用 `bi-tool`** —— 与本产品"智能体"的定位不符，容易让人以为是又一个报表工具。
- **不要用 `openworker`** —— 0003 决定 7：开源项目只在架构文档与许可声明中出现，不进入对外品牌表达。

---

## 4. README 首段（可直接用作仓库首页开头）

```markdown
# 仪象台 Orrery

> 把运行中的世界，搬进一台机器里，让它自己演给你看。

仪象台是一个**企业级 BI 智能体**：给它你的数据源，它产出可以直接投产的**数据看板与大屏**——
不是截图，不是 PPT，而是可进 Git、可评审、可私有化部署、可二次开发的代码工程。

每一位数字都能追回到工程内的一条查询与一次执行。

## 它做什么

- **取数与度量**：从你既有的数据库、数仓出发，澄清口径后再动手
- **看板交付**：组件化图表 + 自适应栅格布局，可嵌入既有系统
- **大屏交付**：固定基准分辨率、远距离可读的展示工程
- **只读边界**：对客户数据源只允许只读查询，写入与回写一律在权限层拒绝——不靠提示词自律

## 它不做什么

- 不写入、不回写、不做自助修数
- 不做云端渲染与托管（数据不出内网）
- 首期不做指标口径治理与定时推送调度（已在路线图中）
```

---

## 5. 若品牌清查失败时的替换文案（备用）

P0 品牌清查（商标第 9 / 42 类 + 域名 + 包名）是阻断项；未通过时按 0003「若改变主意」第 1 条就近替换。文案只需替换品牌名，句子结构不变：

| 替换为 | 中文·短版 | Repository name |
| --- | --- | --- |
| 步天 / SkyPacer（第一顺位） | `步天（SkyPacer）——企业级 BI 智能体：从你的数据源直接产出可投产、可版本管理的数据看板与大屏。` | `skypacer` |
| 观星台 / Starwatch（第二顺位） | `观星台（Starwatch）——企业级 BI 智能体：从你的数据源直接产出可投产、可版本管理的数据看板与大屏。` | `starwatch` |

> 提醒：`Orrery` 在海外已有一个同名软件产品（数学集合演示工具），域名与包名的实测结果决定是否走到这一栏。

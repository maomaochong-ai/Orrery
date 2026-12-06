<p align="center">
  <img src="docs/assets/brand/mark.svg" alt="Orrery 仪象台" width="96">
</p>

<h1 align="center">Orrery · 仪象台</h1>

<p align="center">
  面向数据工作的开源桌面 BI 智能体——本地优先、自带模型、由你掌控。
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/许可-MIT-blue" alt="MIT 许可"></a>
  <a href="SECURITY.md"><img src="https://img.shields.io/badge/安全-策略-0b7285" alt="安全策略"></a>
  <img src="https://img.shields.io/badge/平台-macOS%20%7C%20Windows-lightgrey" alt="macOS 与 Windows">
  <img src="https://img.shields.io/badge/Python-3.10%2B-3776ab" alt="Python 3.10+">
  <img src="https://img.shields.io/badge/Node-20%2B-339933" alt="Node 20+">
  <img src="https://img.shields.io/badge/状态-早期开发-orange" alt="早期开发">
</p>

<p align="center">
  <b>简体中文</b> ·
  <a href="#从源码运行">从源码运行</a> ·
  <a href="#可以用它做什么">可以用它做什么</a> ·
  <a href="#仓库结构">仓库结构</a> ·
  <a href="SECURITY.md">安全策略</a> ·
  <a href="#参与贡献">参与贡献</a>
</p>

---

Orrery 把模型、项目文件、本机工具和可复用能力放进同一个桌面工作区。它面向数据看板与大屏的交付工作，同时让每个数字都能追回到工程内的一条查询与一次执行。

它不只是聊天界面：Orrery 能读懂工作区、在可见的权限边界内调用工具、交付真实文件，并把整条执行轨迹留给你复核。给它你的数据源，它产出的是可进 Git、可评审、可私有化部署的数据看板与大屏——不是截图，不是 PPT，而是代码工程。

BI 的那一半——把问题变成看板或大屏代码工程的**交付流水线**——**仍在开发中，尚不存在**。今天你拿到的是下面描述的通用 coworker 引擎，做了 Orrery 的品牌化与配置。**这个仓库目前还不是一个 BI 产品。**

## 为什么选择 Orrery

| | 意味着什么 |
|---|---|
| **本地优先的工作区** | 会话、文件、连接器令牌与模型密钥都留在你选择的机器上，不注册账号也能用。 |
| **自带模型** | 通过 BYOK 连接受支持的 Provider、OpenAI 兼容端点或本地推理服务，随时切换。 |
| **真实工具与产物** | 文档、表格、报告、网页都作为文件落地，终端与本地文件也在同一条任务流里。 |
| **过程可复核** | 工具调用、计划、权限、进度、结果与恢复路径始终可见，审计轨迹随会话保存。 |
| **方法可复用** | 用技能、MCP、人格、记忆与自动化持续积累能力，不必每次从零说一遍。 |
| **对数据源只读** | 写入、DDL 与回写由权限层直接拒绝，不靠提示词自律。 |

## 从这里开始

| 我想… | 从这里开始 |
|---|---|
| 从源码跑起来 | 照[从源码运行](#从源码运行)的三步走，`.venv` 与 `surfaces/gui` 各自就位。 |
| 弄清权限与边界 | 读[治理与权限](#治理与权限)与[安全策略](SECURITY.md)。 |
| 接上自己的模型 | 看[隐私与数据边界](#隐私与数据边界)，Provider 清单与密钥去向都在那里。 |
| 让任务自己跑 | 从[自动化与定时任务](#自动化与定时任务)开始。 |
| 看我今天能做什么 | 读[可以用它做什么](#可以用它做什么)。 |
| 参与代码开发 | 读[仓库结构](#仓库结构)与[参与贡献](#参与贡献)。 |

### 从源码运行

需要 **Python 3.10+**、**Node 20+**，以及（运行桌面外壳时）通过 [rustup](https://rustup.rs/) 装的 Rust 工具链。

```bash
git clone https://github.com/maomaochong-ai/Orrery.git
cd Orrery

# 1. 一次性引导 —— 在 .venv 建 Python 虚拟环境
#    （Windows 请在 Git Bash 或 WSL 里跑）
bash packaging/setup_dev_env.sh

# 2. 启动本地智能体服务器
.venv/bin/openworker-server --cwd ~/some/project --port 8765
#    （Windows：.venv\Scripts\openworker-server.exe）

# 3. 另开一个终端启动 UI
cd surfaces/gui
npm install
npm run dev        # 浏览器 UI，跑在 Vite 开发端口（1420）
```

独立启动的服务器会把每次启动的令牌写到 `<state-dir>/sidecar-8765.token`，Vite 启动时读这个仅本用户可读的文件；两者要用同一个状态目录。直接调 API 时，把它的值放在 `X-OpenWorker-Token` 头里。桌面应用改用内存中的启动令牌，从不落盘。想跑完整桌面应用而不是浏览器 UI，把第 3 步换成 `npm run tauri dev`（在 `surfaces/gui/` 下执行）：Tauri 外壳自己启动窗口并托管服务器进程。

> **关于上面这些名字：** 引擎内部——Python 包 `coworker/`、`openworker-server` 命令、`X-OpenWorker-Token` 头、状态目录——刻意保留原有标识符。改名对既有安装与集成是破坏性变更，而品牌不该住进引擎标识符里。

## 可以用它做什么

- **在项目与会话里工作。** 任务历史、文件、上下文、产物与执行详情放在一起，随时回到上一次的现场。
- **用本机与外部工具。** 运行命令、读写文件、连接 MCP 服务，敏感操作逐次征求同意。
- **处理专业产物。** 生成与预览报告、表格、网页，读取 PDF 附件，语音输入转文字。
- **放大已经跑通的流程。** 同一套做法交给自动化按天、按小时执行，结果带着完整记录回到应用里。
- **复用组织知识。** 把人格、技能、记忆沉淀下来，下次直接开工。
- **把判断交给可信的审查。** 自动批准模式下由评审模型放行例行动作，其余升级给人。

一句话：你告诉它想要的结果，它交付成品，而不是一份 to-do 清单。

## 连接器与工具

25+ 集成开箱可用：GitHub、Slack、Jira、Notion、Linear、HubSpot、Outlook、monday.com、Gmail 与 Google 日历，加上终端与本地文件。连接器可以手工填凭据或 API key，不需要登录账号。

- **逐工具授权。** 每个连接器工具单独开关，权限在你手里。
- **消息回到会话里。** 连接器收发的消息以卡片形式落在对话中，不用跳去另一个窗口。
- **OAuth 也能走。** 需要 OAuth 的连接器由一个小服务中转握手，凭据仍存在本机。
- **不确定就升级。** 写操作、发送与外发请求默认走审批。

凭据按连接器分别保存；任何 [MCP](https://modelcontextprotocol.io/) 服务可以按同一套权限规则接入。

### 连接器目录

连接器目录在 `coworker/connectors/`，每个连接器声明自己的凭据字段、工具与权限需求。

- **按既有接口实现。** 新增一个连接器只需实现目录约定的入口，不必改引擎。
- **工具与权限一起声明。** 连接器自带工具的权限档位，安装时即可见。
- **失败可定位。** 登录失败、令牌过期、作用域不足都会在界面里报出具体原因。
- **目录也是文档。** 读代码就知道有哪些集成、各要什么凭据。

## 终端与本地文件

智能体的命令与文件操作都发生在你指定的项目目录里，工作区是唯一入口。

- **终端就是终端。** 常见的只读命令可以在配置里加白名单，噪声大的重复审批不再打断你。
- **写文件仍然要问。** 默认模式下写文件、替换内容、打补丁都先出审批卡，卡上写明改哪个路径。
- **越界即停。** 往项目根之外写、碰 `.git/hooks`、改设置文件属于硬底线，任何模式都升级给人确认。
- **只读模式随时可用。** `discuss` 模式完全不写盘，适合先看清楚再动手。

命令与文件操作都在本机执行，没有远端沙箱；权限层管的是范围与后果，不是隔离。

## 人格与记忆

人格把某一类工作需要的工具、工作方式与 check-in 事先装好；记忆把跨会话的事实沉淀下来。

- **人格带上下文开工。** 选中一个人格就带上它要用的工具与风格，不必每次重述。
- **人格是仓库里的文件。** 定义在 `coworker/personas/`，改一份文本就改掉行为，能评审也能进版本控制。
- **不绑死单一模型。** 人格与模型解耦，换 Provider 不影响工作方式。
- **记忆可查可改。** 记下来的事实在设置里列出，可以逐条删除或修正。
- **范围可收窄。** 人格只在它声明的范围内取用工具，超出的请求会回到你这里。

人格与记忆都是本地数据，不随会话导出，也不上传。

### 人格定义

人格是 Markdown 加 YAML frontmatter：名字、描述、允许使用的工具、附带的技能。

- **一份文件一个入口。** 新增人格不需要注册，落在目录里就能被选中。
- **工具清单即权限边界。** 人格拿不到清单外的工具，不是靠提示词自律。
- **可带自己的技能。** 技能随人格一起加载，方法跟着工作走。

### 记忆

- **跨会话留存。** 记下的事实随项目走，下次打开还在。
- **逐条可见。** 列表里能看到记了什么、何时记的，随时删改。
- **不自动外发。** 记忆只存在本机状态目录里。

## 自动化与定时任务

一个任务在普通会话里跑通之后，可以让它按时反复执行。

**自动化：一个任务，按时执行**

- **时间随你定。** 支持 cron 表达式与命名时区，只执行一次或按分钟、小时、天、周重复。
- **每次带完整记录。** 每次运行的 transcript 落在应用里，历史里能看到成功、失败与跳过。
- **可接着上次聊。** 每次新建会话或续在同一会话里，上下文由你选。
- **错过的执行会记录。** 记下来但不补跑，不会在你不知情时补一堆历史任务。

**无人值守：不自我批准**

- **审批停在收件箱。** 运行中遇到需要人点头的动作会停下，等你回答后继续。
- **回答即恢复。** 收件箱里的答复把挂起的工具调用接着跑完，不用重来。
- **没有静默放行。** 没有任何模式能让无人值守的运行自己批准写操作。

自动化在本机执行，需要应用开着、机器没有睡眠。深入说明见[治理与权限](#治理与权限)。

## MCP 与扩展

扩展不止一条路：技能教方法，MCP 接工具，人格带上下文，自动化负责重复执行。

- **技能是文本。** 一套可复用的方法写成 Markdown 交给智能体，不需要写代码。
- **MCP 是协议。** 外部工具与数据按标准协议接入，stdio 与 streamable-http 都支持，与内置连接器共用同一套权限。
- **人格是组合。** 把工具、技能与工作方式打成一个可选的入口。
- **连接器可以自己加。** 实现目录约定的入口，就能与内置集成并列出现。

四种扩展走同一套权限与审计：没有哪种扩展能绕开审批层。

## 治理与权限

治理是架构，不是插件——智能体无法自己授予新权限，任何提示词也说服不了它越过闸门。

| 权限模式 | 行为 |
|---|---|
| `discuss` | 只读对话：不写盘、不进入计划执行。 |
| `plan` | 只读 + 计划契约：先探索、出计划，再执行。 |
| `interactive` | 默认。每个有后果的动作先出审批卡。 |
| `custom` | 交互式，但配置里 `auto_allow` 的工具自动放行。 |
| `auto-approve` | 评审模型先判断：例行动作放行，其余仍升级给人；连续被拒触发熔断。 |

`bypass-approvals` 提供全量访问，但硬底线依然成立：设置文件、项目根之外的写入、`.git/hooks` 在任何模式下都要人确认。

### 审批与白名单

一次性批准可以沉淀为长期规则，再进一步进入配置白名单——每一步都显式、可见、可撤销。

```toml
# ~/.config/coworker/config.toml 或 <project>/.coworker/config.toml
mode = "custom"                 # plan | interactive | auto | custom

# 前缀匹配即放行，不弹审批
allowed_commands = ["ls", "cat", "grep", "git status", "git diff"]

# custom 模式下自动放行的工具；其余仍然要问
auto_allow = ["write_file", "replace_in_file", "apply_patch"]
```

每次工具调用连同审批来源——自动批准、用户批准、被拒绝——以及评审给出的理由一起记录，并与会话一起持久化。评审结论是判断，不是保证：底线与审计轨迹才是兜底。

## 隐私与数据边界

Orrery 是本地优先的。智能体循环、会话、连接器令牌与模型密钥都活在你的机器上，存在应用的本地密钥存储里。

模型访问权是你的：选一个 Provider，贴你的 key，随时切换。开箱即支持 **OpenAI · Anthropic · Google Gemini · BytePlus Ark · 火山引擎 Ark Agent Plan · Inkling (Thinking Machines) · GLM (Z.ai) · DeepSeek · Kimi (Moonshot) · Qwen · MiniMax · Mistral · Grok (xAI)**，以及经 **Together** 与 **Fireworks** 提供的开源权重模型和经 **Ollama** 完全本地运行的模型。精选清单标注了我们验证过可用于工具调用的模型；填任意模型串也能跑，风险自负。

本地优先不等于没有网络流量。模型 Provider、连接器、MCP 服务、自动化与外发请求各自形成数据边界。请对照：

- [安全策略](SECURITY.md)：漏洞报告渠道与安全承诺
- [配置示例](docs/config.example.toml)：状态目录、工作区配置与权限白名单
- [许可](LICENSE)：MIT 全文与原始版权声明
- [从源码运行](#从源码运行)：令牌写在哪里、怎么传给 API

## 仓库结构

这套代码建在 [OpenWorker](https://github.com/andrewyng/openworker)（MIT，Copyright © 2024 Andrew Ng）之上：上游已经给出完整的本地优先智能体引擎——工具与技能、人格、连接器、MCP、权限闸门、审计轨迹、定时自动化——开箱即可运行；Orrery 在此之上换掉品牌与打包、重写文档，并把产品方向对准数据与 BI。下表就是这个引擎落地后的目录。

| 目录 | 职责 |
|---|---|
| [`coworker/`](coworker) | Python 后端——智能体引擎、模型 Provider、连接器、MCP 客户端、记忆、自动化 |
| [`surfaces/gui/`](surfaces/gui) | 桌面应用——React UI + 托管服务器的 Tauri 外壳 |
| [`stt/`](stt) | 语音输入用的语音转文字边车（Rust） |
| [`packaging/`](packaging) | 安装包构建（macOS DMG、Windows）、自动更新清单、开发引导脚本 |
| [`docs/`](docs) | 架构笔记与配置示例 |
| [`tests/`](tests) | 后端测试套件 |

依赖方向单一：UI 通过本地 HTTP/WS 与服务器通信，服务器持有引擎与工具执行权，没有任何一方能绕过权限层。

## 参与贡献

```bash
.venv/bin/pytest                 # 后端测试
cd surfaces/gui && npm test      # GUI 单元测试
cd surfaces/gui && npm run e2e   # 封闭式端到端
```

桌面安装包用 `packaging/build_dmg.sh` / `packaging/build_windows.ps1` 构建。贡献与缺陷报告都欢迎——在本仓库提 issue 或 pull request；若引擎层面的缺陷同样影响上游，提到上游能触达更多维护者。任何 PR 请附上"坏在哪里"与"现在怎么修好"的截图。

## 文档

- [安全策略](SECURITY.md)：报告渠道与安全承诺
- [配置示例](docs/config.example.toml)：可直接复制的全局/工作区配置
- [治理与权限](#治理与权限)：五种权限模式与白名单写法
- [自动化与定时任务](#自动化与定时任务)：无人值守时的升级路径
- [仓库结构](#仓库结构)：每个目录负责什么
- [从源码运行](#从源码运行)：环境准备与令牌传递
- [许可](LICENSE)：MIT 全文，末尾列出产品标记图形的第三方例外与出处
- [参与贡献](#参与贡献)：测试与构建命令

## 加入社群

目前没有官方 QQ 群或微信群，讨论统一在仓库里进行：

| 渠道 | 用途 |
|---|---|
| [GitHub Issues](https://github.com/maomaochong-ai/Orrery/issues) | 缺陷报告、功能请求、使用问题 |
| [SECURITY.md](SECURITY.md) | 安全漏洞，私下报告，不要发公开 issue |

需要可检索的长讨论也放 Issues；漏洞请走安全策略里写的渠道。

## 致谢与许可

**特别致谢 [OpenWorker](https://github.com/andrewyng/openworker)。** Orrery 是它的衍生项目：本地优先的智能体引擎、工具、连接器、权限闸门、审计轨迹与自动化都源自该项目，在此之上完成了品牌化、本地化与产品方向的调整。原始版权声明与 MIT 许可条款一并保留。

Orrery 同时也建立在更广泛的开源生态之上，包括 [aisuite](https://github.com/andrewyng/aisuite)——统一的 chat-completions API 与带工具、工具集、MCP 支持的智能体层——以及 Tauri、React、FastAPI 与 [MCP](https://modelcontextprotocol.io/)。OpenWorker 最初在 aisuite 仓库里开发，后来搬去自己的家；感谢两个项目的贡献者。

引擎行为尚未与上游分叉——引擎里出的问题多半是继承来的，查上游往往最有效。

产品标记采用 Google Material Symbols 的 `orbit-rounded` 图形（Apache-2.0）；来源、改动范围与许可指向都记在根目录 [LICENSE](LICENSE) 的第三方组件一节，仓库内不另存许可副本。

本项目采用 [MIT](LICENSE) 许可。唯一的第三方例外是产品标记所用的 Apache-2.0 图形——正文按规范 URL 引用，不另存副本——例外与出处一并写在根目录 [LICENSE](LICENSE) 里。

## 贡献者

感谢每一位为 Orrery 做出贡献的人。想加入的话，从[参与贡献](#参与贡献)开始。

<a href="https://github.com/maomaochong-ai/Orrery/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=maomaochong-ai/Orrery" alt="Orrery 贡献者">
</a>

## Star 趋势

<a href="https://www.star-history.com/?repos=maomaochong-ai%2FOrrery&type=date&legend=top-left">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=maomaochong-ai/Orrery&type=date&theme=dark&legend=top-left" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=maomaochong-ai/Orrery&type=date&legend=top-left" />
   <img alt="Star History Chart" src="https://api.star-history.com/chart?repos=maomaochong-ai/Orrery&type=date&legend=top-left" />
 </picture>
</a>

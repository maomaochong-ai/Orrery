<h1 align="center">Orrery</h1>

<p align="center"><strong>仪象台</strong> · enterprise BI agent</p>

> 把运行中的世界，搬进一台机器里，让它自己演给你看。

Orrery（仪象台）是一个**企业级 BI 智能体**：给它你的数据源，它产出可以直接投产的
**数据看板与大屏**——不是截图，不是 PPT，而是可进 Git、可评审、可私有化部署、可二次开发的
代码工程。每一位数字都能追回到工程内的一条查询与一次执行。

---

## Status

Early — read this before you evaluate the product.

This repository is a **fork of [OpenWorker](https://github.com/andrewyng/openworker)** (MIT,
Copyright © 2024 Andrew Ng), which provides a mature local-first agent engine: tools, skills,
personas, connectors, MCP, permission gates, audit trail and scheduled automations. That engine
is real and works today.

The BI-specific half — the **deliverable pipeline** that turns questions into a dashboard or
video-wall code project — is **under active development and does not exist yet**. Today you get
the general coworker engine described below, branded and configured as the foundation of Orrery.
This repository is not yet a BI product.

The decision records state what is being built and what is deliberately out of scope:

| Record | Subject |
|---|---|
| [docs/adr/0003](docs/adr/0003-brand-orrery-naming-and-brand-architecture.md) | Brand, naming, and product lines |
| [docs/adr/0004](docs/adr/0004-enterprise-bi-agent-scope-and-deliverables.md) | Scope, deliverables, and the read-only boundary |
| [docs/brand](docs/brand) | Repository metadata and the branding migration record |

## Where this is going

First release is deliberately narrow: **from your data sources to a dashboard or wall display,
as a version-controlled code project.** No metric-governance registry, no scheduled refresh
or alerting, and no third-party BI platform adapter — those are sequenced later in
[0004](docs/adr/0004-enterprise-bi-agent-scope-and-deliverables.md).

Two boundaries are permanent, not phased:

- **Read-only against your data sources.** Writes, DDL and write-back are refused at the
  permission layer, not by prompt discipline. There is no self-service data editing.
- **Nothing leaves your network.** No cloud rendering, no hosted dashboards.

## What it does today

The engine this is built on is a general-purpose, local-first AI coworker:

- **Produce real deliverables** — documents, spreadsheets, reports, and web pages land as files you can open and share.
- **Use your everyday tools** — 25+ integrations including GitHub, Slack, Jira, Notion, Linear, HubSpot, Outlook, monday.com, Gmail, and Google Calendar, plus your **terminal and local files**. Any tool reachable over [MCP](https://modelcontextprotocol.io/) plugs in too, with per-tool control.
- **Specialist coworkers** — personas that arrive with the tools, working style, and check-ins for one job already set up. *(This fork is being pointed at data and BI work; the personas that ship here today were authored for the upstream project.)*
- **Run on a schedule** — automations for recurring work: a morning brief, a weekly report, a standing watch over a channel. Runs land in the app with full transcripts.
- **Ask before acting** — writes, sends, and shell commands are approval-gated, with an optional auto-approve mode that still escalates anything uncertain — see [Governed by design](#governed-by-design).

## How it works

1. Tell Orrery the outcome you want — a question about the numbers, a dashboard someone keeps rebuilding by hand, a wall display that has gone stale.
2. It breaks the task into steps and works across your data sources, files, and connected apps.
3. Before anything consequential — running a query against production, writing a file, sending a message — it checks in and you approve or redirect.
4. You get the finished deliverable, not a to-do list.

Under the hood:

```text
┌────────────────────────────────────────────────┐
│              Orrery desktop app                │  native shell + GUI
├────────────────────────────────────────────────┤
│           local agent server (Python)          │  engine · tools · connectors - built on aisuite
├───────────────┬────────────────┬───────────────┤
│  your files   │   your tools   │  your model   │  everything runs with your keys,
│  & terminal   │ 25+ connectors │  any provider │  on your machine
└───────────────┴────────────────┴───────────────┘
```

## Governed by design

Governance is the architecture, not a plugin — the agent can't grant itself new permissions, and no prompt can talk it past a gate. Three tiers, all in this repo:

1. **Hard floors.** A set of dangerous and irreversible operations is human-only, always. No mode — including full auto-approve — lowers these floors; they always escalate to you.
2. **A ladder of earned autonomy.** Actions are approval-gated by default. One-off approvals can graduate into standing rules, then into config allowlists — each step explicit, visible, and revocable. In auto-approve mode a reviewer model lets routine actions through and escalates anything it isn't sure about to you; repeated denials trip a circuit breaker that pauses the reviewer and hands control back. Reviewer verdicts are judgments, not guarantees — the floors and the audit trail are what backstop them.
3. **An audit trail that answers "who did this, and why?"** Every tool call is recorded with its approval provenance — auto-approved, user-approved, or denied, with the reviewer's reasoning attached — and persisted with the conversation.

Unattended runs never self-approve: their asks park in an inbox until a human answers. Found a vulnerability? See [SECURITY.md](SECURITY.md).

## Bring your own model

Model access is yours: pick a provider, paste your key, switch anytime. Supported out of the box:

**OpenAI · Anthropic · Google Gemini · BytePlus Ark · Volcengine Ark Agent Plan · Inkling (Thinking Machines) · GLM (Z.ai) · DeepSeek · Kimi (Moonshot) · Qwen · MiniMax · Mistral · Grok (xAI)** — plus open-weight models via **Together** and **Fireworks**, and fully local models via **Ollama**.

A curated model list marks what we've verified for tool-calling work. Adding any model string works at your own risk.

## Privacy

Orrery is local-first. Everything lives on your machine: the agent loop, your conversations, connector tokens, and model keys — all in the app's local secret store. The only cloud piece is a small service that brokers OAuth handshakes for connectors. You can always use the App without signing in — use the connectors via manually-created credentials/API keys.

## Run from source

Prerequisites: Python 3.10+, Node 20+, and (for the desktop shell) the Rust toolchain via [rustup](https://rustup.rs/).

```shell
git clone <your-fork-url>
cd orrery

# 1. One-time bootstrap - creates the Python venv at .venv
#    (on Windows, run from Git Bash or WSL)
bash packaging/setup_dev_env.sh

# 2. Start the local agent server
.venv/bin/openworker-server --cwd ~/some/project --port 8765
#    (Windows: .venv\Scripts\openworker-server.exe)

# 3. In a second terminal, start the UI
cd surfaces/gui
npm install
npm run dev        # browser UI on the Vite dev port
```

The standalone server creates a per-launch token at
`<state-dir>/sidecar-8765.token`; Vite reads that user-only file when it starts.
For direct API calls, send its value in the `X-OpenWorker-Token` header. The
desktop app uses an in-memory launch token instead and never writes it to disk.

> **On the names above:** the engine's internals — the Python package `coworker/`, the
> `openworker-server` console script, the `X-OpenWorker-Token` header, the state directory —
> keep their original identifiers on purpose. Renaming them is a breaking change for existing
> installs and integrations, and the brand is not supposed to live in engine identifiers.
> See [docs/adr/0003](docs/adr/0003-brand-orrery-naming-and-brand-architecture.md), decision 3.

To run the full desktop app instead of the browser UI, replace step 3 with `npm run tauri dev` (from `surfaces/gui/`) — the Tauri shell launches the window and supervises the server itself.

Tests: `.venv/bin/pytest` (server), `npm test` and `npm run e2e` in `surfaces/gui` (GUI unit + hermetic end-to-end). Desktop bundles are built with `packaging/build_dmg.sh` / `packaging/build_windows.ps1`.

## Repository layout

| Directory | What's in it |
|---|---|
| `coworker/` | Python backend — agent engine, model providers, connectors, MCP client, memory, automations |
| `surfaces/gui/` | Desktop app — React UI + Tauri shell that supervises the server |
| `stt/` | Speech-to-text sidecar (Rust) for voice input |
| `packaging/` | Installer builds (macOS DMG, Windows), auto-update manifest, dev bootstrap |
| `docs/adr/` | Architecture and brand decision records |
| `docs/brand/` | Brand copy, repository metadata, migration record |
| `docs/implementation-plans/` | Implementation plans for work in flight |
| `tests/` | Backend test suite |

## Attribution and license

MIT — see [LICENSE](LICENSE). The original copyright notice is preserved.

This is a derivative work of [OpenWorker](https://github.com/andrewyng/openworker) by Andrew Ng,
licensed MIT. The engine is in turn built on [**aisuite**](https://github.com/andrewyng/aisuite),
which provides the unified chat-completions API and the agents layer with tools, toolkits, and
MCP support. OpenWorker was originally developed inside the aisuite repository before moving to
its own home; thanks to both projects' contributors.

This fork changes branding, packaging, documentation and product direction. It has not yet
diverged in engine behaviour — anything wrong with the engine is most likely inherited, and
upstream is often the best place to check.

## Contributing

Contributions and bug reports are welcome — open an issue or a pull request in **this**
repository. For engine-level defects that also affect upstream, opening it there reaches a
larger set of maintainers.

For any PR, please attach screenshots of what was broken and how it is fixed now.

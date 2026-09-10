# Implementation Plans — OpenWorker i18n (zh-primary)

本目录存放按开发主题模块划分的实现方案，决策依据见
[ADR 0001](/Users/zhugeyue/Desktop/project/bigdate/github-source-code/openworker/docs/adr/0001-i18n-zh-primary-shell-owned-language.md)。

模块划分与文档对应：

| 模块 | 方案文档 | 落地范围 | 状态 |
| --- | --- | --- | --- |
| Shell（Tauri/Rust 外壳） | [shell-language-sovereignty-and-tray-copy.md](./shell-language-sovereignty-and-tray-copy.md) | desktop.json 语言 SoT、Rust 原生文案键表、托盘按语言构建/重建、语言命令 | 已实施 |
| Renderer（React GUI） | [renderer-language-initialization-and-switching.md](./renderer-language-initialization-and-switching.md) | 首帧语言经 IPC 解析、默认中文、设置页两态收敛、旧 localStorage 一次性迁移 | 已实施 |

实施顺序：先 Shell（语言 SoT 落盘），后 Renderer（消费 SoT）。

## 通用验证命令

- Rust 单元测试：`cd surfaces/gui/src-tauri && cargo test`
- GUI 测试与类型检查：`cd surfaces/gui && npm test && npx tsc --noEmit`
- 手动验收清单见各方案文档末尾。

## 回滚

- Shell 侧改动集中在 `src-tauri/src/lib.rs` 的偏好读写与托盘构建、新增 `src-tauri/src/shell_i18n.rs`；Render
  侧改动集中在 `src/i18n.ts`、`src/tauri.ts`、`src/components/SettingsView.tsx` 与两个 locale 文件。
  任一模块可单独回退：Shell 回退后 Renderer 的 `get_language` 返回 null、自动回到默认 zh，不报错。

# 实现方案 · Shell 模块：语言偏好 SoT 与托盘原生文案本地化

> 主题模块：`shell`（Tauri v2 / Rust，`surfaces/gui/src-tauri`）
> 依据：ADR 0001 决定 3 / 4 / 5 / 7 与落地清单 P0。
> 状态：已实施（2026-09-09）

## 目标

1. `desktop.json` 成为语言偏好的唯一事实来源（SoT），字段 `lang` ∈ {`en`, `zh`}，缺省即"未显式选择"，生效语言回退默认 `zh`。
2. 托盘菜单 3 项文案（Open OpenWorker / Settings / Quit）按生效语言构建；运行时切换语言后即时重建，不重启生效。
3. 既有 `keep_awake` 字段与新增 `lang` 字段共存：偏好文件读写从"整文件覆写"升级为"读-改-合并写"。
4. 新增 Shell 侧单元测试：语言规范化、键表中英对称、偏好文件合并。

## 改动文件

| 文件 | 动作 | 内容 |
| --- | --- | --- |
| `src-tauri/src/shell_i18n.rs` | 新增 | 语言常量、规范化、原生文案键表 + 单元测试 |
| `src-tauri/src/lib.rs` | 修改 | `mod shell_i18n;`；偏好读写改造为合并式；`tray_menu()`/重建辅助；`get_language`/`set_language` 命令；托盘 id `main-tray` 与初始化语言；命令注册 |

## 设计

### shell_i18n.rs（新增模块）

```rust
pub const LANGS: &[&str] = &["en", "zh"];   // 须与 renderer SUPPORTED_LANGS 保持同步
pub const DEFAULT_LANG: &str = "zh";        // 中文为主，产品默认

pub fn is_supported(lang: &str) -> bool
pub fn normalize(lang: &str) -> &'static str   // 不支持的输入回退 DEFAULT_LANG

pub enum CopyKey { TrayOpen, TraySettings, TrayQuit }   // 托盘 3 项
pub fn label(lang: &str, key: CopyKey) -> &'static str
```

文案表（产品名 OpenWorker 为品牌名，不译）：

| CopyKey | en | zh |
| --- | --- | --- |
| TrayOpen | Open OpenWorker | 打开 OpenWorker |
| TraySettings | Settings | 设置 |
| TrayQuit | Quit | 退出 |

测试：`zh`/`en` 对全部 CopyKey 均有非空文案（键集对称）；`normalize` 对 `en`/`zh` 原样返回、非法值回退默认；`DEFAULT_LANG` 受支持。

### lib.rs 偏好读写（合并式）

```rust
fn read_prefs() -> serde_json::Value            // 读整文件，缺省 {}
fn write_prefs(v: &serde_json::Value)           // 建目录 + 整文件写
fn read_keep_awake_pref() -> bool               // read_prefs().keep_awake ?? false
fn write_keep_awake_pref(enabled: bool)         // 读-改-合并写（保留 lang）
fn read_lang_pref() -> Option<String>           // Some(显式合法选择) / None(未选择)
fn write_lang_pref(lang: &str)                  // 读-改-合并写（保留 keep_awake）
```

`get_language` 返回 `Option<String>`：`None` 表示用户从未显式选择（此时产品默认 zh 生效），
Renderer 借此区分"需一次性迁移旧 localStorage 选择"与"直接取默认"两种情形。

### 托盘构建与重建

- 构建辅助 `tray_menu(app: &AppHandle, lang: &str) -> tauri::Result<Menu>`：
  `MenuItem::with_id(app, "open"|"settings"|"quit", shell_i18n::label(...), ...)`。
- 初始化：setup 中读取 `read_lang_pref().unwrap_or(DEFAULT_LANG)` → 用该语言构建菜单；
  `TrayIconBuilder` 增加 `.id("main-tray")`（重建时定位用）。
- 重建辅助 `set_tray_language(app: &AppHandle, lang: &str)`：
  `app.tray_by_id("main-tray")` → `tray.set_menu(Some(menu))`。菜单项 id 不变，事件处理器在
  TrayIcon 上、不随菜单替换丢失。
- `set_language` 为同步命令（Tauri 同步命令在主线程执行，托盘 API 安全）。

### 命令（加入 generate_handler!）

```rust
#[tauri::command] fn get_language() -> Option<String>            // read_lang_pref()
#[tauri::command] fn set_language(app: AppHandle, lang: String)  // normalize → 落盘 → set_tray_language
```

## 测试

新增：
- `shell_i18n.rs`：语言规范化、键表对称、默认值受支持。
- `lib.rs` `#[cfg(test)]`：`keep_awake` 与 `lang` 合并往返——先写 keep_awake、再写 lang，断言文件中
  两字段共存且值正确（经 `COWORKER_STATE_DIR` 指向临时目录，测试后清理）。

命令：`cd surfaces/gui/src-tauri && cargo test`

## 手动验收

1. macOS/Windows 启动：托盘菜单显示"打开 OpenWorker / 设置 / 退出"（默认中文，新装/未选择语言时）。
2. 关闭窗口到托盘后重开：语言仍为设置值。
3. `desktop.json` 无 `lang` 字段时删除并重启 → 回默认中文，`keep_awake` 不被覆写丢失。

## 风险与回滚

- 同步命令线程：若未来 `set_language` 改为 async，需改用 `app.dispatch`/主线程调度访问托盘。
- `desktop.json` 手工编辑成非法 JSON → `read_prefs` 回退 `{}`，等价于出厂态，不崩溃。
- 回滚：删除 `shell_i18n.rs` 引用与命令注册即可，Renderer 侧取不到语言时回默认 zh。

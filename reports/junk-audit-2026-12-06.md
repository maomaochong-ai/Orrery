# 垃圾文件审计 — 2026-12-06

扫描范围：整个 `Orrery/` 工作树（含被 `.gitignore` 忽略的运行产物），排除 `.git` 内部对象。
判定口径：**能被工具从仓库内容重新生成** = 可删；**测试或构建真的读它** = 保留；
**只是没人再引用** = 一次性残留，可删但先看是否当方法留档。

## 1. 可安全删除：运行产物与缓存（约 8.3 MB）

| 对象 | 体积 | 证据 | 判定 |
|---|---|---|---|
| `__pycache__`（19 个目录） | 7.8 MB | Python 字节码，`pytest`/`import` 自动重建 | 可删 |
| `.pytest_cache/` | 168 KB | pytest 的 lastfailed/nodeids 缓存 | 可删 |
| `coworker.egg-info/` | 32 KB | `pip install -e .` 元数据，重装即重建 | 可删 |
| `build/app-icon.png` | 44 KB | 本轮 `gen_brand_assets.py --png 1024` 的中间产物，源在 `mark.ts` | 可删 |
| `.dev-state/` | 224 KB | 开发壳的隔离状态库（coworker.db/chat.db/…），无进程占用 | 可删（重开 dev 会重建） |

```bash
# 一次性清掉上面五类（不含 .venv / node_modules）
find . -name __pycache__ -type d -not -path './.venv/*' -not -path '*/node_modules/*' -prune -exec rm -rf {} +
rm -rf .pytest_cache coworker.egg-info build .dev-state
```

## 2. 可安全删除：一次性脚本（约 4 KB）

| 对象 | 证据 | 判定 |
|---|---|---|
| `scripts/_corpus_stats.py` | 自述 "One-off corpus coverage stats … (not shipped)"；全仓零引用（脚本名不出现在任何 md/yml/py 中） | 可删 |

```bash
git rm scripts/_corpus_stats.py
```

同目录另外两个「无外部引用」的脚本**不建议删**：`scripts/brand_icon_probe.py` 与
`scripts/gen_brand_sheet.py` 是 ADR 0005 的方法工具（用已安装的 `@iconify-json` 集合解析品牌字形 /
出实物尺寸对照表），删了以后复核那批品牌图标就没有可复跑的手工步骤。
若倾向「仓库只留被 CI 调用的脚本」，则整组三个一起删，并在 ADR 0005 记一笔。

## 3. 需要修，不是删：文档里指向旧检出的绝对路径（8 处）

`docs/adr/0002-i18n-zero-blindspot-guards.md`（7 处）与 `0004-…md`（1 处）的链接写成了
`<旧检出根>/…/github-source-code/openworker/…` —— 上一台机器 / 上一个
目录的绝对路径，现在是死链，同时把本地路径结构泄漏进仓库。

```bash
# 把旧的绝对前缀换成仓库相对路径（只改链接目标，不改结论）
perl -pi -e 's#<旧检出根>/github-source-code/openworker/##g' \
  docs/adr/0002-i18n-zero-blindspot-guards.md docs/adr/0004-enterprise-bi-agent-scope-and-deliverables.md
```

`coworker/personas/builtin/*/manifest.md` 里的 `(board:)` 不是死链，是应用自己的协议，保留。

## 4. 需要决定：删除后留下的失效提及

| 提及 | 位置 | 现状 |
|---|---|---|
| `docs/assets/icon-inventory.md`、`icon-inventory-baseline.md` | `docs/adr/0005` 第 7 / 282 行 | 两个文件已按你指示删除，ADR 仍当它们存在 |
| `docs/brand/`、`docs/implementation-plans/` | `docs/adr/0003`、`0005` 正文 | 目录已删，ADR 保留原计划叙述 |

按「ADR 是留档、不回改」的口径没动它们。若要收口，最小改法是在 0005 顶部加一行
`> 附录产物（icon-inventory*.md）已移除；需要时运行 scripts/icon_inventory.py 重生成。`

## 5. 建议修（内容已过期）：`.claude/launch.json`

`runtimeExecutable` 写的是 `.venv/Scripts/python.exe`（Windows 布局），在本机 macOS 上指向不存在的路径，
`server` 配置一启动就失败。要么改成本机路径，要么删掉该文件（只是 Claude Code 的启动配置，不参与构建）。

```bash
# 二选一：改
python3 - <<'PY'
import json, pathlib
p = pathlib.Path(".claude/launch.json")
c = json.loads(p.read_text())
c["configurations"][1]["runtimeExecutable"] = ".venv/bin/python"
p.write_text(json.dumps(c, indent=2) + "\n")
PY
# 或者删
rm .claude/launch.json
```

## 6. 明确了不该删的（扫描时容易误判）

| 对象 | 体积 | 为什么留 |
|---|---|---|
| `.venv/` | 255 MB | 开发必需；`packaging/setup_dev_env.sh` 可重建但耗时（本轮装了约 3 分钟） |
| `surfaces/gui/node_modules/` | 284 MB | 同上，`npm install` 重建 |
| `tests/corpora/` | 264 KB | `test_decision_matrix_golden.py` 与 `test_layered_corpora.py` 直接读这些 JSONL/CSV |
| `reports/reviewer-eval-*.md` | 32 KB | 评审模型的跑分记录，是决策证据链，代码不读但没有它就无法复盘 |
| `ui-mocks/*.html` | 212 KB | 设计参考；`tailwind.config.js`、`tests/test_connector_registry.py`、`connectors/ui.ts` 的注释以它为准 |
| `packaging/dmg-background.png` / `@2x.png` | 24 KB | `dmg-background.tiff`（`build_dmg.sh:164` 真正拷进 DMG 的那份）的再生源 |
| `surfaces/gui/src/providers/logos/*.svg` | 19 个 | `providers/logos.ts` 逐个 import，全部在用 |
| `stt/` | 72 KB | `src-tauri/src/lib.rs:23` 依赖 `ocw_stt` crate |

## 7. 结论

- **直接删**：第 1、2 节，合计约 8.3 MB，零风险（全部可再生）。
- **先修再留**：第 3、5 节，各一条命令。
- **只加注记**：第 4 节，取决于是否还把 ADR 当纯档案。
- 仓库里**没有**混入构建产物、`.DS_Store`、`*.orig/*.rej/*.bak`、零字节源文件或重复图标；
  `git status` 的未跟踪项只有本轮新增的 3 个品牌文件，属于要提交的内容，不是垃圾。

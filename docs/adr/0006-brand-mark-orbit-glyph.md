# ADR-0006：品牌标记改用 orbit 图形

## 状态

Accepted（2026-12-06）。取代 [ADR-0005](0005-icon-source-unification.md) 中「标记几何由出货光栅逐度测量得出」的部分，其余不变。

## 背景

[ADR-0005](0005-icon-source-unification.md) 把产品标记固定成一颗自绘六角星，几何由 `icon.png` 与 `tray.rgba` 逐度测量得出，`mark.ts` 里的 `MARK_OUTER_RADIUS`/`MARK_INNER_RATIO`/`MARK_EDGE_BOW` 与 `mark.test.ts` 都是那组测量的守卫。口径清晰、可验证，但没有外部出处，也没有可追溯的图形来源。

产品定位确定为 BI（数据源 → 看板与大屏代码工程）后，标记需要表达「星体在轨道上运转」，并要求图形来自公开、许可清晰的图标集。

## 决策

1. 标记改用 Google Material Symbols 的 `orbit-rounded`（Iconify id `material-symbols:orbit-rounded`，Apache-2.0），**原样使用不重绘**，仍是 24 单位网格。
2. `mark.ts` 只保留路径与网格常量，导出 `MARK_SUBPATHS` / `MARK_SOURCE` / `MARK_LICENSE`；第三方例外与图形出处写进根 `LICENSE`，许可原文按规范 URL 引用，仓库内不另存副本。
3. 生成器几何层从「十二顶点二次曲线」改为通用路径解析（M/L/H/V/C/S/Q/T/Z，绝对与相对形式），渲染按子路径分别填充后并集；尺寸改用包围盒半宽而非外接圆半径。
4. `APP_TILE.markScale` 沿用 12.431，使新旧图形在 Dock 上的光学面积一致；`TRAY_TILE.fill` 语义改为「包围盒半宽占比」，数值不变。
5. 守卫改为从 `mark.ts` 推导：`mark.test.ts` 断言网格、子路径数、留白居中、资产一致、许可声明；`icon_guard.py` G10.8 的长宽比与填充率不再硬编码。

## 备选方案

| 方案 | 未采纳原因 |
| --- | --- |
| 保留自绘六角星 | 无可追溯出处；产品语义从「星」变为「轨道运转」后不再贴合 |
| 继续逐度测量自绘一个新形状 | 维护成本高、无可核查来源，且每次换图都要重测常量 |
| 用 `solar:planet-bold` / `tabler:orbit` 等其它集合 | 16px 下笔画糊成一团，托盘尺寸不可辨 |

## 后果

- 全部打包资产必须重建：`--png 1024` → `npx tauri icon`（18 个平台文件）→ `--tray-rgba` → `--verify` 必须为绿。
- 图形来自公开图标集，与其它产品撞形的概率高于自绘；这是换取出处可追溯与许可清晰的代价。
- 若日后要恢复自绘，替换点是 `mark.ts` 单文件，生成链不变。
- 回滚：`git revert` 对应提交后跑 `python3 scripts/gen_brand_assets.py --verify`，应为绿。

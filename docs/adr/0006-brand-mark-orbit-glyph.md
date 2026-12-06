# 0006 — 品牌标记改用 Material Symbols 的 orbit 图形

- 状态：已采纳（2026-12-06）
- 取代：[0005-icon-source-unification](0005-icon-source-unification.md) 中关于「标记几何由 512px 出货光栅测得」的部分

## 背景

0005 把产品标记固定成一颗六角星，几何由 `src-tauri/icons/icon.png` 与 `tray.rgba` 逐度测量得出，
`mark.ts` 里的 `MARK_OUTER_RADIUS` / `MARK_INNER_RATIO` / `MARK_EDGE_BOW` 与 `brand/mark.test.ts`
都是那组测量的守卫。那套形状是自绘的：口径清晰、可验证，但缺少外部出处，也没有可追溯的图形来源。

产品定位确定为企业级 BI（数据源 → 看板与大屏代码工程）后，标记需要表达「星体在轨道上运转」这一层语义，
并要求图形本身来自公开、许可清晰的图标集，而不是继续手工测量。

## 决定

标记改用 **Google Material Symbols** 的 `orbit-rounded`（Iconify id `material-symbols:orbit-rounded`），
Apache-2.0，原样使用，不重绘：

- `mark.ts` 只保留路径与网格常量，导出 `MARK_SOURCE` / `MARK_LICENSE` 承载出处，许可全文随资产保存于
  根 `LICENSE` 的第三方组件一节（许可原文按 Apache 基金会规范 URL 引用，仓库内不另存副本），出处与再生成命令也在那里。
- `scripts/gen_brand_assets.py` 的几何层从「十二顶点二次曲线」改为通用路径解析（M/L/H/V/C/S/Q/T/Z，
  绝对与相对形式，多子路径 + 包围盒），因为新图形是三条闭合子路径、以曲线为主。
- 尺寸改用包围盒半宽（`half_extent`）而非「顶点半径」：新图形没有「顶点」，任何按外接圆描述它的常量都会失真。
- `APP_TILE.markScale` 沿用 12.431（px/grid unit），使新旧图形在 Dock 上的光学面积一致；
  `TRAY_TILE.fill` 语义由「外接圆半径占比」改为「包围盒半宽占比」，数值不变。

## 后果

- `brand/mark.test.ts` 的断言从「六尖六凹、内外比、边缘外鼓」改为「网格、子路径数、留白与居中、资产一致、
  许可声明存在」。旧断言在新图形上不再有意义，留着只会继续通过错误的对象。
- 打包光栅必须重建：`--png 1024` → `npx tauri icon`（18 个平台文件）→ `--tray-rgba`，最后 `--verify` 必须为绿。
- 图形来自公开图标集，因此与其它产品撞形的概率上升；这是换取可追溯出处与许可清晰所付的代价。
  若日后要重新自绘，替换点在 `mark.ts` 单文件，生成链不变。

## 回滚

```bash
git revert <本次提交>          # 资产、脚本、测试、README 一并回到六角星
python3 scripts/gen_brand_assets.py --verify   # 回滚后应为绿
```

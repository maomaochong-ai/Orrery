# ADR-0002：国际化零盲区守卫

## 状态

Accepted（2026-09-09，2026-09-10~11 修订 A–F 并入）。修订 [ADR-0001](0001-i18n-zh-primary-shell-owned-language.md) 决定 8 的「新键等补译期间回退英文」，冲突处以本 ADR 为准。

## 背景

[ADR-0001](0001-i18n-zh-primary-shell-owned-language.md) 定下「中文为主」，但把「补译滞后显示英文」当成可接受代价。产品反馈随后证明这个代价不可接受：切换语言后仍有页面显示英文或原始 key，中英混杂无法收拾。根因四类：漏译、引用不存在的键、中文界面出现整句英文、组件里直写英文文案。

结论：**没有守卫的策略等于没有策略**。规则写进文档靠人守，等于没写——所以每一条都落成 CI 门禁或运行时断言。

## 决策

1. **产品不变量**：任何可达的 UI copy 不得显示为英文、原始 key 或与所选语言不符的语言。`fallbackLng: en` 降级为崩溃保险，不再是常态显示路径。新键与引用它的代码必须在**同一提交**内落 en 与 zh。
2. **服务端不下发用户可见文案**：`coworker/**` 只发结构化字段（枚举值 + 数据，如 `model_switch` 带 `model`，`compacted` 带 `reason`），renderer 用 `textKey` + `textParams` 在渲染期 `t()` 解析。
3. **G1（保留）**：`locales.test.ts` 断言 en/zh 剥离复数后缀后的键集一致；`i18n.test.ts` 断言占位符对齐、无残留 `{{}}`。
4. **G2**：扫描生产代码里 `t("字面量键")`、`<Trans i18nKey>`、`getFixedT(…)(…)` 的引用，每个键必须同时存在于 en 与 zh。覆盖拼写错误与单边删除。
5. **G3**：zh 值不得与 en 值雷同（en 值含 ≥3 个拉丁词时），剥离品牌/单位/占位符后不得残留 ≥4 个连续拉丁词。豁免按类登记在 `src/locales/hygiene-allowlist.ts`：语言自名、品牌与产品名（含 `OpenWorker` 等仍是事实对象的词）、平台/格式名、路径与 URL、纯插值模板。
6. **G4**：静态扫描「疑似直写英文 UI copy」（JSX 文本节点、`title`/`aria-label`/`placeholder`/`alt`、模板字符串英文句），与快照 `src/locales/reviewed-hardcoded.json` 比对；新候选不在快照 → 失败。**快照必须为空**（修订 A 钉的上限）：历史豁免不许堆在里面。
7. **G5 / G6 / G7**：日期与数字格式化跟随应用语言（不硬编码 locale）；扫描范围含纯逻辑 `.ts` 模块（`humanize.ts` 这类漏网正出在这里）；人格的 `name`/`tagline`/`description` 按 `personaNames.<id>` 目录本地化，「有译文」与「已接线」分别断言。
8. **内容槽与 UI copy 分流**：客户数据、通道原始消息、引擎输出是内容，不键化、不当 i18n 缺陷；但它们不得被误当 UI copy，反之亦然。UI 句子里只允许品牌名、主机名这类 allowlist 项作插值。
9. **运行时策略**：`supportedLngs: ["en","zh"]`；dev/build 注入 `missingKeyHandler` 计数告警；`setLanguage` 在 `changeLanguage` resolve 后自检 `i18n.language` 前缀，并同步 `document.documentElement.lang`。**禁止模块级 `getFixedT`**——文案函数必须来自渲染期 `useTranslation()`，否则切换语言后该组件不重渲染。
10. **切换一致性验收**：jsdom smoke 跑 zh→en→zh 往返，断言抽样值、`getCurrentLanguage()`、`documentElement.lang` 三者一致；Rust 侧键表对称与 `desktop.json` 合并写单测保留。

## 备选方案

| 方案 | 未采纳原因 |
| --- | --- |
| 接受「新键补译期间 zh 回退英文」 | 这正是本轮要消灭的用户可见缺陷；改由 G1/G2 同批强制 |
| 为通过 G3 把 en 值复制进 zh（假译） | 雷同即命中，除非真属豁免类 |
| 用「跟随系统语言」缓解混杂观感 | ADR-0001 已拒，产品语言不随系统漂移 |
| 保留 G4 的历史豁免快照 | 快照一旦允许堆积，门槛就退化成「曾经有人看过」；上限钉为 0 |
| 换框架 / 拆每域一文件 / 每组件自造条件渲染 | 不解决任何根因，徒增维护面 |

## 后果

- 上游同步快、zh 跟不上时，只能设**带上限的 pending 白名单**（≤10 键、每条挂 issue、限期清理），不得整体放开 fallback。
- G3 会误伤「中文里本就该保留的英文」（品牌、协议名、单位），因此豁免清单要人工逐条确认——漏登就是漏译被静默放过。
- 纯逻辑模块与人格目录进入扫描面后，新增 `.ts` 工具函数必须经 `t` 取文案，不能内联英文。
- 若产品转为英文为主回馈上游，撤销不变量中的 zh 侧重、G3 降为警告，G2/G4 不变——此时应重开本 ADR。

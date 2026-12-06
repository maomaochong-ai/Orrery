# ADR-0001：沿用 i18next，中文为主，语言偏好由外壳持有

## 状态

Accepted（2026-09-09）。

## 背景

renderer 的 i18n 基建由上游带进来：i18next + react-i18next，单 `translation` 命名空间 + 域前缀嵌套 key，51 个生产组件中 46 个已接 `useTranslation`（其余 5 个是无自身文案的展示原语）。框架与资源结构没有重写的理由。

真正要定的是两件事：**默认说什么语言**，以及**语言这个事实存在哪里**。上游把语言放在 `localStorage`、默认跟随系统 locale；但本产品的托盘菜单和窗口标题先于 renderer 出现，窗口关闭后托盘仍存活——renderer 的存储喂不到正确时机，双事实源必然漂移。参考实现 open-vetta ADR 0031 的 main-owned 模式给出了答案。

coworker 引擎内部文本（日志、提示词、通道正文）本轮不纳入：回传模型的文本属数据通道，翻译会破坏语义。

## 决策

1. **框架与 key 风格沿用现状**：i18next 单命名空间 + 域前缀语义 key，不迁移资源结构。新文案一律语义 key，禁止组件内直写文案。
2. **中文为主、默认中文**：`desktop.json` 无 `lang` 或取值非法 → `zh`；**默认不跟随系统 locale**（英文系统用户首启见中文，可在设置切换）。设置页收敛为两态（中文 / English），去掉「跟随系统」。
3. **语言事实源 = 外壳配置 `desktop.json.lang`**：Rust 启动先读 `lang`，按该语言构建托盘菜单与 tooltip，再建窗；renderer 首帧在 `initI18n` 里经 `invoke("get_language")` 取初值后渲染，无英文闪窗。`localStorage["openworker.lang"]` 退役。
4. **Rust 侧原生文案用微型键表**（托盘 3 项 + tooltip 等约 10 条），`zh/en` 双份，单测断言键集对称。不为 10 条键移植 i18next。
5. **切换协议**：设置页 → `changeLanguage`（即时生效）+ `invoke("set_language")` → Rust **读-改-合并写** `desktop.json`（不得覆写 `keep_awake`）→ 用新语言重建托盘菜单与 tooltip。同一次用户动作驱动两侧，无需事件广播。
6. **一次性迁移**：外壳无 `lang` 且旧 `localStorage` 值存在时，以其为初值落盘再删除旧键，避免老用户升级后被重置为中文。
7. **测试**：保留 `locales.test.ts`（en/zh base-key 一致）；新增 Rust 键表对称、`desktop.json` 合并写入（含 `keep_awake` 共存）单测；切换路径进手动验收清单。

## 备选方案

| 方案 | 未采纳原因 |
| --- | --- |
| 语言事实源留在 renderer `localStorage` | 托盘与窗口标题先于窗口内容出现，renderer 存储无法在正确时机喂给原生层；双源必漂移 |
| 默认跟随系统 locale | 产品语言不该被 OS 语言劫持；主语言优先是本产品的定调 |
| 托盘交给系统菜单语言 | 托盘是产品 UI，语言应跟随产品而非系统 |
| 本轮把引擎文本一并 i18n | 回传模型的文本属数据通道，强译破坏语义；范围失控会拖垮本轮闭环 |

## 后果

- 上游新增 key 先在 en.json 落地、zh 同批补齐，漏补即 CI 红（G1/G2 守卫）。这是「与上游零摩擦同步」换来的纪律，不再是「新键等补译期间显示英文」。
- `en.json` 是键结构基准、`zh.json` 是产品主值，`fallbackLng: en` 仅作崩溃保险。
- 原生文案超过约 30 条时，微型键表应升级为与 renderer 同源生成的 catalog 子集。
- 若改回「英文为主、跟随系统」，只需改默认语言与 `resolveLang`，其余决定不变——此时应重开本 ADR。

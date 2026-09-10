// ADR 0002 修订 D（决定 19）— 历史标记必须在当前语言下阅读，而不是回放写入时的英文。
//
// owner 报告：中文界面里压缩分隔线仍读作 "Context compacted — earlier turns were summarized"。
// 根因在**重放路径**（`itemsFromMessages`）：旧版本只把英文句子写进会话记录、不写结构字段
// （`reason` / `mode`），renderer 遇到这种标记只能原样回放。live 路径（App.tsx 的 `compacted`
// 事件）本来就按 `reason` 取词条，所以这里必须走「读会话记录重开」，而不是驱动一轮实时对话 ——
// 后者即使全绿也证明不了这条缺陷已修。
//
// 这是唯一一个用中文跑的 spec：共享 fixture 把语言钉成英文，好让 ~222 条基于文案的 locator
// 保持有效（见 fixtures.ts 的说明）。此处的覆盖在 fixture 之后注册，故后写生效。
import { expect } from "@playwright/test";
import { test, seedSessionMessages } from "./fixtures";

const TS = 1755600000; // 固定时间戳：重放不应依赖「现在」

// 旧版写下的两条标记：只有英文句子，没有 `reason` / `mode`。`compacted` 是 owner 报的那条，
// `mode_switch` 是同一缺陷的另一处（中文界面里会显示 "Bypass approvals is on."）。
const LEGACY_HISTORY = [
  { role: "user", content: "Audit the release branch", ts: TS },
  { role: "notice", kind: "compacted", text: "Context compacted — earlier turns were summarized" },
  { role: "notice", kind: "mode_switch", text: "Bypass approvals is on." },
  { role: "assistant", content: "Anything else before I file the summary?", ts: TS + 40 },
];

test("a legacy compaction marker replays in Chinese, not the frozen English", async ({ page }) => {
  await page.addInitScript(() => {
    try {
      localStorage.setItem("openworker.lang", "zh");
    } catch {
      /* ignore */
    }
  });
  await seedSessionMessages(page, "pinned-cowork-1", LEGACY_HISTORY);
  await page.goto("/");
  await page.getByText("Draft the launch note").first().click();

  // The divider the owner saw. The sentence was an on-disk value, never copy.
  await expect(page.getByText("上下文已压缩——此前的对话已做摘要").first()).toBeVisible({
    timeout: 10_000,
  });
  await expect(page.getByText("Context compacted — earlier turns were summarized")).toHaveCount(0);

  // Same defect, second instance: an old mode marker names the mode through the catalog.
  await expect(page.getByText("绕过审批已开启。").first()).toBeVisible();
  await expect(page.getByText("Bypass approvals is on.")).toHaveCount(0);
});

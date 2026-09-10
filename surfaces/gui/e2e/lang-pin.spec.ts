import { test, expect } from "./fixtures";

// Tripwire for the suite-wide language pin.
//
// The product default is Chinese (ADR 0001: zh-primary) and the shell owns the preference, but
// these specs run against a plain browser with no shell — so `mockApi` pins `openworker.lang=en`
// to keep the suite deterministic while the specs still assert English copy.
//
// If that lever ever stops working (the legacy key gets dropped, or the default flips), this one
// test fails with a clear message instead of the other 72 spec files failing on missing locators.
test("suite is pinned to English so copy-based locators stay valid", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

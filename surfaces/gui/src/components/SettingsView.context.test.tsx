// Regression cover for the Context tab's numeric fields (Token savings + Compaction).
// Bug: every keystroke round-tripped through the clamp, so the input could not be
// cleared and a number whose prefix fell outside [min,max] snapped to the bound —
// e.g. typing "60" into the 10–95 threshold box ended at 95. The fields now hold a
// free-text draft and only clamp/persist on commit (blur, Enter, or a valid in-range edit).
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SettingsView } from "./SettingsView";
import { setCompactionSettings, setPdfSettings } from "../api";

vi.mock("../api", () => ({
  getSettings: vi.fn(async () => ({
    pdf_fallback: "text",
    pdf_max_pages: 20,
    pdf_max_mb: 10,
    compaction_threshold_pct: 0.8,
    compaction_cap_tokens: 250_000,
    compaction_model: "",
    models: [],
    model_labels: {},
    sessions_peek: 5,
  })),
  setPdfSettings: vi.fn(async (patch: object) => ({ ok: true, ...patch })),
  setCompactionSettings: vi.fn(async () => ({ ok: true })),
  setSessionsPeek: vi.fn(async () => ({ ok: true })),
  getTrustedWorkspaces: vi.fn(async () => []),
  setWorkspaceTrusted: vi.fn(async () => ({ ok: true })),
  setScratchBase: vi.fn(async () => ({ ok: true })),
  setContextBar: vi.fn(async () => ({ ok: true })),
  setAutoApprove: vi.fn(async () => ({ ok: true })),
  setAutoApproveShadow: vi.fn(async () => ({ ok: true })),
  setOnboarded: vi.fn(async () => ({ ok: true })),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

async function renderContext() {
  render(<SettingsView initialTab="context" />);
  return {
    threshold: (await screen.findByTestId("compaction-threshold")) as HTMLInputElement,
    cap: screen.getByTestId("compaction-cap") as HTMLInputElement,
    maxPages: screen.getByTestId("pdf-max-pages") as HTMLInputElement,
    maxMb: screen.getByTestId("pdf-max-mb") as HTMLInputElement,
  };
}

describe("Context tab numeric fields", () => {
  it("lets the user clear a field instead of snapping back to the old value", async () => {
    const { threshold, cap } = await renderContext();
    fireEvent.change(threshold, { target: { value: "" } });
    expect(threshold.value).toBe("");

    fireEvent.change(cap, { target: { value: "" } });
    expect(cap.value).toBe("");
  });

  it("accepts a typed number whose prefix is below the minimum", async () => {
    const { threshold } = await renderContext();
    // "60" typed digit by digit: the "6" must stay, not snap to the 10 floor.
    fireEvent.change(threshold, { target: { value: "6" } });
    expect(threshold.value).toBe("6");
    fireEvent.change(threshold, { target: { value: "60" } });
    expect(threshold.value).toBe("60");
    expect(setCompactionSettings).toHaveBeenCalledWith({ compaction_threshold_pct: 0.6 });
  });

  it("accepts a typed token cap whose prefix is below the minimum", async () => {
    const { cap } = await renderContext();
    fireEvent.change(cap, { target: { value: "30000" } });
    expect(cap.value).toBe("30000");
    expect(setCompactionSettings).toHaveBeenCalledWith({ compaction_cap_tokens: 30_000 });
  });

  it("accepts typed PDF limits", async () => {
    const { maxPages, maxMb } = await renderContext();
    fireEvent.change(maxPages, { target: { value: "" } });
    fireEvent.change(maxPages, { target: { value: "35" } });
    expect(maxPages.value).toBe("35");
    expect(setPdfSettings).toHaveBeenCalledWith({ pdf_max_pages: 35 });

    fireEvent.change(maxMb, { target: { value: "" } });
    fireEvent.change(maxMb, { target: { value: "4" } });
    expect(maxMb.value).toBe("4");
  });

  it("clamps to the range on blur and reverts an empty draft", async () => {
    const { threshold } = await renderContext();
    fireEvent.change(threshold, { target: { value: "700" } });
    expect(threshold.value).toBe("700");
    fireEvent.blur(threshold);
    expect(threshold.value).toBe("95");
    expect(setCompactionSettings).toHaveBeenLastCalledWith({ compaction_threshold_pct: 0.95 });

    fireEvent.change(threshold, { target: { value: "" } });
    fireEvent.blur(threshold);
    expect(threshold.value).toBe("95");
  });

  it("commits the draft on Enter", async () => {
    const { cap } = await renderContext();
    fireEvent.change(cap, { target: { value: "120000" } });
    fireEvent.keyDown(cap, { key: "Enter" });
    expect(cap.value).toBe("120000");
    expect(setCompactionSettings).toHaveBeenCalledWith({ compaction_cap_tokens: 120_000 });
  });

  it("fixes the sidebar per-coworker field too (Appearance tab)", async () => {
    render(<SettingsView />);
    const peek = (await screen.findByTestId("sidebar-peek")) as HTMLInputElement;
    fireEvent.change(peek, { target: { value: "" } });
    expect(peek.value).toBe("");
    fireEvent.change(peek, { target: { value: "3" } });
    expect(peek.value).toBe("3");
    fireEvent.blur(peek);
    expect(peek.value).toBe("3");
  });
});

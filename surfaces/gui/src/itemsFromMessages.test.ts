// The `_display` sidecar on a persisted tool message (privacy-filter hidden
// counts) must surface on the replayed tool item — and only there; the
// agent-visible content string carries no trace.
import { describe, expect, it } from "vitest";
import { itemsFromMessages } from "./itemsFromMessages";

describe("itemsFromMessages _display sidecar", () => {
  it("attaches hidden counts to the matching tool item", () => {
    const items = itemsFromMessages([
      { role: "user", content: "check my mail" },
      {
        role: "assistant",
        content: "",
        tool_calls: [
          { id: "t1", function: { name: "gmail_search_messages", arguments: "{}" } },
          { id: "t2", function: { name: "gmail_get_message", arguments: "{}" } },
        ],
      },
      {
        role: "tool",
        tool_call_id: "t1",
        content: '{"ok": true, "data": {"messages": []}}',
        _display: { hidden_by_filters: 2, connector: "gmail" },
      },
      { role: "tool", tool_call_id: "t2", content: '{"ok": true}' },
    ] as any);

    const tools = items.filter((i: any) => i.kind === "tool") as any[];
    expect(tools).toHaveLength(2);
    expect(tools[0].hidden).toBe(2);
    expect(tools[1].hidden).toBeUndefined();
    expect(tools[0].preview).not.toContain("hidden"); // content stays clean
  });
});

describe("itemsFromMessages timestamps", () => {
  it("carries the server ts through to user/assistant items; pre-stamp history gets none", () => {
    const items = itemsFromMessages([
      { role: "user", content: "hi", ts: 1752969720 },
      { role: "assistant", content: "hello", ts: 1752969724 },
      { role: "user", content: "old message" }, // saved before the server stamped ts
    ] as any);

    expect(items).toEqual([
      { kind: "user", text: "hi", ts: 1752969720 },
      { kind: "assistant", text: "hello", ts: 1752969724 },
      { kind: "user", text: "old message" },
    ]);
  });
});

describe("itemsFromMessages notices", () => {
  it("replays persisted error/interrupted markers; only errors are retriable", () => {
    const items = itemsFromMessages([
      { role: "user", content: "hi" },
      { role: "assistant", content: "partial ans" },
      { role: "notice", kind: "interrupted", ts: 1752969720 },
      { role: "user", content: "again" },
      { role: "notice", kind: "error", text: "model down", ts: 1752969724 },
    ] as any);

    expect(items).toEqual([
      { kind: "user", text: "hi" },
      { kind: "assistant", text: "partial ans" },
      { kind: "notice", tone: "warn", text: "", textKey: "app.notice.interrupted" },
      { kind: "user", text: "again" },
      // The provider's own message is content, so it stays verbatim in `text`; only the
      // `Error: ` wrapper is copy, and the renderer adds it via the key (ADR 0002).
      {
        kind: "notice",
        tone: "warn",
        text: "model down",
        textKey: "app.notice.error_detail",
        textParams: { error: "model down" },
        retriable: true,
      },
    ]);
  });
});

describe("itemsFromMessages model switch", () => {
  it("replays the persisted model_switch marker as an info notice", () => {
    const items = itemsFromMessages([
      { role: "user", content: "hi" },
      { role: "notice", kind: "model_switch", text: "Model switched to Kimi K2.6 · Moonshot" },
    ] as any);
    expect(items[1]).toEqual({
      kind: "notice",
      tone: "info",
      text: "Model switched to Kimi K2.6 · Moonshot",
    });
  });
});

describe("itemsFromMessages compaction", () => {
  it("keys the persisted compacted divider so it reads in the current language (legacy recovery)", () => {
    const items = itemsFromMessages([
      { role: "user", content: "hi" },
      { role: "notice", kind: "compacted", text: "Context compacted — earlier turns were summarized" },
    ] as any);
    expect(items[1]).toEqual({
      kind: "notice",
      tone: "info",
      text: "Context compacted — earlier turns were summarized",
      textKey: "app.notice.context_compacted_here",
    });
  });
});

describe("itemsFromMessages reasoning", () => {
  it("attaches the reasoning sidecar to assistant items; thinking-only messages still render", () => {
    const items = itemsFromMessages([
      { role: "user", content: "hi" },
      { role: "assistant", content: "answer", reasoning: "let me think" },
      { role: "assistant", content: "", reasoning: "stopped mid-thought" },
    ] as any);
    expect(items[1]).toEqual({ kind: "assistant", text: "answer", reasoning: "let me think" });
    expect(items[2]).toEqual({ kind: "assistant", text: "", reasoning: "stopped mid-thought" });
  });
});

describe("itemsFromMessages mcp failure", () => {
  it("replays the persisted mcp_error marker as a collapsed notice WITHOUT retry", () => {
    // Legacy format (no `server` field): the name is recovered from the text and the
    // old plain-text Settings pointer is dropped — the Open Connectors button owns it.
    const items = itemsFromMessages([
      { role: "user", content: "hi" },
      { role: "notice", kind: "mcp_error", text: "MCP server “sales-db” failed to start — see Settings ▸ Connectors" },
    ] as any);
    expect(items[1]).toEqual({
      kind: "notice",
      tone: "warn",
      // The sentence is UI copy, so the item names a key instead of carrying English
      // (ADR 0002). `detail` keeps the server's own output, which IS content.
      text: "",
      textKey: "app.notice.mcp_server_didnt_start",
      textParams: { server: "sales-db" },
      server: "sales-db",
      detail: "MCP server “sales-db” failed to start",
    });
  });

  it("keeps an unparseable mcp_error text as a plain warn notice", () => {
    const items = itemsFromMessages([
      { role: "notice", kind: "mcp_error", text: "something opaque went wrong" },
    ] as any);
    expect(items[0]).toEqual({
      kind: "notice",
      tone: "warn",
      text: "something opaque went wrong",
      textKey: "app.notice.mcp_failed_to_start",
      detail: "something opaque went wrong",
    });
  });

  it("renders a project_presence notice as one quiet info line, never an error", () => {
    const items = itemsFromMessages([
      {
        role: "notice",
        kind: "project_presence",
        text: "“notes” already has project memory (3 entries) — bind it by name or start a session there to use it.",
      },
    ] as any);
    expect(items[0]).toEqual({
      kind: "notice",
      tone: "info",
      text: "“notes” already has project memory (3 entries) — bind it by name or start a session there to use it.",
    });
  });
});

// ADR 0002: the server sends structured fields, and the renderer names the sentence. These
// cases pin the key selection, so a later edit cannot quietly fall back to English prose.
describe("itemsFromMessages notice keys (ADR 0002)", () => {
  const only = (m: any) => itemsFromMessages([m] as any)[0] as any;

  it("names the model-switch key, with the vision variant when the model can't see", () => {
    expect(only({ role: "notice", kind: "model_switch", model: "Kimi K2.6" })).toMatchObject({
      kind: "notice",
      tone: "info",
      textKey: "app.notice.model_switched_to",
      textParams: { model: "Kimi K2.6" },
    });
    expect(
      only({ role: "notice", kind: "model_switch", model: "Text Only", vision_warning: true })
        .textKey,
    ).toBe("app.notice.model_switched_vision_warning");
  });

  it("keeps a model_switch marker with no model field as written (legacy)", () => {
    const item = only({ role: "notice", kind: "model_switch", text: "Model switched to Old" });
    expect(item).toEqual({ kind: "notice", tone: "info", text: "Model switched to Old" });
  });

  it("says which limb of the compaction policy fired", () => {
    expect(only({ role: "notice", kind: "compacted", reason: "summarize" }).textKey).toBe(
      "app.notice.context_compacted_here",
    );
    expect(only({ role: "notice", kind: "compacted", reason: "trim" }).textKey).toBe(
      "app.notice.context_trimmed",
    );
  });

  it("re-reads a divider written before `reason` existed from its own frozen sentence (legacy)", () => {
    // The English sentences are on-disk values, not copy: they identify which limb of the policy
    // fired, and the divider then speaks the current language like every other keyed notice.
    expect(
      only({
        role: "notice",
        kind: "compacted",
        text: "Context trimmed — oldest turns dropped (summary unavailable)",
      }).textKey,
    ).toBe("app.notice.context_trimmed");
    // An unrecognized sentence still draws the divider — older turns were folded away either way —
    // in the generic wording rather than unlocalized English.
    expect(only({ role: "notice", kind: "compacted", text: "old" })).toEqual({
      kind: "notice",
      tone: "info",
      text: "old",
      textKey: "app.notice.context_compacted_here",
    });
  });

  it("picks the project_presence key from the counts the server sent", () => {
    expect(only({ role: "notice", kind: "project_presence", label: "notes", memories: 3 }).textKey)
      .toBe("app.notice.project_presence_memory");
    expect(only({ role: "notice", kind: "project_presence", label: "notes", board: true }).textKey)
      .toBe("app.notice.project_presence_board");
    expect(
      only({ role: "notice", kind: "project_presence", label: "notes", memories: 2, board: true })
        .textKey,
    ).toBe("app.notice.project_presence_both");
  });

  it("names the auto-approve pause with the strike count", () => {
    expect(only({ role: "notice", kind: "reviewer_paused", count: 4 })).toMatchObject({
      textKey: "app.notice.auto_approve_paused",
      textParams: { count: 4 },
    });
  });

  it("names the one-off mode explainer and the mode-on line", () => {
    expect(only({ role: "notice", kind: "mode_notice" })).toMatchObject({
      titleKey: "app.notice.auto_approve_title",
      textKey: "app.notice.auto_approve_body",
    });
    expect(only({ role: "notice", kind: "mode_switch", mode: "plan" })).toMatchObject({
      textKey: "app.notice.mode_is_on",
      textParams: { mode: "plan" },
    });
  });

  it("re-reads a mode marker written before the enum was persisted (legacy)", () => {
    // Same convention as the compaction divider: the frozen sentence only identifies the mode.
    expect(only({ role: "notice", kind: "mode_switch", text: "Bypass approvals is on." })).toEqual({
      kind: "notice",
      tone: "info",
      text: "Bypass approvals is on.",
      textKey: "app.notice.mode_is_on",
      textParams: { mode: "bypass-approvals" },
    });
    expect(only({ role: "notice", kind: "mode_switch", text: "Plan is on." }).textParams).toEqual({
      mode: "plan",
    });
    // A sentence we never wrote names no mode, so it is left as written rather than guessed.
    expect(only({ role: "notice", kind: "mode_switch", text: "Something else" })).toEqual({
      kind: "notice",
      tone: "info",
      text: "Something else",
    });
  });

  it("maps a named failure to its own key and keeps the raw error only as a param", () => {
    expect(
      only({ role: "notice", kind: "error", error_kind: "unparsed_tool_call", model: "Kimi K2.6" }),
    ).toMatchObject({ textKey: "app.notice.unparsed_tool_call", textParams: { model: "Kimi K2.6" } });
    expect(only({ role: "notice", kind: "error", error_kind: "no_quota", model: "M" }).textKey).toBe(
      "app.notice.model_no_quota",
    );
    expect(only({ role: "notice", kind: "error", error_kind: "no_access", model: "M" }).textKey)
      .toBe("app.notice.model_no_access");
  });
});


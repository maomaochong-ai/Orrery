// Maps the raw transcript from GET /v1/sessions/{id}/messages into the GUI's `Item[]` model.
// Extracted from App.tsx so it can be unit-tested without standing up the whole app.
//
// A connector-delivered user message carries a structured `source` sidecar (§3.1); when present it
// becomes a `connector` item (rendered as ConnectorMessageCard) instead of a plain user bubble. This
// generalizes to any connector via the registry — no Slack special-casing here.

import type { ConversationMessage } from "./api";
import type { Attachment, Item } from "./types";
import { LEGACY_COMPACTED_REASON, LEGACY_SWITCH_MODE } from "./locales/legacy-notices";

export function itemsFromMessages(messages: ConversationMessage[]): Item[] {
  const items: Item[] = [];
  // Index tool results by tool_call_id so replayed tool rows can show their output
  // (the live view gets this from `tool_finished` events; on replay it's the `role:"tool"` msgs).
  const results: Record<string, string> = {};
  // `_display` sidecar on a tool message = user-facing metadata the agent never saw
  // (e.g. how many hits the privacy filters hid) — surfaces on the tool card.
  const hiddenCounts: Record<string, number> = {};
  // Approval provenance (owner ruling 2026-08-24): who cleared (or refused) the call —
  // "reviewer"/"bypass"/"user"/"reviewer_denied" — persisted in the same sidecar so the
  // quiet chips survive reload.
  const approvalMeta: Record<string, { origin: string; note?: string; grant?: string }> = {};
  for (const m of messages || []) {
    if (m.role === "tool" && m.tool_call_id) {
      results[m.tool_call_id] =
        typeof m.content === "string" ? m.content : JSON.stringify(m.content);
      const hidden = Number(m._display?.hidden_by_filters || 0);
      if (hidden > 0) hiddenCounts[m.tool_call_id] = hidden;
      if (m._display?.approval_origin)
        approvalMeta[m.tool_call_id] = {
          origin: String(m._display.approval_origin),
          ...(m._display.approval_note ? { note: String(m._display.approval_note) } : {}),
          ...(m._display.approval_grant ? { grant: String(m._display.approval_grant) } : {}),
        };
    }
  }
  for (const m of messages || []) {
    if (m.role === "user") {
      // Connector message → structured card; the framed `content` stays for the model, but display
      // renders from the source sidecar.
      if (m.source?.connector) {
        items.push({ kind: "connector", source: m.source });
        continue;
      }
      const user = userItemFromContent(m.content);
      // Force-run (`/skill …`): `_display` holds the user's literal line; `content` carries
      // the model-facing framing. Render what the user typed — one truthful bubble.
      if (typeof m._display === "string" && m._display) user.text = m._display;
      // `ts` (unix seconds) is the server's canonical-message stamp; older sessions have none.
      if (typeof m.ts === "number") user.ts = m.ts;
      if (user.text || user.attachments?.length) items.push(user);
    } else if (m.role === "assistant") {
      if (m.content || m.reasoning)
        items.push({
          kind: "assistant",
          text: m.content || "",
          ...(typeof m.ts === "number" ? { ts: m.ts } : {}),
          ...(m.reasoning ? { reasoning: m.reasoning } : {}),
        });
      for (const tc of m.tool_calls || []) {
        let args: any = {};
        try {
          args = JSON.parse(tc.function?.arguments || "{}");
        } catch {
          args = {};
        }
        const preview = results[tc.id];
        const hidden = hiddenCounts[tc.id];
        const meta = approvalMeta[tc.id];
        // A denial (by the reviewer or the user) must not replay as a green step.
        const denied = meta && (meta.origin === "reviewer_denied" || meta.grant === "deny");
        items.push({
          kind: "tool",
          id: tc.id,
          name: tc.function?.name,
          args,
          status: denied ? "denied" : "ok",
          preview,
          ...(hidden ? { hidden } : {}),
          ...(meta ? { approvalOrigin: meta.origin } : {}),
          ...(meta?.note
            ? meta.origin === "reviewer_denied"
              ? { reviewerReason: meta.note }
              : { approvalNote: meta.note }
            : {}),
          ...(meta?.grant ? { approvalGrant: meta.grant } : {}),
        });
      }
    } else if (m.role === "notice") {
      // Persisted markers (engine `_append_notice`): error/interrupted/model-switch survive
      // reload exactly like the live view rendered them. An error notice is retriable —
      // the Transcript only offers the button when it's the transcript tail.
      items.push(
        m.kind === "interrupted"
          ? // i18n (ADR 0002): the marker itself is copy, so it names a key and the renderer
            // says it in the current language. `text` stays as the fallback for a catalog
            // that has no entry, and for transcripts written before keys existed.
            { kind: "notice", tone: "warn", text: m.text || "", textKey: "app.notice.interrupted" }
          : m.kind === "model_switch"
            ? m.model
              ? // New-format marker: the server named the model, so the sentence is rebuilt
                // here rather than replayed from the English frozen at write time.
                {
                  kind: "notice",
                  tone: "info",
                  text: m.text || "",
                  textKey: m.vision_warning
                    ? "app.notice.model_switched_vision_warning"
                    : "app.notice.model_switched_to",
                  textParams: { model: String(m.model) },
                }
              : // Legacy marker: only the sentence was persisted, so replay it verbatim.
                { kind: "notice", tone: "info", text: m.text || "" }
            : m.kind === "compacted"
              ? // The subtle "compacted here" divider (OPE-27) — the transcript itself is intact.
                // `reason` says which limb of the policy fired (summarized vs trimmed); a marker
                // written before `reason` existed carries only its own sentence, which the helper
                // still recognizes and says in the current language (legacy recovery below).
                compactedNoticeItem(m)
              : m.kind === "mcp_error"
                ? // A configured MCP server failed to start for this session — informational,
                  // NOT retriable (retry re-runs the model turn, which can't fix a dead server).
                  // Renders as one quiet line + disclosure. Legacy notices (persisted before
                  // the `server` field existed) recover the name from their own text, so old
                  // transcripts collapse too instead of keeping the wall of stderr.
                  mcpNoticeItem(m)
                : m.kind === "project_presence"
                  ? m.label
                    ? // Grant-time pointer (pass 20): the granted folder already has
                      // memory/board. The counts are server data, so the line is rebuilt here.
                      {
                        kind: "notice",
                        tone: "info",
                        text: m.text || "",
                        textKey:
                          Number(m.memories || 0) > 0 && m.board
                            ? "app.notice.project_presence_both"
                            : Number(m.memories || 0) > 0
                              ? "app.notice.project_presence_memory"
                              : "app.notice.project_presence_board",
                        textParams: {
                          label: String(m.label),
                          count: Number(m.memories || 0),
                        },
                      }
                    : { kind: "notice", tone: "info", text: m.text || "" }
                  : m.kind === "reviewer_paused"
                    ? // §8.4 breaker: auto-approve paused itself for the rest of the turn.
                      // `count` is the persisted strike count; a legacy marker has none, so
                      // its own sentence is replayed rather than a guessed number.
                      m.count
                      ? {
                          kind: "notice",
                          tone: "info",
                          text: m.text || "",
                          textKey: "app.notice.auto_approve_paused",
                          textParams: { count: Number(m.count) },
                        }
                      : { kind: "notice", tone: "info", text: m.text || "" }
                    : m.kind === "mode_notice"
                      ? // The once-per-session Auto-Approve explainer, in place forever.
                        {
                          kind: "notice",
                          tone: "info",
                          title: m.title || "",
                          titleKey: "app.notice.auto_approve_title",
                          text: m.text || "",
                          textKey: "app.notice.auto_approve_body",
                        }
                      : m.kind === "mode_switch"
                        ? // "Plan is on." — the label is a mode name (code-adjacent), so the server
                          // sends the enum and the renderer names it. A marker written before the
                          // enum was persisted carries only its own sentence, which the helper
                          // still recognizes (legacy recovery below).
                          switchNoticeItem(m)
                        : {
                            kind: "notice",
                            tone: "warn",
                            // The stored text stays as written; the `Error: ` wrapper around it
                            // is UI copy, so the renderer adds it in the current language.
                            text: m.text || "",
                            // A named failure is said in the UI's own words; anything else is
                            // the provider's own message, kept verbatim inside the wrapper.
                            textKey:
                              m.error_kind === "unparsed_tool_call"
                                ? "app.notice.unparsed_tool_call"
                                : m.error_kind === "no_quota"
                                  ? "app.notice.model_no_quota"
                                  : m.error_kind === "no_access"
                                    ? "app.notice.model_no_access"
                                    : "app.notice.error_detail",
                            textParams:
                              m.error_kind === "unparsed_tool_call"
                                ? { model: String(m.model || "") }
                                : m.error_kind === "no_quota" || m.error_kind === "no_access"
                                  ? { model: String(m.model || "") }
                                  : { error: m.text || "" },
                            retriable: true,
                          },
      );
    }
    // system messages are omitted; tool-result messages are folded into the tool row above
  }
  return items;
}

function mcpNoticeItem(m: ConversationMessage): Item {
  const text = typeof m.text === "string" ? m.text : "";
  const server =
    (m.server && String(m.server)) || (text.match(/MCP server [“"]([^”"]+)[”"]/) || [])[1];
  if (!server)
    return {
      kind: "notice",
      tone: "warn",
      text: text || "",
      textKey: "app.notice.mcp_failed_to_start",
      // The raw output is content, so it is kept verbatim and shown behind Details.
      detail: text || undefined,
    };
  // The old format appended a plain-text Settings pointer — the button replaces it. The separator
  // glyph is matched with `.` rather than written out: this strips legacy text, it is not an icon.
  const detail = text.replace(/\s*—\s*see Settings . Connectors\s*$/u, "");
  return {
    kind: "notice",
    tone: "warn",
    text: "",
    textKey: "app.notice.mcp_server_didnt_start",
    textParams: { server },
    server,
    // `detail` is the server's own stderr/stdout — content, never translated.
    detail: detail || undefined,
  };
}

/**
 * The context divider. `reason` is the persisted limb of the policy; a legacy marker has none,
 * so its own sentence is recognized instead. An unrecognized sentence still draws the divider —
 * it marks that older turns were folded away, which the sentence cannot contradict — in the
 * generic wording.
 */
function compactedNoticeItem(m: ConversationMessage): Item {
  const text = typeof m.text === "string" ? m.text : "";
  const reason = m.reason ? String(m.reason) : LEGACY_COMPACTED_REASON[text];
  return {
    kind: "notice",
    tone: "info",
    text,
    textKey: reason === "trim" ? "app.notice.context_trimmed" : "app.notice.context_compacted_here",
  };
}

/**
 * A permission-mode switch. The enum is what the renderer names, so a legacy marker without one
 * is rebuilt only when its sentence is recognized; otherwise the sentence stands as written.
 */
function switchNoticeItem(m: ConversationMessage): Item {
  const text = typeof m.text === "string" ? m.text : "";
  const mode = m.mode ? String(m.mode) : LEGACY_SWITCH_MODE[text];
  if (!mode) return { kind: "notice", tone: "info", text };
  return {
    kind: "notice",
    tone: "info",
    text,
    textKey: "app.notice.mode_is_on",
    textParams: { mode },
  };
}

export function userItemFromContent(content: any): Extract<Item, { kind: "user" }> {
  if (typeof content === "string") return { kind: "user", text: content };
  if (!Array.isArray(content)) return { kind: "user", text: "" };

  const text: string[] = [];
  const attachments: Attachment[] = [];
  for (const part of content) {
    if (!part || typeof part !== "object") continue;
    if (part.type === "text" && part.text) {
      text.push(String(part.text));
    } else if (part.type === "image_url") {
      const url = part.image_url?.url;
      if (typeof url === "string" && url.startsWith("data:image/")) {
        attachments.push({ kind: "image", name: "image", data_url: url });
      }
    }
  }
  return { kind: "user", text: text.join("\n\n"), attachments };
}

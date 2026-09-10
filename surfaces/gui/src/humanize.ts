// UX-015 (§33): tool calls render as one-liners. The model does NOT emit a purpose
// per call — the stream is name+args+result — so the sentence is synthesized here from
// per-tool templates. `run_shell` is the exception: its optional `description` argument is
// model-written intent and is preferred when present. Fallback: "Used <tool> — <short args>".
//
// i18n (ADR 0002 G4): every template is a semantic key resolved through the translator
// passed in by the caller. This module's previous revision held English templates as
// literals, which is exactly the class of debt G4 was written to surface — the guard
// snapshot listed the file until the templates moved into en/zh.json. Nothing here may
// resolve copy from a module-level `getFixedT`: the caller's `t` re-renders on a language
// switch, a module-level one would keep rendering the language captured at import time.
// Model-authored text (a `run_shell` description, a grep pattern, a file path) stays as-is —
// it is content, not UI copy (see docs/i18n-language-consistency-audit.md).

import type { TFunction } from "i18next";
import { shortArgs } from "./components/ApprovalCard";

// A one-line sentence in three segments so the UI can emphasize the object:
// "Read " + <b>runbook.md</b> + " from the shared folder".
export interface HumanLine {
  pre: string;
  obj?: string;
  post?: string;
}

const trunc = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
const baseName = (p: string) => p.replace(/\/+$/, "").split("/").pop() || p;

// send_message targets are "platform:chat" or "platform:chat:thread" — show the platform
// by name and the last human-ish segment of the chat id. Platform names are product names
// (Slack, Telegram), so they are not translated.
function messageTarget(target: string): { platform: string; tail: string } {
  const [platform, ...rest] = String(target).split(":");
  const chat = rest[0] || "";
  const tail = chat.includes("/") ? chat.split("/").pop() || chat : chat;
  const names: Record<string, string> = { slack: "Slack", telegram: "Telegram" };
  return { platform: names[platform] || platform, tail };
}

// A todo status arrives as an enum (`in_progress`); its label is UI copy, so it is keyed.
// An unknown value from a future tool version falls back to the raw enum, de-underscored.
function planStatus(t: TFunction, raw: string): string {
  return t(`humanize.plan_status.${raw}`, { defaultValue: raw.replace(/_/g, " ") });
}

export function humanizeTool(t: TFunction, name: string, args: any): HumanLine {
  const a = args && typeof args === "object" ? args : {};
  switch (name) {
    case "run_shell": {
      const cmd = trunc(String(a.command ?? ""), 60);
      const desc = typeof a.description === "string" && a.description.trim() ? a.description.trim() : "";
      // `started_bg` keeps its trailing colon — the shape the English copy always had.
      const pre = a.run_in_background ? t("humanize.started_bg") : t("humanize.ran");
      return {
        pre,
        obj: cmd,
        // The description is model-written intent (content), so it is shown verbatim.
        ...(desc ? { post: ` — ${desc.charAt(0).toLowerCase()}${desc.slice(1)}` } : {}),
      };
    }
    case "shell_task_output":
      return { pre: t("humanize.checked_bg") };
    case "shell_task_kill":
      return { pre: t("humanize.stopped_bg") };
    case "read_file":
      return { pre: t("humanize.read"), obj: baseName(String(a.path ?? t("humanize.a_file"))) };
    case "write_file":
      return { pre: t("humanize.wrote"), obj: baseName(String(a.path ?? t("humanize.a_file"))) };
    case "replace_in_file":
    case "apply_patch":
    case "apply_unified_diff":
      return { pre: t("humanize.edited"), obj: a.path ? baseName(String(a.path)) : t("humanize.files") };
    case "grep":
      return { pre: t("humanize.searched_code"), obj: `“${trunc(String(a.pattern ?? ""), 40)}”` };
    case "git_log":
      return { pre: t("humanize.git_history") };
    case "todo_write": {
      // `todos` is current; `items` renders histories from before the rename (the old
      // key breaks Together's GLM-5.2 chat template — see coworker/tools/todo.py).
      const items = Array.isArray(a.todos) ? a.todos : Array.isArray(a.items) ? a.items : [];
      if (items.length === 1) {
        const it = items[0] || {};
        const status = planStatus(t, String(it.status || ""));
        return {
          pre: t("humanize.plan_updated"),
          obj: `“${trunc(String(it.content ?? ""), 70)}”`,
          ...(status ? { post: ` → ${status}` } : {}),
        };
      }
      return { pre: t("humanize.plan_updated_many", { count: items.length }) };
    }
    case "send_message": {
      const { platform, tail } = messageTarget(String(a.target ?? ""));
      if (!tail) return { pre: t("humanize.sent_message") };
      return { pre: t("humanize.sent_message_to", { platform }), obj: tail };
    }
    case "web_search":
      return { pre: t("humanize.searched_web"), obj: `“${trunc(String(a.query ?? ""), 60)}”` };
    case "web_fetch": {
      let host = String(a.url ?? "");
      try {
        host = new URL(host).host || host;
      } catch {
        /* keep raw */
      }
      return { pre: t("humanize.read_page"), obj: trunc(host, 50) };
    }
    case "explore":
      return { pre: t("humanize.explored"), obj: `“${trunc(String(a.task ?? a.prompt ?? ""), 60)}”` };
    case "load_skill":
      // SKILLS-SPEC §4.1 #4 — the trust line: the transcript always shows the moment a
      // skill's instructions were picked up, model-invoked or forced via /skill.
      return { pre: t("humanize.used_skill"), obj: String(a.name ?? "") };
    case "ask_user":
      return { pre: t("humanize.asked_question") };
    case "propose_plan":
      return { pre: t("humanize.proposed_plan") };
    case "request_directory":
      return { pre: t("humanize.requested_folder"), obj: String(a.path ?? "") };
    default: {
      const rest = trunc(shortArgs(a), 80);
      return { pre: t("humanize.used_tool", { name }), ...(rest ? { post: ` — ${rest}` } : {}) };
    }
  }
}

// The approval card's headline (§35): the ask, phrased as the action being decided.
// run_shell leads with the model's own description ("Run a command — fetch stock data").
export function humanizeApprovalTitle(t: TFunction, name: string, args: any): HumanLine {
  const a = args && typeof args === "object" ? args : {};
  switch (name) {
    case "write_file":
      return { pre: t("humanize.approve_write"), obj: baseName(String(a.path ?? t("humanize.a_file"))) };
    case "replace_in_file":
    case "apply_patch":
    case "apply_unified_diff":
      return { pre: t("humanize.approve_edit"), obj: a.path ? baseName(String(a.path)) : t("humanize.files") };
    case "run_shell": {
      const desc = typeof a.description === "string" && a.description.trim() ? a.description.trim() : "";
      return {
        pre: t("humanize.approve_run"),
        ...(desc ? { post: ` — ${desc.charAt(0).toLowerCase()}${desc.slice(1)}` } : {}),
      };
    }
    case "send_message": {
      const { tail } = messageTarget(String(a.target ?? ""));
      return tail
        ? { pre: t("humanize.approve_send_message_to"), obj: tail }
        : { pre: t("humanize.approve_send_message") };
    }
    case "send_file": {
      const { tail } = messageTarget(String(a.target ?? ""));
      return tail ? { pre: t("humanize.approve_send_file_to"), obj: tail } : { pre: t("humanize.approve_send_file") };
    }
    case "create_scheduled_task":
      return a.title
        ? { pre: t("humanize.approve_create_automation_titled"), obj: `“${trunc(String(a.title), 60)}”` }
        : { pre: t("humanize.approve_create_automation") };
    case "save_skill":
      // SKILLS-SPEC §5.2/§7: "Add", never "install"; destination is "your skills".
      return a.name
        ? {
            pre: t("humanize.approve_add_skill_named"),
            obj: String(a.name),
            post: t("humanize.approve_add_skill_post"),
          }
        : { pre: t("humanize.approve_add_skill") };
    // Egress cards (OPE-136 finding 5): name the destination in the headline; the full
    // URL/query renders in the card's expandable preview.
    case "web_fetch": {
      let host = "";
      try {
        host = new URL(String(a.url ?? "")).host;
      } catch {
        /* unparseable url → generic title; the preview still shows the raw string */
      }
      // Some languages put the verb after the destination ("从 example.com 抓取"), so the
      // closing segment is a key of its own; it is empty in English by design.
      const post = t("humanize.approve_fetch_from_post");
      return host
        ? { pre: t("humanize.approve_fetch_from"), obj: host, ...(post ? { post } : {}) }
        : { pre: t("humanize.approve_fetch") };
    }
    case "web_search":
      return { pre: t("humanize.approve_search_web") };
    default:
      return { pre: t("humanize.approve_use", { name }) };
  }
}

// Approvals with no executed tool call (typically declined): the ask, phrased as intent.
export function humanizeAsk(t: TFunction, name: string, args: any): HumanLine {
  const a = args && typeof args === "object" ? args : {};
  switch (name) {
    case "run_shell":
      return { pre: t("humanize.ask_run"), obj: trunc(String(a.command ?? ""), 60) };
    case "write_file":
      return { pre: t("humanize.ask_write"), obj: baseName(String(a.path ?? t("humanize.a_file"))) };
    case "replace_in_file":
    case "apply_patch":
    case "apply_unified_diff":
      return { pre: t("humanize.ask_edit"), obj: a.path ? baseName(String(a.path)) : t("humanize.files") };
    case "send_message": {
      const { platform, tail } = messageTarget(String(a.target ?? ""));
      if (!tail) return { pre: t("humanize.ask_message") };
      return { pre: t("humanize.ask_message_to"), obj: tail, post: t("humanize.ask_message_on", { platform }) };
    }
    default:
      return { pre: t("humanize.ask_use", { name }) };
  }
}

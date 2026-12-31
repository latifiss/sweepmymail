import type { ResponseBlock, EmailRef, EmailDraft, ScheduleEvent } from "@/components/chat/chat-response-types";

const baseUrl = () => process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:7000";

export type AgentConversation = { id: string; user_id: string; title: string; status: "active" | "archived"; created_at: string; updated_at: string };
export type StoredAgentMessage = { id: string; conversation_id: string; role: "user" | "assistant" | "system" | "tool"; content: unknown; metadata?: Record<string, unknown>; tool_name?: string | null; tool_call_id?: string | null; tool_result?: unknown; tool_input?: unknown; created_at: string };
export type AgentContext = { inbox: { syncedEmails: number; unread: number; important: number }; categories: Array<{ id: string; label: string; emailCount: number }>; automations: { total: number; active: number; paused: number }; scheduled: { pending: number; total: number }; usage: { requestsToday: number; tokensToday: number; requestLimit: number; tokenLimit: number }; generatedAt: string };
export type AgentUIMessage = { id: string; role: "user" | "assistant" | "tool"; parts: Array<Record<string, unknown>> };
export type ApprovalRequest = { approvalId: string; toolName: string; input: unknown; toolCallId?: string };

async function request(path: string, init?: RequestInit) {
  const response = await fetch(baseUrl() + path, { ...init, credentials: "include", headers: { "Content-Type": "application/json", ...(init?.headers || {}) }, cache: "no-store" });
  if (!response.ok) {
    let payload: any = null; try { payload = await response.json(); } catch {}
    const error = new Error(payload?.error?.message || payload?.error || "Request failed") as Error & { code?: string; retryable?: boolean };
    error.code = payload?.error?.code; error.retryable = payload?.error?.retryable; throw error;
  }
  return response;
}

export async function listAgentConversations() { return (await (await request("/agent/conversations")).json()).conversations as AgentConversation[]; }
export async function getAgentConversation(id: string) { return await (await request("/agent/conversations/" + encodeURIComponent(id))).json() as { conversation: AgentConversation; messages: StoredAgentMessage[] }; }
export async function createAgentConversation(title?: string) { return (await (await request("/agent/conversations", { method: "POST", body: JSON.stringify({ title }) })).json()).conversation as AgentConversation; }
export async function updateAgentConversation(id: string, patch: { title?: string; status?: "active" | "archived" }) { return (await (await request("/agent/conversations/" + encodeURIComponent(id), { method: "PATCH", body: JSON.stringify(patch) })).json()).conversation as AgentConversation; }
export async function deleteAgentConversation(id: string) { await request("/agent/conversations/" + encodeURIComponent(id), { method: "DELETE" }); }
export async function getAgentContext() { return (await (await request("/agent/context")).json()).context as AgentContext; }

function normalizeParts(value: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(value)) return value.filter((part): part is Record<string, unknown> => !!part && typeof part === "object");
  if (value && typeof value === "object" && Array.isArray((value as any).parts)) return normalizeParts((value as any).parts);
  return [];
}

function textOf(message: AgentUIMessage) {
  return normalizeParts(message?.parts).filter((part) => part.type === "text").map((part) => String(part.text || "")).join("");
}
function toolPartsOf(message: AgentUIMessage): Array<Record<string, unknown>> {
  return normalizeParts(message?.parts).filter((part: any) => {
    const type = String(part?.type || "");
    return type.startsWith("tool-") || type === "dynamic-tool";
  });
}

function toolOf(message: AgentUIMessage): any {
  return toolPartsOf(message)[0];
}

function toolOutputOf(tool: any) {
  if (!tool) return undefined;
  if (tool.output !== undefined) return tool.output;
  if (tool.result !== undefined) return tool.result;
  if (tool.state === "output-available" && tool.value !== undefined) return tool.value;
  return undefined;
}
function normalizeResponseUi(ui: any): ResponseBlock | null {
  if (!ui || typeof ui !== "object" || typeof ui.kind !== "string") return null;

  if (ui.kind === "email-list") {
    return {
      kind: "email-list",
      lead: String(ui.lead || ""),
      title: ui.title ? String(ui.title) : undefined,
      emails: Array.isArray(ui.emails)
        ? ui.emails.map(refFrom).filter(Boolean) as EmailRef[]
        : [],
    };
  }

  if (ui.kind === "summary") {
    return {
      kind: "summary",
      lead: String(ui.lead || ""),
      title: ui.title ? String(ui.title) : undefined,
      content: String(ui.content || ""),
      citations: Array.isArray(ui.citations)
        ? ui.citations.map(refFrom).filter(Boolean) as EmailRef[]
        : [],
    };
  }

  if (ui.kind === "draft") {
    const draft = ui.draft || {};
    return {
      kind: "draft",
      lead: String(ui.lead || ""),
      draft: {
        id: String(draft.id || ""),
        to: Array.isArray(draft.to) ? draft.to.join(", ") : String(draft.to || ""),
        cc: Array.isArray(draft.cc) ? draft.cc.join(", ") : draft.cc ? String(draft.cc) : undefined,
        subject: String(draft.subject || ""),
        body: String(draft.body || ""),
      },
    };
  }

  if (ui.kind === "schedule") {
    const event = ui.event || {};
    return {
      kind: "schedule",
      lead: String(ui.lead || ""),
      event: {
        id: String(event.id || ""),
        title: String(event.title || "Scheduled email"),
        when: String(event.when || ""),
        duration: String(event.duration || ""),
      },
    };
  }

  if (ui.kind === "confirm") {
    return {
      kind: "confirm",
      lead: String(ui.lead || ""),
      promptId: String(ui.promptId || ""),
      question: String(ui.question || ""),
    };
  }

  if (ui.kind === "text") {
    return {
      kind: "text",
      lead: String(ui.lead || ""),
      content: String(ui.content || ""),
      citations: Array.isArray(ui.citations)
        ? ui.citations.map(refFrom).filter(Boolean) as EmailRef[]
        : [],
    };
  }

  return null;
}

function decodeHtmlEntities(value: string) {
  if (!value.includes("&")) return value;
  const textarea = typeof document !== "undefined" ? document.createElement("textarea") : null;
  if (!textarea) return value.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
  textarea.innerHTML = value;
  return textarea.value;
}

function cleanEmailText(value: unknown) {
  return decodeHtmlEntities(String(value ?? ""))
    .replace(/[\u200B-\u200D\u2060\uFEFF\u00AD\u034F]/g, "")
    .replace(/[\u202A-\u202E\u2066-\u2069]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseEmailListFromText(text: string): { title?: string; lead?: string; emails: EmailRef[] } | null {
  const normalized = text
    .replace(/\\\\/g, "\\")
    .replace(/\\-/g, "-")
    .replace(/\\([@])/g, "$1")
    .replace(/<\\s*(?:mailto:)?([^>]+)>/g, "$1")
    .replace(/[\u200B-\u200D\u2060\uFEFF\u00AD\u034F]/g, "")
    .replace(/[\u202A-\u202E\u2066-\u2069]/g, "")
    .replace(/\\r/g, "")
    .trim();

  const lines = normalized.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  const emails: EmailRef[] = [];
  const nonRowLines: string[] = [];

  for (const line of lines) {
    const markdownRow = line.match(
      /^\d+\.\s*(?:\*\*)?([^*\n]+?)(?:\*\*)?\s*-\s*"([^"]+)"(?:\s*\(([^)]+)\))?\s*$/,
    );

    const angleRow = line.match(
      /^(?:\*\*)?([^*<>\n]+?)\s*<([^>\s]+)>\s*(?:\*\*)?(?:[-|:]\s*)?(?:Subject:\s*)?(.+?)(?:\s*[-|]\s*(?:Date|Received|Time):\s*(.+))?\s*(?:\*\*)?$/i,
    );

    if (markdownRow) {
      const sender = cleanEmailText(markdownRow[1]);
      const subject = cleanEmailText(markdownRow[2]);
      const dateRaw = cleanEmailText(markdownRow[3] || "");
      if (sender && subject) {
        const parsedDate = new Date(dateRaw);
        emails.push({
          id: "parsed-email-" + emails.length + "-" + sender + "-" + subject,
          sender,
          senderEmail: "",
          subject,
          preview: "",
          receivedAt: dateRaw && !Number.isNaN(parsedDate.getTime())
            ? parsedDate.toISOString()
            : new Date().toISOString(),
        });
        continue;
      }
    }

    if (angleRow && line.includes("<") && line.includes(">") && line.includes("@")) {
      const sender = cleanEmailText(angleRow[1]);
      const senderEmail = cleanEmailText(angleRow[2]);
      const subject = cleanEmailText(angleRow[3]).replace(/^["“]|["”]$/g, "");
      const dateRaw = cleanEmailText(angleRow[4] || "");
      if (sender && senderEmail.includes("@") && subject) {
        const parsedDate = new Date(dateRaw);
        emails.push({
          id: "parsed-email-" + emails.length + "-" + senderEmail + "-" + subject,
          sender,
          senderEmail,
          subject,
          preview: "",
          receivedAt: dateRaw && !Number.isNaN(parsedDate.getTime())
            ? parsedDate.toISOString()
            : new Date().toISOString(),
        });
        continue;
      }
    }

    nonRowLines.push(line);
  }

  if (!emails.length) return null;

  const cleanLead = (value: string) =>
    value.replace(/^\*\*(.*?)\*\*$/, "$1").replace(/^#+\s*/, "").replace(/^[-•]\s*/, "").trim();

  const prose = nonRowLines.map(cleanLead).filter(Boolean);
  const lead = prose.find((line) => /^done[.!]?$/i.test(line)) || "";
  const title = prose.find((line) => /^(?:here are|i found|showing|these are)\b/i.test(line));

  return { lead: lead || title || "", title: lead ? title : undefined, emails };
}
function refFrom(value: any): EmailRef | null {
  const e = value?.email || value;
  const id = e?.messageId || e?.message_id;
  if (!id) return null;
  return {
    id: String(id),
    sender: cleanEmailText(e.sender || e.from || "Unknown sender"),
    senderEmail: cleanEmailText(e.senderEmail || e.fromEmail || ""),
    senderAvatarUrl: typeof e.senderAvatarUrl === "string" ? e.senderAvatarUrl : null,
    subject: cleanEmailText(e.subject || "(no subject)"),
    preview: cleanEmailText(e.snippet || e.preview || "").slice(0, 180),
    receivedAt: String(e.date || e.receivedAt || new Date().toISOString()),
  };
}

export function uiMessageToChatMessage(message: AgentUIMessage): { id: string; role: "user" | "agent"; content?: string; response?: ResponseBlock; responses?: ResponseBlock[] } | null {
  if (message.role === "user") return { id: message.id, role: "user", content: textOf(message) };
  if (message.role === "tool") return null;

  const text = textOf(message);
  const toolParts = toolPartsOf(message);

  // One assistant message can contain several tool calls/results. Render every
  // structured result instead of silently keeping only the first one.
  if (toolParts.length > 1) {
    const responses = toolParts
      .map((part) => uiMessageToChatMessage({ ...message, parts: [part] }))
      .flatMap((item) => item?.responses || (item?.response ? [item.response] : []));
    if (responses.length) {
      return { id: message.id, role: "agent", responses };
    }
  }

  const tool = toolOf(message);
  const name = String(tool?.toolName || tool?.name || "");
  const output = toolOutputOf(tool);

  const ui = normalizeResponseUi(output?.ui);
  if (ui) {
    return {
      id: message.id,
      role: "agent",
      response: ui,
    };
  }

  const emails = Array.isArray(output?.emails)
    ? output.emails.map(refFrom).filter(Boolean) as EmailRef[]
    : [];
  const citation = refFrom(tool);

  if (name.includes("read_emails")) {
    return {
      id: message.id,
      role: "agent",
      response: {
        kind: "summary",
        lead: "",
        title: undefined,
        content: "",
        citations: emails,
      },
    };
  }
  const citations = citation ? [citation] : [];

  if (emails.length > 0 && (
    name.includes("get_recent_emails") ||
    name.includes("search_emails") ||
    name.includes("list_recent_emails") ||
    name.includes("list_emails") ||
    name.includes("find_emails")
  )) {
    return { id: message.id, role: "agent", response: { kind: "email-list", lead: "", emails } };
  }

  // Some agent tool names vary between implementations. A structured emails array
  // is authoritative and should always win over the model's raw text.
  if (emails.length > 0) {
    return { id: message.id, role: "agent", response: { kind: "email-list", lead: "", emails } };
  }


  if (name.includes("update_draft") || name.includes("send_draft")) {
    const d = output?.draft || output;
    const draft: EmailDraft = {
      id: String(d?.draftId || d?.id || tool?.toolCallId || message.id),
      to: Array.isArray(d?.to) ? d.to.join(", ") : String(d?.to || d?.recipients || ""),
      cc: Array.isArray(d?.cc) ? d.cc.join(", ") : d?.cc ? String(d.cc) : undefined,
      subject: String(d?.subject || ""),
      body: String(d?.body || ""),
    };
    if (draft.to || draft.subject || draft.body) {
      return {
        id: message.id,
        role: "agent",
        response: {
          kind: "draft",
          lead: name.includes("send_draft") ? "Done. The draft was sent." : "Done. I updated the draft:",
          draft,
        },
      };
    }
    return {
      id: message.id,
      role: "agent",
      response: {
        kind: "text",
        lead: name.includes("send_draft") ? "Done." : "Done. The draft was updated.",
        content: "",
      },
    };
  }

  if (name.includes("create_draft") || name.includes("reply_to_email") || name.includes("forward_email")) {
    const d = output?.draft || output;
    const draft: EmailDraft = {
      id: String(d?.draftId || d?.id || tool?.toolCallId || message.id),
      to: Array.isArray(d?.to) ? d.to.join(", ") : String(d?.to || d?.recipients || ""),
      cc: Array.isArray(d?.cc) ? d.cc.join(", ") : d?.cc ? String(d.cc) : undefined,
      subject: String(d?.subject || ""),
      body: String(d?.body || ""),
    };
    if (!draft.to && !draft.subject && !draft.body) return null;
    return { id: message.id, role: "agent", response: { kind: "draft", lead: "", draft } };
  }


  if (name.includes("get_emails_by_category")) {
    const emails = Array.isArray(output?.emails)
      ? output.emails.map(refFrom).filter(Boolean) as EmailRef[]
      : [];
    const category = output?.category;
    return {
      id: message.id,
      role: "agent",
      response: {
        kind: "email-list",
        lead: emails.length
          ? `Here are ${emails.length} email${emails.length === 1 ? "" : "s"} in the ${category?.label || "selected"} category:`
          : `There are no emails in the ${category?.label || "selected"} category.`,
        emails,
      },
    };
  }

  if (name.includes("categorize_emails")) {
    const category = String(output?.category || output?.categoryLabel || "");
    const categorized = Array.isArray(output?.categorized) ? output.categorized : [];
    return {
      id: message.id,
      role: "agent",
      response: {
        kind: "summary",
        lead: categorized.length
          ? `Done. Categorized ${categorized.length} email${categorized.length === 1 ? "" : "s"}.`
          : "Done. The emails were categorized.",
        title: category ? `Category: ${category}` : "Categorized emails",
        content: categorized.length
          ? `I applied the ${category || "selected"} category to ${categorized.length} email${categorized.length === 1 ? "" : "s"}.`
          : "The selected emails were updated successfully.",
        citations: [],
      },
    };
  }

  if (name.includes("create_category")) {
    const category = String(output?.label || output?.category?.label || "");
    const matched = Array.isArray(output?.matchedEmails) ? output.matchedEmails : [];
    const citations = matched.map(refFrom).filter(Boolean) as EmailRef[];
    return {
      id: message.id,
      role: "agent",
      response: {
        kind: "summary",
        lead: `Done. Created the ${category || "new"} category.`,
        title: category ? `Category: ${category}` : "New category",
        content: matched.length
          ? `I found and categorized ${matched.length} matching email${matched.length === 1 ? "" : "s"}.`
          : "No matching emails were found.",
        citations,
      },
    };
  }

  if (name.includes("list_categories")) {
    const categories = Array.isArray(output) ? output : Array.isArray(output?.categories) ? output.categories : [];
    return {
      id: message.id,
      role: "agent",
      response: {
        kind: "summary",
        lead: categories.length
          ? `You have ${categories.length} inbox categor${categories.length === 1 ? "y" : "ies"}.`
          : "You don't have any inbox categories yet.",
        title: "Your inbox categories",
        content: categories.length
          ? categories.map((item: any) => {
              const label = item.label || item.name || "Unnamed category";
              const count = item.email_count ?? item.emailCount;
              const description = item.description ? ` — ${item.description}` : "";
              return `• ${label}${count != null ? ` — ${count} emails` : ""}${description}`;
            }).join("\\n")
          : "Create a category to start organizing your inbox.",
        citations: [],
      },
    };
  }

  if (name.includes("list_scheduled_emails")) {
    const scheduled = Array.isArray(output) ? output : Array.isArray(output?.scheduled) ? output.scheduled : [];
    return {
      id: message.id,
      role: "agent",
      response: {
        kind: "summary",
        lead: scheduled.length
          ? `You have ${scheduled.length} scheduled email${scheduled.length === 1 ? "" : "s"}.`
          : "You don't have any scheduled emails.",
        title: "Scheduled emails",
        content: scheduled.length
          ? scheduled.map((item: any) => {
              const subject = item.subject || item.title || "Untitled email";
              const when = item.sendAt || item.when || item.scheduledFor || "";
              return `• ${subject}${when ? ` — ${when}` : ""}`;
            }).join("\\n")
          : "There are no pending scheduled emails.",
        citations: [],
      },
    };
  }

  if (name.includes("list_automations")) {
    const automations = Array.isArray(output) ? output : Array.isArray(output?.automations) ? output.automations : [];
    return {
      id: message.id,
      role: "agent",
      response: {
        kind: "summary",
        lead: automations.length
          ? `You have ${automations.length} automation${automations.length === 1 ? "" : "s"}.`
          : "You don't have any inbox automations yet.",
        title: "Inbox automations",
        content: automations.length
          ? automations.map((item: any) => `• ${item.name || "Unnamed automation"}${item.status ? ` — ${item.status}` : ""}`).join("\\n")
          : "Create an automation to handle repetitive inbox tasks automatically.",
        citations: [],
      },
    };
  }

  if (name.includes("read_email")) {
    const email = output?.email || output;
    const citation = refFrom(email);
    const content = String(email?.body || email?.snippet || "").trim();
    return {
      id: message.id,
      role: "agent",
      response: {
        kind: "summary",
        lead: `Here’s the email from ${cleanEmailText(email?.from || email?.sender || "the sender")}:`,
        title: cleanEmailText(email?.subject || "Email"),
        content: content || "This email has no readable body.",
        citations: citation ? [citation] : [],
      },
    };
  }

  if (name.includes("schedule_email") || name.includes("update_scheduled_email")) {
    const e = output?.scheduledEmail || output?.event || output;
    const event: ScheduleEvent = {
      id: String(e?.id || e?.scheduleId || tool?.toolCallId || message.id),
      title: String(e?.subject || e?.title || "Scheduled email"),
      when: String(e?.sendAt || e?.when || ""),
      duration: "",
    };
    return {
      id: message.id,
      role: "agent",
      response: {
        kind: "schedule",
        lead: name.includes("update_scheduled_email") ? "Done. I updated the scheduled email:" : "Your email is ready to be scheduled:",
        event,
      },
    };
  }

  if (name.includes("mark_important")) {
    const actionEmails = Array.isArray(output?.emails) ? output.emails.map(refFrom).filter(Boolean) as EmailRef[] : [];
    return {
      id: message.id,
      role: "agent",
      response: {
        kind: "email-list",
        lead: actionEmails.length === 1 ? "Done. Marked the email as important." : "Done. Marked the emails as important.",
        emails: actionEmails,
      },
    };
  }

  if (name.includes("send_email")) {
    return {
      id: message.id,
      role: "agent",
      response: {
        kind: "summary",
        lead: "Done. Your email was sent.",
        title: "Email sent",
        content: String(output?.message || output?.subject || "The email was sent successfully."),
        citations: [],
      },
    };
  }

  if (name.includes("delete_emails")) {
    const deleted = Array.isArray(output?.deleted) ? output.deleted : Array.isArray(output?.messageIds) ? output.messageIds : [];
    return {
      id: message.id,
      role: "agent",
      response: {
        kind: "summary",
        lead: "Done. The email" + (deleted.length === 1 ? "" : "s") + " was deleted.",
        title: "Deleted emails",
        content: deleted.length ? `Deleted ${deleted.length} email${deleted.length === 1 ? "" : "s"}.` : "The selected email was deleted successfully.",
        citations: [],
      },
    };
  }

  if (name.includes("unsubscribe")) {
    return {
      id: message.id,
      role: "agent",
      response: {
        kind: "summary",
        lead: output?.success === false ? "I couldn't unsubscribe from this sender." : "Done. The sender was unsubscribed.",
        title: "Unsubscribe",
        content: String(output?.message || (output?.success === false ? "The unsubscribe request could not be completed." : "You will no longer receive messages through this unsubscribe link.")),
        citations: [],
      },
    };
  }

  if (name.includes("cancel_scheduled_email")) {
    return {
      id: message.id,
      role: "agent",
      response: {
        kind: "summary",
        lead: "Done. The scheduled email was cancelled.",
        title: "Scheduled email cancelled",
        content: String(output?.message || "The scheduled email will not be sent."),
        citations: [],
      },
    };
  }

  if (name.includes("pause_automation") || name.includes("resume_automation") || name.includes("update_automation") || name.includes("delete_automation") || name.includes("create_automation")) {
    const action = name.includes("pause_automation") ? "paused" : name.includes("resume_automation") ? "resumed" : name.includes("delete_automation") ? "deleted" : name.includes("create_automation") ? "created" : "updated";
    return {
      id: message.id,
      role: "agent",
      response: {
        kind: "summary",
        lead: `Done. The automation was ${action}.`,
        title: "Inbox automation",
        content: String(output?.message || output?.name || `The automation was successfully ${action}.`),
        citations: [],
      },
    };
  }

  if (name.includes("archive_emails")) {
    const actionEmails = Array.isArray(output?.emails) ? output.emails.map(refFrom).filter(Boolean) as EmailRef[] : [];
    return {
      id: message.id,
      role: "agent",
      response: {
        kind: "email-list",
        lead: actionEmails.length === 1 ? "Done. Archived the email." : "Done. Archived the emails.",
        emails: actionEmails,
      },
    };
  }

  const parsedEmails = parseEmailListFromText(text);
  if (parsedEmails) {
    return {
      id: message.id,
      role: "agent",
      response: { kind: "email-list", lead: parsedEmails.lead || "", title: parsedEmails.title, emails: parsedEmails.emails },
    };
  }

  return { id: message.id, role: "agent", response: { kind: "text", content: text || "Done.", citations } };
}
export function storedMessagesToUI(messages: StoredAgentMessage[]): AgentUIMessage[] {
  const seen = new Map<string, number>();
  const result: AgentUIMessage[] = [];

  for (const message of messages) {
    const content: any = message.content;
    const baseId = String(message.id || content?.id || `message-${Date.now()}`);
    const count = seen.get(baseId) || 0;
    seen.set(baseId, count + 1);
    const id = count === 0 ? baseId : `${baseId}-${count}`;

    if (message.role === "user") {
      if (typeof content === "string") {
        result.push({ id, role: "user", parts: [{ type: "text", text: content }] });
      } else {
        const parts = normalizeParts(content);
        if (parts.length) result.push({ id, role: "user", parts });
      }
      continue;
    }

    if (message.role === "tool") {
      const toolName = String(message.tool_name || "");
      const toolCallId = String(message.tool_call_id || id);
      const output = message.tool_result ?? content;

      // Persisted tool results belong to the assistant message that contains
      // the matching tool call. Keep them together so the next follow-up can
      // be sent back to the agent as a valid UI message sequence.
      let owner = [...result].reverse().find(
        (candidate) => candidate.role === "assistant" &&
          candidate.parts.some((part: any) => part.toolCallId === toolCallId),
      );

      if (!owner) {
        owner = {
          id: `assistant-tool-${toolCallId}`,
          role: "assistant",
          parts: [],
        };
        result.push(owner);
      }

      const existing = owner.parts.find((part: any) => part.toolCallId === toolCallId);
      if (existing) {
        existing.state = "output-available";
        existing.toolName = toolName || existing.toolName;
        existing.output = output;
      } else {
        owner.parts.push({
          type: "tool-" + toolName,
          state: "output-available",
          toolCallId,
          toolName,
          input: message.tool_input ?? {},
          output,
        });
      }
      continue;
    }

    if (typeof content === "string") {
      result.push({ id, role: "assistant", parts: [{ type: "text", text: content }] });
      continue;
    }

    const parts = normalizeParts(content);
    if (parts.length) result.push({ id, role: "assistant", parts });
  }

  return result;
}
export async function streamAgentMessage(messages: AgentUIMessage[], conversationId?: string, path = "/agent/chat", signal?: AbortSignal, onEvent?: (event: any) => void) {
  const response = await request(path, { method: "POST", body: JSON.stringify({ conversationId, messages }), signal });
  if (!response.body) throw new Error("Agent returned an empty response");
  const reader = response.body.getReader(); const decoder = new TextDecoder(); let buffer = ""; const resultMessages = [...messages]; let current: AgentUIMessage | null = null; let approval: ApprovalRequest | undefined;
  const handle = (raw: string) => { const line = raw.trim(); if (!line || !line.startsWith("data:")) return; const payload = line.slice(5).trim(); if (!payload || payload === "[DONE]") return; let event: any; try { event = JSON.parse(payload); } catch { return; } onEvent?.(event);
    if (event.type === "text-start") { current = { id: String(event.id || "assistant-" + Date.now()), role: "assistant", parts: [{ type: "text", text: "" }] }; resultMessages.push(current); }
    else if (event.type === "text-delta") { if (!current) { current = { id: String(event.id || "assistant-" + Date.now()), role: "assistant", parts: [{ type: "text", text: "" }] }; resultMessages.push(current); } const p: any = current.parts.find((part) => part.type === "text"); if (p) p.text = String(p.text || "") + String(event.delta || ""); }
    else if (event.type === "tool-input-available" || event.type === "tool-call") {
      if (!current) {
        current = { id: String(event.messageId || "assistant-" + Date.now()), role: "assistant", parts: [{ type: "text", text: "" }] };
        resultMessages.push(current);
      }
      const toolName = String(event.toolName || "");
      const toolCallId = String(event.toolCallId || event.id || "");
      if (toolCallId) {
        current.parts.push({
          type: "tool-" + toolName,
          state: "input-available",
          toolCallId,
          toolName,
          input: event.input ?? event.args ?? {},
        });
      }
    }
    else if (event.type === "tool-output-available" || event.type === "tool-result") {
      const toolCallId = String(event.toolCallId || "");
      const rawOutput = event.output ?? event.result ?? event.value;
      let output = rawOutput;
      if (typeof output === "string") {
        try { output = JSON.parse(output); } catch {}
      }

      // Tool calls and their results must stay in the same assistant UI message.
      // Creating a second assistant message for a tool result produces an invalid
      // UI message sequence on the next request, which breaks follow-up questions.
      let ownerMessage = current;
      let existingPart: any = ownerMessage?.parts.find((item: any) => item.toolCallId === toolCallId);

      if (!existingPart && toolCallId) {
        for (let index = resultMessages.length - 1; index >= 0; index -= 1) {
          const candidate = resultMessages[index];
          const part = candidate.parts.find((item: any) => item.toolCallId === toolCallId);
          if (part) {
            ownerMessage = candidate;
            existingPart = part;
            break;
          }
        }
      }

      const toolName = String(
        event.toolName ||
        existingPart?.toolName ||
        (existingPart?.type ? String(existingPart.type).replace(/^tool-/, "") : "")
      );

      if (!ownerMessage) {
        ownerMessage = {
          id: String(event.messageId || "assistant-" + Date.now()),
          role: "assistant",
          parts: [],
        };
        resultMessages.push(ownerMessage);
      }

      if (existingPart) {
        existingPart.state = "output-available";
        existingPart.output = output;
        existingPart.toolName = toolName;
      } else {
        ownerMessage.parts.push({
          type: "tool-" + toolName,
          state: "output-available",
          toolCallId,
          toolName,
          input: event.input ?? {},
          output,
        });
      }
    }
    else if (event.type === "tool-approval-request") {
      if (event.approvalId) {
        const approvalId = String(event.approvalId);
        const toolName = String(event.toolName || "");
        const toolCallId = event.toolCallId ? String(event.toolCallId) : "";
        approval = { approvalId, toolName, input: event.input, toolCallId: toolCallId || undefined };

        if (!current) {
          current = { id: String(event.messageId || "assistant-" + Date.now()), role: "assistant", parts: [{ type: "text", text: "" }] };
          resultMessages.push(current);
        }

        const existing = current.parts.find((part: any) => part.toolCallId === toolCallId);
        if (existing) {
          Object.assign(existing, {
            state: "approval-requested",
            approval: { id: approvalId },
            toolName,
            input: event.input ?? existing.input ?? {},
          });
        } else {
          current.parts.push({
            type: "tool-" + toolName,
            state: "approval-requested",
            toolCallId,
            toolName,
            input: event.input ?? {},
            approval: { id: approvalId },
          });
        }
      }
    }
    else if (event.type === "finish") current = null;
    else if (event.type === "error") { current = null; resultMessages.push({ id: "error-" + Date.now(), role: "assistant", parts: [{ type: "text", text: String(event.errorText || event.message || "Agent request failed") }] }); }
  };
  while (true) { const chunk = await reader.read(); if (chunk.done) break; buffer += decoder.decode(chunk.value, { stream: true }); const lines = buffer.split("\n"); buffer = lines.pop() || ""; lines.forEach(handle); } if (buffer) handle(buffer);
  return { messages: resultMessages, approval, requestId: response.headers.get("X-Request-Id") || undefined, conversationId: response.headers.get("X-Conversation-Id") || conversationId };
}
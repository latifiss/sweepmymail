import { Request, Response } from "express";
import gmailService from "../services/gmailService";
import { unsubscribeFromLink } from "../services/unsubscribeService";
import {
  getEmailByMessageId,
  getEmailsBySenderLike,
  markEmailsArchived,
  upsertSubscription,
} from "../repositories/dataRepository";
import { applyAllCategoriesForUser } from "../services/categoryService";
import { applyAllPriorityKeywordsForUser } from "../services/priorityService";
import { enforceBatchSize, getSubscriptionContext, TierLimitError } from "../services/subscriptionService";
import { env } from "../config/env";
import { reserveAiCredit } from "../services/billingService";

function toApiError(err: any) {
  const details = err?.response?.data || err?.errors || err?.stack || undefined;
  const rawMessage = err?.message || String(err);
  const detailsText = typeof details === "string" ? details : JSON.stringify(details || {});
  const combined = `${rawMessage} ${detailsText}`.toLowerCase();

  if (combined.includes("insufficientpermissions") || combined.includes("insufficient permissions")) {
    return {
      status: 403,
      error:
        "Gmail permission missing. Please sign in with Google again to grant mail.google.com access, then retry.",
      details,
    };
  }

  if (combined.includes("invalid label name")) {
    return {
      status: 400,
      error: "Invalid Gmail label name generated for sender.",
      details,
    };
  }

  return {
    status: 500,
    error: rawMessage,
    details,
  };
}

function requiredString(value: unknown, field: string) {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${field} is required`);
  return value.trim();
}

function recipientList(value: unknown, field = "to") {
  if (!Array.isArray(value) || value.length < 1 || value.length > 20) {
    throw new Error(`${field} must contain between 1 and 20 recipients`);
  }
  return value.map((item) => requiredString(item, field));
}

function emailInput(body: any) {
  return {
    to: recipientList(body?.to),
    cc: Array.isArray(body?.cc) ? body.cc.map((item: unknown) => requiredString(item, "cc")) : undefined,
    bcc: Array.isArray(body?.bcc) ? body.bcc.map((item: unknown) => requiredString(item, "bcc")) : undefined,
    subject: requiredString(body?.subject, "subject"),
    body: requiredString(body?.body, "body"),
    threadId: typeof body?.threadId === "string" && body.threadId.trim() ? body.threadId.trim() : undefined,
    inReplyTo: typeof body?.inReplyTo === "string" && body.inReplyTo.trim() ? body.inReplyTo.trim() : undefined,
    references: typeof body?.references === "string" && body.references.trim() ? body.references.trim() : undefined,
  };
}

export const fetchAndGetEmails = async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  try {
    const { limits } = await getSubscriptionContext(userId);
    const emails = await gmailService.fetchGmailMessagesAndSave(userId, true, limits.maxFetchPerSync);
    await applyAllCategoriesForUser(userId);
    await applyAllPriorityKeywordsForUser(userId);
    res.json({ ok: true, count: emails.length, emails });
  } catch (err: any) {
    if (err instanceof TierLimitError) {
      return res.status(err.status).json({ ok: false, error: err.message });
    }
    res.status(500).json({ ok: false, error: err.message || err });
  }
};

export const getGroupedEmails = async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  try {
    const grouped = await gmailService.getGroupedEmails(userId, 200);
    res.json({ ok: true, groups: grouped });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message || err });
  }
};

export const getFullEmail = async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  try {
    const message = await gmailService.getFullMessageForUser(userId, requiredString(req.params.messageId, "messageId"));
    res.json({ ok: true, email: message });
  } catch (err: any) {
    const parsed = toApiError(err);
    res.status(parsed.status).json({ ok: false, error: parsed.error, details: parsed.details });
  }
};

export const generateEmail = async (req: Request, res: Response) => {
  try {
    if (!env.OPENROUTER_API_KEY) return res.status(500).json({ ok: false, error: "AI generation is not configured" });

    const instruction = requiredString(req.body?.instruction, "instruction");
    const recipientContext = typeof req.body?.recipientContext === "string" ? req.body.recipientContext.trim() : "";
    await reserveAiCredit((req as any).user.id as string);
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: env.AGENT_MODEL,
        messages: [
          {
            role: "system",
            content: "Write professional email drafts. Return valid JSON only with exactly two string fields: subject and body. Do not include markdown fences or commentary.",
          },
          {
            role: "user",
            content: `Instruction: ${instruction}\nRecipient context: ${recipientContext || "None"}`,
          },
        ],
        response_format: { type: "json_object" },
      }),
    });

    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      return res.status(response.status).json({
        ok: false,
        error: payload?.error?.message || "AI generation failed",
      });
    }

    const raw = payload?.choices?.[0]?.message?.content;
    let parsed: any;
    try {
      parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    } catch {
      return res.status(502).json({ ok: false, error: "AI returned an invalid email draft" });
    }

    if (typeof parsed?.subject !== "string" || typeof parsed?.body !== "string") {
      return res.status(502).json({ ok: false, error: "AI returned an incomplete email draft" });
    }

    return res.json({ ok: true, subject: parsed.subject.trim(), body: parsed.body.trim() });
  } catch (err: any) {
    const status = err?.status === 402 ? 402 : 502;
    return res.status(status).json({ ok: false, code: err?.code || "AI_GENERATION_FAILED", error: err?.message || "AI generation failed" });
  }
};

export const createDraft = async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  try {
    const result = await gmailService.createDraftForUser(userId, emailInput(req.body));
    res.status(201).json({ ok: true, draft: result });
  } catch (err: any) {
    const parsed = toApiError(err);
    res.status(parsed.status).json({ ok: false, error: parsed.error, details: parsed.details });
  }
};

export const updateDraft = async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  try {
    const draftId = requiredString(req.params.draftId, "draftId");
    const result = await gmailService.updateDraftForUser(userId, draftId, emailInput(req.body));
    res.json({ ok: true, draft: result });
  } catch (err: any) {
    const parsed = toApiError(err);
    res.status(parsed.status).json({ ok: false, error: parsed.error, details: parsed.details });
  }
};

export const sendEmail = async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  try {
    const result = await gmailService.sendMessageForUser(userId, emailInput(req.body));
    res.json({ ok: true, result });
  } catch (err: any) {
    const parsed = toApiError(err);
    res.status(parsed.status).json({ ok: false, error: parsed.error, details: parsed.details });
  }
};

export const sendDraft = async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  try {
    const result = await gmailService.sendDraftForUser(userId, requiredString(req.params.draftId, "draftId"));
    res.json({ ok: true, result });
  } catch (err: any) {
    const parsed = toApiError(err);
    res.status(parsed.status).json({ ok: false, error: parsed.error, details: parsed.details });
  }
};

export const unsubscribe = async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const { messageId, unsubscribeLink, sender } = req.body as { messageId?: string; unsubscribeLink?: string; sender?: string };

  try {
    let link = unsubscribeLink;
    if (!link && messageId) {
      const msg = await getEmailByMessageId((req as any).user.id, messageId);
      link = msg?.unsubscribe_link || undefined;
    }

    if (!link && sender) {
      const msgs = await getEmailsBySenderLike(userId, sender, 50);
      const withUnsub = msgs.find((m) => !!m.unsubscribe_link);
      link = withUnsub?.unsubscribe_link || undefined;
    }

    if (!link && !sender) {
      return res.status(400).json({ ok: false, error: "Provide unsubscribeLink, messageId or sender" });
    }
    if (!link) {
      return res.status(404).json({ ok: false, error: "No unsubscribe link found for this sender" });
    }

    const user = (req as any).user;
    const fromEmail = user.email || undefined;

    const result = await unsubscribeFromLink(link || "", fromEmail || "");

    if (sender) {
      await upsertSubscription({
        user_id: (req as any).user.id,
        sender,
        unsubscribed: result.success,
        unsubscribed_at: result.success ? new Date().toISOString() : null,
      });
    }

    res.json({ ok: true, result });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message || err });
  }
};

export const rollup = async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const { sender } = req.body as { sender: string };

  if (!sender) return res.status(400).json({ ok: false, error: "sender required" });

  try {
    await upsertSubscription({
      user_id: userId,
      sender,
      rolled_up: true,
      rolled_up_at: new Date().toISOString(),
    });

    const { labelId, labelName } = await gmailService.ensureLabelForUser(userId, sender);

    const ids = await gmailService.getMessageIdsForSender(userId, sender);
    if (ids.length) {
      await gmailService.modifyMessagesForUser(userId, ids, [labelId], ["INBOX"]);
      await markEmailsArchived((req as any).user.id, ids);
    }

    res.json({ ok: true, rolledUp: true, labelName, labeledCount: ids.length, archivedCount: ids.length });
  } catch (err: any) {
    const parsed = toApiError(err);
    res.status(parsed.status).json({ ok: false, error: parsed.error, details: parsed.details });
  }
};

export const batchDelete = async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const { messageIds } = req.body as { messageIds: string[] };
  if (!messageIds || !Array.isArray(messageIds) || !messageIds.length) {
    return res.status(400).json({ ok: false, error: "messageIds array required" });
  }

  try {
    const { subscription, limits } = await getSubscriptionContext(userId);
    enforceBatchSize(messageIds.length, limits.maxDeleteBatch, subscription.tier);
    const result = await gmailService.batchDeleteMessagesForUser(userId, messageIds);
    res.json({ ok: true, result });
  } catch (err: any) {
    if (err instanceof TierLimitError) {
      return res.status(err.status).json({ ok: false, error: err.message });
    }
    const parsed = toApiError(err);
    res.status(parsed.status).json({ ok: false, error: parsed.error, details: parsed.details });
  }
};

export const getBySender = async (req: Request, res: Response) => {
  const sender = req.query.sender as string;
  if (!sender) return res.status(400).json({ ok: false, error: "sender query required" });

  const userId = (req as any).user.id;
  try {
    const msgs = await getEmailsBySenderLike((req as any).user.id, sender, 200);
    res.json({ ok: true, count: msgs.length, messages: msgs });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message || err });
  }
};

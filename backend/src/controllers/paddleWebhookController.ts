import crypto from "node:crypto";
import { Request, Response } from "express";
import { env } from "../config/env";
import { applyPaddleSubscriptionEvent, applyPaddleTransactionCompletedEvent } from "../services/billingService";
import { pool } from "../auth/auth";

function verifyPaddleSignature(rawBody: Buffer, header: string, secret: string) {
  const parts = Object.fromEntries(header.split(";").map((part) => {
    const [key, value] = part.trim().split("=");
    return [key, value];
  }));
  const timestamp = parts.ts;
  const signature = parts.h1;
  if (!timestamp || !signature || !/^\d+$/.test(timestamp)) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const expected = crypto.createHmac("sha256", secret).update(`${timestamp}:${rawBody.toString("utf8")}`).digest("hex");
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(signature, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function handlePaddleWebhook(req: Request, res: Response) {
  if (!env.PADDLE_WEBHOOK_SECRET) return res.status(503).json({ ok: false, error: "Paddle webhook is not configured." });
  if (!Buffer.isBuffer(req.body)) return res.status(400).json({ ok: false, error: "Expected raw webhook body." });
  const signature = req.header("paddle-signature") || "";
  if (!verifyPaddleSignature(req.body, signature, env.PADDLE_WEBHOOK_SECRET)) {
    return res.status(401).json({ ok: false, error: "Invalid Paddle webhook signature." });
  }
  let event: any;
  try { event = JSON.parse(req.body.toString("utf8")); }
  catch { return res.status(400).json({ ok: false, error: "Invalid JSON payload." }); }
  const eventId = String(event?.event_id || "");
  const eventType = String(event?.event_type || "");
  if (!eventId || !eventType) return res.status(400).json({ ok: false, error: "Missing Paddle event metadata." });

  try {
    const previouslyProcessed = await pool.query("select 1 from paddle_webhook_events where event_id=$1", [eventId]);
    if (previouslyProcessed.rowCount) return res.status(200).json({ ok: true, duplicate: true });
    if (eventType.startsWith("subscription.")) {
      await applyPaddleSubscriptionEvent(event);
    } else if (eventType === "transaction.completed") {
      await applyPaddleTransactionCompletedEvent(event);
    }
    await pool.query(
      "insert into paddle_webhook_events (event_id,event_type,occurred_at) values ($1,$2,$3) on conflict (event_id) do nothing",
      [eventId, eventType, event?.occurred_at || null],
    );
    return res.status(200).json({ ok: true, eventType });
  } catch (error) {
    console.error("[billing] Paddle webhook processing failed:", error);
    return res.status(500).json({ ok: false, error: "Unable to process Paddle event." });
  }
}

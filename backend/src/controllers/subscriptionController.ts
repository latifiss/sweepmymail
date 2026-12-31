import { Request, Response } from "express";
import { createPaddleCheckout, createPaddlePortalSession, getBillingOverview, type BillingTier } from "../services/billingService";

const paidTiers = new Set(["starter", "growth", "pro"]);

export async function getMySubscription(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    return res.json({ ok: true, ...(await getBillingOverview(user.id)) });
  } catch (error) {
    console.error("[billing] Failed to load account billing:", error);
    return res.status(503).json({ ok: false, error: "Billing information is temporarily unavailable." });
  }
}

export async function createSubscriptionCheckout(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const tier = String(req.body?.tier || "").toLowerCase() as BillingTier;
    if (!paidTiers.has(tier)) return res.status(400).json({ ok: false, error: "Choose a valid paid plan." });
    const current = await getBillingOverview(user.id);
    if (current.subscription.tier !== "free" && current.subscription.paddleSubscriptionId) {
      return res.status(409).json({ ok: false, error: "You already have a paid subscription. Use Manage subscription to change or cancel your plan." });
    }
    const checkout = await createPaddleCheckout({ id: user.id, email: user.email }, tier as Exclude<BillingTier, "free">);
    return res.json({ ok: true, ...checkout });
  } catch (error: any) {
    console.error("[billing] Checkout creation failed:", error);
    return res.status(503).json({ ok: false, error: error.message || "Unable to start checkout." });
  }
}

export async function createCustomerPortal(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    return res.json({ ok: true, ...(await createPaddlePortalSession(user.id)) });
  } catch (error: any) {
    return res.status(409).json({ ok: false, error: error.message || "Unable to open billing portal." });
  }
}

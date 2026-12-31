import { pool } from "../auth/auth";
import { env } from "../config/env";

export type BillingTier = "free" | "starter" | "growth" | "pro";
export type BillingStatus = "active" | "past_due" | "canceled" | "paused" | "inactive";

export const BILLING_PLANS = {
  free: { id: "free", name: "Free", price: 0, monthlyCredits: 50, maxFetchPerSync: 100, maxDeleteBatch: 50, maxCategories: 1, maxPriorityKeywords: 2 },
  starter: { id: "starter", name: "Starter", price: 7, monthlyCredits: 300, maxFetchPerSync: 200, maxDeleteBatch: 150, maxCategories: 5, maxPriorityKeywords: 10 },
  growth: { id: "growth", name: "Growth", price: 15, monthlyCredits: 1200, maxFetchPerSync: 500, maxDeleteBatch: 500, maxCategories: 20, maxPriorityKeywords: 40 },
  pro: { id: "pro", name: "Pro", price: 29, monthlyCredits: 3500, maxFetchPerSync: 1200, maxDeleteBatch: 2000, maxCategories: 100, maxPriorityKeywords: 200 },
} as const;

const priceIds: Record<Exclude<BillingTier, "free">, string> = {
  starter: env.PADDLE_PRICE_ID_STARTER,
  growth: env.PADDLE_PRICE_ID_GROWTH,
  pro: env.PADDLE_PRICE_ID_PRO,
};

function isPaidAccess(status: BillingStatus, periodEnd?: string | null) {
  const periodIsCurrent = Boolean(periodEnd && new Date(periodEnd).getTime() > Date.now());
  if (status === "active") return !periodEnd || periodIsCurrent;
  return (status === "canceled" || status === "past_due") && periodIsCurrent;
}

export async function getBillingOverview(userId: string) {
  const [subscriptionResult, usageResult] = await Promise.all([
    pool.query<any>("select tier,status,paddle_customer_id,paddle_subscription_id,paddle_price_id,current_period_start,current_period_end,cancel_at_period_end from billing_subscriptions where user_id=$1", [userId]),
    pool.query<any>("select used_credits,credit_limit,period_start from billing_usage_monthly where user_id=$1 and period_start=date_trunc('month',now())::date", [userId]),
  ]);
  const row = subscriptionResult.rows[0];
  const status = (row?.status || "active") as BillingStatus;
  const storedTier = (row?.tier || "free") as BillingTier;
  const tier: BillingTier = storedTier !== "free" && isPaidAccess(status, row?.current_period_end) ? storedTier : "free";
  const plan = BILLING_PLANS[tier];
  const usage = usageResult.rows[0];
  const usedCredits = Number(usage?.used_credits || 0);
  const creditLimit = plan.monthlyCredits;
  const remainingCredits = Math.max(0, creditLimit - usedCredits);
  const usagePercent = creditLimit ? Math.min(100, Math.round((usedCredits / creditLimit) * 100)) : 100;
  return {
    subscription: {
      tier,
      status,
      paddleCustomerId: row?.paddle_customer_id || null,
      paddleSubscriptionId: row?.paddle_subscription_id || null,
      currentPeriodStart: row?.current_period_start || null,
      currentPeriodEnd: row?.current_period_end || null,
      cancelAtPeriodEnd: Boolean(row?.cancel_at_period_end),
    },
    plan,
    usage: { usedCredits, creditLimit, remainingCredits, usagePercent, periodStart: usage?.period_start || new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10), warning: usagePercent >= 70 && usagePercent < 100, exhausted: remainingCredits <= 0 },
    plans: Object.values(BILLING_PLANS),
  };
}

export class AiCreditsExhaustedError extends Error {
  status = 402;
  code = "AI_CREDITS_EXHAUSTED";
  constructor(public readonly tier: BillingTier, public readonly used: number, public readonly limit: number) {
    super("You've used all your AI credits for this month. Upgrade your plan to continue using the AI assistant.");
  }
}

export async function reserveAiCredit(userId: string) {
  const overview = await getBillingOverview(userId);
  const limit = overview.plan.monthlyCredits;
  const result = await pool.query<{ used_credits: number }>(
    `insert into billing_usage_monthly (user_id,period_start,used_credits,credit_limit)
     values ($1,date_trunc('month',now())::date,1,$2)
     on conflict (user_id,period_start) do update
       set used_credits=billing_usage_monthly.used_credits+1,
           credit_limit=excluded.credit_limit,
           updated_at=now()
       where billing_usage_monthly.used_credits < excluded.credit_limit
     returning used_credits`,
    [userId, limit],
  );
  if (!result.rows[0]) throw new AiCreditsExhaustedError(overview.subscription.tier, overview.usage.usedCredits, limit);
  return { used: Number(result.rows[0].used_credits), limit, tier: overview.subscription.tier };
}

export async function createPaddleCheckout(user: { id: string; email: string }, tier: Exclude<BillingTier, "free">) {
  if (!env.PADDLE_API_KEY) throw new Error("Paddle billing is not configured yet. Add PADDLE_API_KEY to the backend environment.");
  const priceId = priceIds[tier];
  if (!priceId) throw new Error(`PADDLE_PRICE_ID_${tier.toUpperCase()} is not configured.`);
  const response = await fetch(`${env.PADDLE_API_BASE_URL}/transactions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.PADDLE_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      items: [{ price_id: priceId, quantity: 1 }],
      collection_mode: "automatic",
      custom_data: { user_id: user.id, tier, product: "mymagicmail" },
    }),
  });
  const payload = await response.json() as any;
  if (!response.ok) throw new Error(payload?.error?.detail || payload?.error?.message || "Unable to create Paddle checkout.");
  const transaction = payload?.data;
  const checkoutUrl = transaction?.checkout?.url;
  if (!checkoutUrl || typeof checkoutUrl !== "string") throw new Error("Paddle did not return a checkout URL. Check your Paddle default payment link configuration.");
  return { transactionId: transaction.id as string, checkoutUrl };
}

export async function createPaddlePortalSession(userId: string) {
  if (!env.PADDLE_API_KEY) throw new Error("Paddle billing is not configured yet.");
  const result = await pool.query<{ paddle_customer_id: string; paddle_subscription_id: string }>("select paddle_customer_id,paddle_subscription_id from billing_subscriptions where user_id=$1", [userId]);
  const customerId = result.rows[0]?.paddle_customer_id;
  if (!customerId) throw new Error("No paid Paddle subscription is linked to this account yet.");
  const subscriptionId = result.rows[0]?.paddle_subscription_id;
  const response = await fetch(`${env.PADDLE_API_BASE_URL}/customers/${encodeURIComponent(customerId)}/portal-sessions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.PADDLE_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(subscriptionId ? { subscription_ids: [subscriptionId] } : {}),
  });
  const payload = await response.json() as any;
  if (!response.ok) throw new Error(payload?.error?.detail || payload?.error?.message || "Unable to open billing portal.");
  const url = payload?.data?.urls?.subscriptions?.[0]?.view_subscription || payload?.data?.urls?.general?.overview;
  if (!url) throw new Error("Paddle did not return a customer portal URL.");
  return { url };
}

export function tierFromPaddlePrice(priceId?: string | null): BillingTier {
  if (priceId && priceId === env.PADDLE_PRICE_ID_STARTER) return "starter";
  if (priceId && priceId === env.PADDLE_PRICE_ID_GROWTH) return "growth";
  if (priceId && priceId === env.PADDLE_PRICE_ID_PRO) return "pro";
  return "free";
}

export async function applyPaddleSubscriptionEvent(event: any) {
  const data = event?.data || {};
  const customData = data.custom_data || {};
  const subscriptionId = data.id || data.subscription_id;
  const existing = subscriptionId
    ? await pool.query<{ user_id: string }>("select user_id from billing_subscriptions where paddle_subscription_id=$1 or ($2::text is not null and paddle_customer_id=$2) limit 1", [subscriptionId, data.customer_id || null])
    : { rows: [] as { user_id: string }[] };
  const userId = customData.user_id || existing.rows[0]?.user_id;
  if (!userId) throw new Error("Paddle subscription event is missing the associated user_id.");
  const priceId = data.items?.[0]?.price?.id || data.items?.[0]?.price_id || null;
  const tier = tierFromPaddlePrice(priceId);
  const rawStatus = String(data.status || event.event_type?.split(".").pop() || "").toLowerCase();
  const status: BillingStatus = rawStatus === "active" ? "active" : rawStatus === "past_due" ? "past_due" : rawStatus === "canceled" || rawStatus === "cancelled" ? "canceled" : rawStatus === "paused" ? "paused" : "inactive";
  const periodEnd = data.current_billing_period?.ends_at || data.next_billed_at || data.ends_at || null;
  const periodStart = data.current_billing_period?.starts_at || data.started_at || null;
  const cancelAtPeriodEnd = Boolean(data.scheduled_change?.action === "cancel");
  await pool.query(
    `insert into billing_subscriptions (user_id,tier,status,paddle_customer_id,paddle_subscription_id,paddle_price_id,current_period_start,current_period_end,cancel_at_period_end,canceled_at,last_event_occurred_at,updated_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,case when $3='canceled' then now() else null end,$10,now())
     on conflict (user_id) do update set tier=excluded.tier,status=excluded.status,paddle_customer_id=coalesce(excluded.paddle_customer_id,billing_subscriptions.paddle_customer_id),paddle_subscription_id=coalesce(excluded.paddle_subscription_id,billing_subscriptions.paddle_subscription_id),paddle_price_id=coalesce(excluded.paddle_price_id,billing_subscriptions.paddle_price_id),current_period_start=coalesce(excluded.current_period_start,billing_subscriptions.current_period_start),current_period_end=coalesce(excluded.current_period_end,billing_subscriptions.current_period_end),cancel_at_period_end=excluded.cancel_at_period_end,canceled_at=case when excluded.status='canceled' then now() else null end,last_event_occurred_at=excluded.last_event_occurred_at,updated_at=now()
     where billing_subscriptions.last_event_occurred_at is null or excluded.last_event_occurred_at is null or excluded.last_event_occurred_at >= billing_subscriptions.last_event_occurred_at`,
    [userId, tier, status, data.customer_id || null, subscriptionId || null, priceId, periodStart, periodEnd, cancelAtPeriodEnd, event?.occurred_at || new Date().toISOString()],
  );
}

export async function applyPaddleTransactionCompletedEvent(event: any) {
  const data = event?.data || {};
  const userId = data.custom_data?.user_id;
  const subscriptionId = data.subscription_id;
  if (!userId || !subscriptionId) return;
  const priceId = data.items?.[0]?.price?.id || data.items?.[0]?.price_id || null;
  const tier = tierFromPaddlePrice(priceId);
  await pool.query(
    `insert into billing_subscriptions (user_id,tier,status,paddle_customer_id,paddle_subscription_id,paddle_price_id,current_period_start,current_period_end,last_event_occurred_at,updated_at)
     values ($1,$2,'active',$3,$4,$5,$6,$7,$8,now())
     on conflict (user_id) do update set tier=excluded.tier,status='active',paddle_customer_id=coalesce(excluded.paddle_customer_id,billing_subscriptions.paddle_customer_id),paddle_subscription_id=coalesce(excluded.paddle_subscription_id,billing_subscriptions.paddle_subscription_id),paddle_price_id=coalesce(excluded.paddle_price_id,billing_subscriptions.paddle_price_id),current_period_start=coalesce(excluded.current_period_start,billing_subscriptions.current_period_start),current_period_end=coalesce(excluded.current_period_end,billing_subscriptions.current_period_end),last_event_occurred_at=excluded.last_event_occurred_at,updated_at=now()
     where billing_subscriptions.last_event_occurred_at is null or excluded.last_event_occurred_at >= billing_subscriptions.last_event_occurred_at`,
    [userId, tier, data.customer_id || null, subscriptionId, priceId, data.billing_period?.starts_at || null, data.billing_period?.ends_at || null, event?.occurred_at || new Date().toISOString()],
  );
}

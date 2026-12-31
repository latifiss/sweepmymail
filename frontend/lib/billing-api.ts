const backendUrl = () => process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:7000";

export type BillingOverview = {
  ok?: boolean;
  subscription: { tier: "free" | "starter" | "growth" | "pro"; status: string; paddleCustomerId: string | null; paddleSubscriptionId: string | null; currentPeriodStart: string | null; currentPeriodEnd: string | null; cancelAtPeriodEnd: boolean };
  plan: { id: string; name: string; price: number; monthlyCredits: number; maxFetchPerSync: number; maxDeleteBatch: number; maxCategories: number; maxPriorityKeywords: number };
  usage: { usedCredits: number; creditLimit: number; remainingCredits: number; usagePercent: number; warning: boolean; exhausted: boolean; periodStart: string };
};

async function billingRequest(path: string, init?: RequestInit) {
  const response = await fetch(backendUrl() + path, {
    ...init,
    credentials: "include",
    cache: "no-store",
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload?.error || payload?.message || "Billing request failed.");
  return payload;
}

export async function getBillingOverview() {
  return billingRequest("/subscriptions/me") as Promise<BillingOverview>;
}

export async function startBillingCheckout(tier: "starter" | "growth" | "pro") {
  return billingRequest("/subscriptions/checkout", { method: "POST", body: JSON.stringify({ tier }) }) as Promise<{ checkoutUrl: string; transactionId: string }>;
}

export async function openBillingPortal() {
  return billingRequest("/subscriptions/portal", { method: "POST", body: JSON.stringify({}) }) as Promise<{ url: string }>;
}

import { getBillingOverview } from "./billingService";
import type { BillingTier } from "./billingService";

export type SubscriptionTierId = BillingTier;
export type SubscriptionTierLimits = {
  maxFetchPerSync: number;
  maxDeleteBatch: number;
  maxCategories: number;
  maxPriorityKeywords: number;
};

export const SUBSCRIPTION_TIER_LIMITS: Record<SubscriptionTierId, SubscriptionTierLimits> = {
  free: { maxFetchPerSync: 100, maxDeleteBatch: 50, maxCategories: 1, maxPriorityKeywords: 2 },
  starter: { maxFetchPerSync: 200, maxDeleteBatch: 150, maxCategories: 5, maxPriorityKeywords: 10 },
  growth: { maxFetchPerSync: 500, maxDeleteBatch: 500, maxCategories: 20, maxPriorityKeywords: 40 },
  pro: { maxFetchPerSync: 1200, maxDeleteBatch: 2000, maxCategories: 100, maxPriorityKeywords: 200 },
};

export class TierLimitError extends Error {
  status = 403;
  code = "PLAN_LIMIT_REACHED";
}

export async function getSubscriptionContext(userId: string) {
  const billing = await getBillingOverview(userId);
  return {
    subscription: { user_id: userId, tier: billing.subscription.tier, status: billing.subscription.status },
    limits: SUBSCRIPTION_TIER_LIMITS[billing.subscription.tier],
  };
}

export function enforceMaxCount(currentCount: number, maxCount: number, entityName: string, tier: SubscriptionTierId) {
  if (currentCount >= maxCount) throw new TierLimitError(`${entityName} limit reached on the ${tier} plan (${maxCount}). Upgrade to add more.`);
}

export function enforceBatchSize(batchSize: number, maxBatchSize: number, tier: SubscriptionTierId) {
  if (batchSize > maxBatchSize) throw new TierLimitError(`This action exceeds your ${tier} plan limit (${maxBatchSize} items per request). Upgrade to continue.`);
}

export type SubscriptionTierId = "free" | "starter" | "growth" | "pro";

export type SubscriptionTier = {
  id: SubscriptionTierId;
  name: string;
  priceLabel: string;
  frequency: string;
  description: string;
  monthlyCredits: number;
  highlights: string[];
};

export const subscriptionTiers: SubscriptionTier[] = [
  { id: "free", name: "Free", priceLabel: "$0", frequency: "forever", description: "A simple way to get your inbox under control.", monthlyCredits: 50, highlights: ["50 AI credits each month", "100 emails per sync", "1 custom category", "2 priority keywords", "Bulk delete up to 50 emails"] },
  { id: "starter", name: "Starter", priceLabel: "$7", frequency: "per month", description: "For personal inboxes and everyday AI assistance.", monthlyCredits: 300, highlights: ["300 AI credits each month", "200 emails per sync", "5 custom categories", "10 priority keywords", "Bulk delete up to 150 emails"] },
  { id: "growth", name: "Growth", priceLabel: "$15", frequency: "per month", description: "For busy inboxes and more frequent AI workflows.", monthlyCredits: 1200, highlights: ["1,200 AI credits each month", "500 emails per sync", "20 custom categories", "40 priority keywords", "Bulk delete up to 500 emails"] },
  { id: "pro", name: "Pro", priceLabel: "$29", frequency: "per month", description: "For power users who want the most room to work.", monthlyCredits: 3500, highlights: ["3,500 AI credits each month", "1,200 emails per sync", "100 custom categories", "200 priority keywords", "Bulk delete up to 2,000 emails"] },
];

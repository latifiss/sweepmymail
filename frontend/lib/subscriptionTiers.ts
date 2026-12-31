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
  { id: "free", name: "Free", priceLabel: "$0", frequency: "forever", description: "A simple way to get your inbox under control.", monthlyCredits: 50, highlights: ["50 AI credits each month", "100 emails per sync", "1 custom category", "2 priority keywords", "Core inbox cleanup"] },
  { id: "starter", name: "Starter", priceLabel: "$7", frequency: "per month", description: "For personal inboxes and everyday AI assistance.", monthlyCredits: 300, highlights: ["300 AI credits each month", "10,000 emails per month", "5 custom categories", "10 priority keywords", "Email cleanup and AI assistant"] },
  { id: "growth", name: "Growth", priceLabel: "$15", frequency: "per month", description: "For busy inboxes and more frequent AI workflows.", monthlyCredits: 1200, highlights: ["1,200 AI credits each month", "50,000 emails per month", "20 custom categories", "40 priority keywords", "Daily summaries and automations"] },
  { id: "pro", name: "Pro", priceLabel: "$29", frequency: "per month", description: "For power users who want the most room to work.", monthlyCredits: 3500, highlights: ["3,500 AI credits each month", "200,000 emails per month", "100 custom categories", "200 priority keywords", "Priority processing and support"] },
];

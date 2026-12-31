"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FreeIcon, ProIcon, SuperIcon } from "@/public/icons/svg";
import { getBetterAuthSession } from "@/lib/auth-session";
import { getBillingOverview, openBillingPortal, startBillingCheckout, type BillingOverview } from "@/lib/billing-api";
import { subscriptionTiers, type SubscriptionTierId } from "@/lib/subscriptionTiers";

const icons = { free: FreeIcon, starter: ProIcon, growth: ProIcon, pro: SuperIcon };

export default function PricingPage() {
  const router = useRouter();
  const [billing, setBilling] = useState<BillingOverview | null>(null);
  const [loading, setLoading] = useState<SubscriptionTierId | "portal" | null>(null);
  const [error, setError] = useState("");
  const [signedIn, setSignedIn] = useState(false);

  const refresh = useCallback(async () => {
    const session = await getBetterAuthSession();
    setSignedIn(Boolean(session?.user));
    if (session?.user) {
      try { setBilling(await getBillingOverview()); } catch { setBilling(null); }
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const choosePlan = async (tier: SubscriptionTierId) => {
    if (tier === "free") { router.push(signedIn ? "/chat" : "/login"); return; }
    if (!signedIn) { router.push("/login?next=/pricing"); return; }
    if (billing?.subscription.tier !== "free" && billing?.subscription.paddleSubscriptionId) {
      await manageBilling();
      return;
    }
    setError(""); setLoading(tier);
    try {
      const result = await startBillingCheckout(tier);
      window.location.assign(result.checkoutUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to start checkout.");
      setLoading(null);
    }
  };

  const manageBilling = async () => {
    setError(""); setLoading("portal");
    try {
      const result = await openBillingPortal();
      window.location.assign(result.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to open billing settings.");
      setLoading(null);
    }
  };

  return (
    <main className="pricing-page">
      <div className="pricing-page__inner">
        <h1 className="pricing-page__title">Plans that grow with your inbox</h1>
        <p className="pricing-page__subtitle">Simple monthly pricing. No free trial. Every paid plan includes a monthly allowance of AI credits.</p>
        {billing && <div className="pricing-current-plan"><div><strong>Your plan: {billing.plan.name}</strong><span>{billing.usage.remainingCredits.toLocaleString()} of {billing.usage.creditLimit.toLocaleString()} AI credits remaining this month</span></div>{billing.subscription.tier !== "free" && <button type="button" onClick={manageBilling} disabled={loading === "portal"}>{loading === "portal" ? "Opening…" : "Manage subscription"}</button>}</div>}
        {error && <p className="pricing-error" role="alert">{error}</p>}
        <div className="pricing-page__grid">
          {subscriptionTiers.map((plan) => {
            const Icon = icons[plan.id];
            const isCurrent = billing?.subscription.tier === plan.id;
            return (
              <article key={plan.id} className={`pricing-card pricing-card--${plan.id}${plan.id === "growth" ? " pricing-card--featured" : ""}`}>
                <header className="pricing-card__badge"><Icon /><span>{plan.name}</span>{plan.id === "growth" && <small>POPULAR</small>}</header>
                <div className="pricing-card__price-row"><span className="pricing-card__price">{plan.priceLabel}</span><span className="pricing-card__period">{plan.frequency}</span></div>
                <p className="pricing-card__description">{plan.description}</p>
                <div className="pricing-card__credits"><strong>{plan.monthlyCredits.toLocaleString()}</strong><span>AI credits / month</span></div>
                <ul className="pricing-card__features">{plan.highlights.map((feature) => <li key={feature} className="pricing-card__feature"><span className="pricing-card__icon pricing-card__icon--dots" /><span className="pricing-card__feature-label">{feature}</span></li>)}</ul>
                <footer className="pricing-card__action"><button type="button" className="pricing-card__button" disabled={Boolean(loading) || isCurrent} onClick={() => void choosePlan(plan.id)}>{loading === plan.id ? "Preparing checkout…" : isCurrent ? "Current plan" : plan.id === "free" ? "Continue with Free" : "Choose " + plan.name}</button></footer>
              </article>
            );
          })}
        </div>
        <p className="pricing-page__footnote">One credit covers an AI assistant request, AI email draft, or AI daily summary. Credits reset at the start of each calendar month and do not roll over. Payments and tax are securely handled by Paddle.</p>
      </div>
    </main>
  );
}

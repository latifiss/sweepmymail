'use client'

import React from 'react'
import { useRouter } from 'next/navigation'

type PricingPopupProps = { onClose: () => void }

export default function PricingPopup({ onClose }: PricingPopupProps) {
  const router = useRouter()
  const openPricing = () => { onClose(); router.push('/pricing') }

  return (
    <div className="pricing-popup__overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div className="pricing-popup" role="dialog" aria-modal="true" aria-labelledby="pricing-popup-title">
        <button type="button" className="pricing-popup__close" onClick={onClose} aria-label="Close pricing">✕</button>
        <h1 id="pricing-popup-title" className="pricing-popup__title">SUBSCRIPTION PLANS</h1>
        <p className="pricing-popup__text">Choose the right amount of AI assistance for your inbox. Every plan has clear monthly AI-credit limits and predictable pricing.</p>
        <p className="pricing-popup__text">Payments are securely processed by Paddle. No free trial and no surprise usage charges.</p>
        <div className="pricing-popup__bundles">
          <button type="button" className="bundle bundle--highlight" onClick={openPricing}><span className="bundle__badge">POPULAR</span><p className="bundle__mins">Growth</p><p className="bundle__price">$15</p><p className="bundle__time">Monthly</p><div className="bundle__features"><p className="bundle__feature">1,200 AI credits</p><p className="bundle__feature">500 emails per sync</p><p className="bundle__feature">20 categories</p><p className="bundle__feature">Bulk delete 500 emails</p></div></button>
          <button type="button" className="bundle" onClick={openPricing}><p className="bundle__mins">Starter</p><p className="bundle__price">$7</p><p className="bundle__time">Monthly</p><div className="bundle__features"><p className="bundle__feature">300 AI credits</p><p className="bundle__feature">200 emails per sync</p><p className="bundle__feature">5 categories</p><p className="bundle__feature">Bulk delete 150 emails</p></div></button>
          <button type="button" className="bundle" onClick={openPricing}><p className="bundle__mins">Pro</p><p className="bundle__price">$29</p><p className="bundle__time">Monthly</p><div className="bundle__features"><p className="bundle__feature">3,500 AI credits</p><p className="bundle__feature">1,200 emails per sync</p><p className="bundle__feature">100 categories</p><p className="bundle__feature">Bulk delete 2,000 emails</p></div></button>
        </div>
        <button type="button" className="pricing-popup__cta" onClick={openPricing}>VIEW ALL PLANS</button>
        <button type="button" className="pricing-popup__dismiss" onClick={onClose}>DISMISS</button>
      </div>
    </div>
  )
}

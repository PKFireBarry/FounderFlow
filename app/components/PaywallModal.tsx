"use client";

import { useEffect } from 'react';

interface PaywallModalProps {
  isOpen: boolean;
  onClose: () => void;
  feature: string;
  description: string;
}

export default function PaywallModal({
  isOpen,
  onClose,
  feature,
  description
}: PaywallModalProps) {
  // Handle escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener('keydown', handleEscape);
      document.body.style.overflow = 'hidden';
    }

    return () => {
      document.removeEventListener('keydown', handleEscape);
      document.body.style.overflow = 'unset';
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop flex items-center justify-center p-4">
      {/* Backdrop */}
      <div 
        className="absolute inset-0" 
        onClick={onClose}
        aria-label="Close modal"
      />
      
      {/* Modal */}
      <div role="dialog" aria-modal="true" aria-label={`Upgrade to Access ${feature}`} className="modal-content max-h-[calc(100dvh-2rem)] overflow-y-auto! max-w-md w-full p-6 sm:p-8">
        {/* Icon */}
        <div className="w-12 h-12 rounded-full border border-[var(--wisteria)]/40 bg-[var(--wisteria)]/15 flex items-center justify-center mx-auto mb-4">
          <svg className="w-6 h-6 text-[var(--lavender-web)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
        </div>
        
        {/* Content */}
        <div className="text-center">
          <h3 className="text-xl font-semibold text-white mb-2">
            Upgrade to Access {feature}
          </h3>
          <p className="text-sm text-[#ccceda] mb-6">
            {description}
          </p>
          
          {/* Pricing */}
          <div className="rounded-xl border border-[var(--wisteria)]/40 bg-[var(--wisteria)]/10 p-4 mb-6">
            <div className="text-3xl font-bold text-white mb-1">$3<span className="text-sm font-normal text-[#ccceda]">/month</span></div>
            <div className="text-xs text-[#ccceda]">Full access to all features</div>
          </div>

          {/* Features */}
          <div className="text-left mb-6">
            <div className="text-sm font-medium text-white mb-2">What you'll get:</div>
            <ul className="space-y-2.5 text-sm text-[#ccceda]">
              <li className="flex items-center gap-2">
                <svg className="w-4 h-4 text-green-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                Access to all contact information (LinkedIn, email)
              </li>
              <li className="flex items-center gap-2">
                <svg className="w-4 h-4 text-green-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                AI-powered outreach message generation
              </li>
              <li className="flex items-center gap-2">
                <svg className="w-4 h-4 text-green-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                Full outreach board and CRM features
              </li>
              <li className="flex items-center gap-2">
                <svg className="w-4 h-4 text-green-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                Message history and archive
              </li>
            </ul>
          </div>
        </div>
        
        {/* Actions */}
        <div className="flex gap-3">
          <button
            onClick={onClose}
            className="btn btn-ghost flex-1"
          >
            Maybe Later
          </button>
          <button
            onClick={async () => {
              try {
                const response = await fetch('/api/stripe/create-checkout-session', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                  },
                  body: JSON.stringify({
                    priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_ID_MONTHLY,
                    successUrl: `${window.location.origin}/dashboard?success=true`,
                    cancelUrl: `${window.location.origin}/billing?canceled=true`,
                  }),
                });
                
                const { url } = await response.json();
                if (url) {
                  window.location.href = url;
                }
              } catch (error) {
                console.error('Error creating checkout session:', error);
              }
            }}
            className="btn btn-primary flex-1"
          >
            Upgrade Now
          </button>
        </div>
      </div>
    </div>
  );
}
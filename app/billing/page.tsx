"use client";

import { useUser } from '@clerk/nextjs';
import { useEffect, useState } from 'react';
import Navigation from '../components/Navigation';
import PageLoading from '../components/PageLoading';
import { useSubscription } from '../hooks/useSubscription';

interface PlanFeature {
  name: string;
  free: boolean | string;
  pro: boolean | string;
  highlight?: boolean;
}

const planFeatures: PlanFeature[] = [
  { name: "Browse opportunities", free: true, pro: true },
  { name: "LinkedIn profiles & email addresses", free: "3 a day", pro: true, highlight: true },
  { name: "AI outreach generation with context settings", free: false, pro: true, highlight: true },
  { name: "Outreach tracking & kanban boards", free: false, pro: true, highlight: true },
  { name: "Message archive", free: false, pro: true },
];

export default function BillingPage() {
  const { isSignedIn, isLoaded } = useUser();
  const { isPaid, plan, expiresAt, isTrial, trialDaysRemaining, refresh, loading: planLoading } = useSubscription();
  const [billingLoading, setBillingLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  // Not known yet: say so, rather than call a paying customer free and offer them the upgrade.
  const checking = planLoading && !isPaid;
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Handle URL parameters for success/cancel messages
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('success')) {
      setMessage({ type: 'success', text: 'Payment successful! Refreshing your subscription status...' });
      // Refresh subscription status after successful payment
      setTimeout(() => {
        refresh();
        setMessage({ type: 'success', text: 'Payment successful! Your subscription is now active.' });
      }, 1000);
      // Clean up URL
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (urlParams.get('canceled')) {
      setMessage({ type: 'error', text: 'Payment was canceled. You can try again anytime.' });
      // Clean up URL
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, [refresh]);

  const formatDate = (date: Date | null) => {
    if (!date) return 'N/A';
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    }).format(date);
  };

  // Stripe calls the billing interval "month" or "year"; older records say "monthly" or "yearly".
  const planName = plan === 'month' || plan === 'monthly'
    ? 'Monthly'
    : plan === 'year' || plan === 'yearly'
      ? 'Yearly'
      : plan
        ? `${plan.charAt(0).toUpperCase()}${plan.slice(1)}`
        : 'Pro';

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  };

  const handleSubscribe = async () => {
    if (!isSignedIn) return;

    setBillingLoading(true);
    try {
      const priceId = process.env.NEXT_PUBLIC_STRIPE_PRICE_ID_MONTHLY;

      // Environment check completed

      if (!priceId) {
        throw new Error(`Monthly price ID not configured. Found env vars: ${Object.keys(process.env).filter(key => key.startsWith('NEXT_PUBLIC_')).join(', ')}`);
      }

      const response = await fetch('/api/stripe/create-checkout-session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          priceId,
          successUrl: `${window.location.origin}/billing?success=true`,
          cancelUrl: `${window.location.origin}/billing?canceled=true`,
        }),
      });

      const { url, error } = await response.json();

      if (error) {
        throw new Error(error);
      }

      if (url) {
        window.location.href = url;
      }
    } catch (error) {
      console.error('Error creating checkout session:', error);
      alert('Failed to start checkout process. Please try again.');
    } finally {
      setBillingLoading(false);
    }
  };

  const handleManageBilling = async () => {
    setBillingLoading(true);
    try {
      const response = await fetch('/api/stripe/create-portal-session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      const { url, error } = await response.json();

      if (error) {
        throw new Error(error);
      }

      if (url) {
        window.location.href = url;
      }
    } catch (error) {
      console.error('Error opening customer portal:', error);
      alert('Failed to open billing portal. Please try again.');
    } finally {
      setBillingLoading(false);
    }
  };

  if (!isLoaded) return <PageLoading />;

  if (!isSignedIn) {
    return (
      <div className="min-h-screen" style={{
        background: `
          radial-gradient(900px 500px at 10% -10%, rgba(5,32,74,.12) 0%, transparent 60%),
          radial-gradient(900px 500px at 90% -10%, rgba(180,151,214,.12) 0%, transparent 60%),
          linear-gradient(180deg, #0c0d14, #0a0b12 60%, #08090f 100%)
        `,
        color: '#ececf1'
      }}>
        <Navigation />
        <div className="flex items-center justify-center min-h-[calc(100vh-4rem)]">
          <div className="text-center">
            <h1 className="text-2xl font-semibold text-white mb-2">Access Required</h1>
            <p className="text-[#ccceda]">Sign in to view your billing information</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen antialiased" style={{
      background: `
        radial-gradient(900px 500px at 10% -10%, rgba(5,32,74,.12) 0%, transparent 60%),
        radial-gradient(900px 500px at 90% -10%, rgba(180,151,214,.12) 0%, transparent 60%),
        linear-gradient(180deg, #0c0d14, #0a0b12 60%, #08090f 100%)
      `,
      color: '#ececf1'
    }}>
      <Navigation />

      <main className="mx-auto max-w-7xl 2xl:max-w-[1600px] px-4 py-6 sm:px-6 sm:py-10">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-2xl sm:text-3xl font-semibold text-white mb-2">Billing & Subscription</h1>
          <p className="text-[#ccceda]">Manage your subscription and view pricing plans</p>
        </div>

        {/* Success/Error Messages */}
        {message && (
          <div className={`mb-6 rounded-lg border p-4 ${message.type === 'success'
            ? 'border-green-500/30 bg-green-500/10 text-green-400'
            : 'border-red-500/30 bg-red-500/10 text-red-400'
            }`}>
            <div className="flex items-center gap-2">
              {message.type === 'success' ? (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              )}
              <span className="font-medium">{message.text}</span>
              <button
                onClick={() => setMessage(null)}
                aria-label="Dismiss message"
                className="ml-auto text-current opacity-70 hover:opacity-100"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>
        )}

        {/* Trial Banner */}
        {isTrial && (
          <div className="mb-6 rounded-xl border p-5" style={{
            borderColor: 'var(--wisteria)',
            background: 'rgba(180,151,214,.08)',
          }}>
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold bg-[var(--wisteria)]/20 text-[var(--wisteria)] border border-[var(--wisteria)]/30">
                    ⏳ Pro Trial
                  </span>
                  <span className="text-white font-semibold text-sm">
                    {trialDaysRemaining} day{trialDaysRemaining !== 1 ? 's' : ''} remaining
                  </span>
                </div>
                <p className="text-[#ccceda] text-sm">
                  Your free trial ends on {formatDate(expiresAt)}. Subscribe to keep Pro features.
                </p>
              </div>
              <button
                onClick={handleSubscribe}
                disabled={billingLoading}
                className="btn-primary rounded-lg px-5 py-2.5 text-sm font-semibold whitespace-nowrap"
              >
                {billingLoading ? 'Loading...' : 'Subscribe — $3/mo'}
              </button>
            </div>
          </div>
        )}

        {/* Status beside the plans on wide screens, above them on smaller ones */}
        <div className="grid gap-8 xl:grid-cols-[minmax(0,2fr)_minmax(0,5fr)] xl:gap-10">
        {/* Current Subscription Status */}
        <section className="flex flex-col">
          <h2 className="text-lg font-semibold text-white mb-4">Current Plan</h2>
          <div className="flex flex-1 flex-col rounded-2xl border border-white/10 panel p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row xl:flex-col items-start sm:items-center xl:items-start justify-between gap-4 mb-6">
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <span className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-semibold ${isPaid
                    ? isTrial
                      ? 'bg-[var(--wisteria)]/20 text-[var(--wisteria)] border border-[var(--wisteria)]/30'
                      : 'bg-green-500/20 text-green-400 border border-green-500/30'
                    : 'bg-neutral-500/20 text-neutral-400 border border-neutral-500/30'
                    }`}>
                    {checking ? 'Checking your plan…' : isPaid ? (isTrial ? 'Pro Trial' : 'Pro Plan') : 'Free Plan'}
                  </span>
                  {isPaid && !isTrial && (
                    <span className="text-sm text-[#ccceda]">
                      {planName === 'Yearly' ? 'Yearly Billing' : 'Monthly Billing'}
                    </span>
                  )}
                  {isTrial && (
                    <span className="text-sm text-[var(--wisteria)]">
                      {trialDaysRemaining} day{trialDaysRemaining !== 1 ? 's' : ''} left
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  onClick={handleRefresh}
                  disabled={billingLoading || refreshing}
                  className="btn-ghost px-4 py-2 text-sm rounded-lg disabled:opacity-50"
                >
                  {refreshing ? 'Refreshing...' : 'Refresh Status'}
                </button>
                {isPaid && !isTrial && (
                  <button
                    onClick={handleManageBilling}
                    disabled={billingLoading}
                    className="btn-ghost px-4 py-2 text-sm rounded-lg disabled:opacity-50"
                  >
                    Manage Billing
                  </button>
                )}
              </div>
            </div>

            <div className="grid flex-1 grid-cols-1 sm:grid-cols-3 xl:grid-cols-1 gap-3 sm:gap-4">
              <div className="flex flex-col justify-center rounded-xl border border-white/10 bg-[#141522] p-4 sm:p-5">
                <div className="text-xs font-medium text-neutral-400 uppercase tracking-wider mb-1">Status</div>
                <div className="text-lg text-white font-semibold">
                  {checking ? '…' : isPaid ? (isTrial ? 'Trial Active' : 'Active') : 'Free Tier'}
                </div>
              </div>

              <div className="flex flex-col justify-center rounded-xl border border-white/10 bg-[#141522] p-4 sm:p-5">
                <div className="text-xs font-medium text-neutral-400 uppercase tracking-wider mb-1">
                  {checking ? 'Renewal Date' : isPaid ? (isTrial ? 'Trial Ends' : 'Renewal Date') : 'Upgrade Available'}
                </div>
                <div className="text-lg text-white font-semibold">
                  {checking ? '…' : isPaid ? formatDate(expiresAt) : 'Unlock all features'}
                </div>
              </div>

              <div className="flex flex-col justify-center rounded-xl border border-white/10 bg-[#141522] p-4 sm:p-5">
                <div className="text-xs font-medium text-neutral-400 uppercase tracking-wider mb-1">Plan</div>
                <div className="text-lg text-white font-semibold">
                  {checking ? '…' : isPaid ? (isTrial ? 'Pro Trial' : `${planName} Plan`) : 'Free Plan'}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing Plans */}
        <section className="flex flex-col">
          <h2 className="text-lg font-semibold text-white mb-4">Choose Your Plan</h2>

          <div className="grid flex-1 grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
            {/* Free Plan */}
            <div className="rounded-2xl border border-white/10 panel p-5 sm:p-8 flex flex-col">
              <div className="mb-6">
                <h3 className="text-xl font-semibold text-white mb-2">Free</h3>
                <div className="flex items-baseline gap-1 mb-3">
                  <span className="text-4xl sm:text-5xl font-bold text-white">$0</span>
                  <span className="text-[#ccceda]">/month</span>
                </div>
                <p className="text-[#ccceda] text-sm">
                  Perfect for getting started with founder outreach
                </p>
              </div>

              <div className="flex-1 divide-y divide-white/5 border-t border-white/10">
                <div className="flex items-center gap-3 py-3 text-[15px]">
                  <svg className="w-4 h-4 text-green-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-[#ccceda]">Browse unlimited opportunities</span>
                </div>
                <div className="flex items-center gap-3 py-3 text-[15px]">
                  <svg className="w-4 h-4 text-green-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-[#ccceda]">Save to opportunities dashboard</span>
                </div>
                <div className="flex items-center gap-3 py-3 text-[15px]">
                  <svg className="w-4 h-4 text-green-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-[#ccceda]">Basic company information</span>
                </div>
                <div className="flex items-center gap-3 py-3 text-[15px]">
                  <svg className="w-4 h-4 text-green-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-[#ccceda]">3 contact reveals a day (LinkedIn & email)</span>
                </div>
                <div className="flex items-center gap-3 py-3 text-[15px]">
                  <svg className="w-4 h-4 text-neutral-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                  <span className="text-neutral-400">No AI outreach generation</span>
                </div>
                <div className="flex items-center gap-3 py-3 text-[15px]">
                  <svg className="w-4 h-4 text-neutral-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                  <span className="text-neutral-400">No outreach tracking boards</span>
                </div>
              </div>

              <button
                onClick={() => {
                  if (isPaid) {
                    handleManageBilling();
                  }
                }}
                disabled={!isPaid || billingLoading}
                className={`w-full rounded-lg px-4 py-3 text-sm font-semibold transition-colors mt-6 ${!isPaid
                  ? 'border border-white/10 bg-white/5 text-neutral-400 cursor-not-allowed'
                  : 'btn-ghost hover:bg-white/10 disabled:opacity-50'
                  }`}
              >
                {checking ? '…' : !isPaid ? 'Current Plan' : (billingLoading ? 'Loading...' : 'Manage Subscription')}
              </button>
            </div>

            {/* Pro Plan */}
            <div className="rounded-2xl border-2! border-[var(--wisteria)]! bg-[var(--wisteria)]/10! panel p-5 sm:p-8 flex flex-col relative overflow-hidden" style={{
              boxShadow: 'var(--shadow-glow-wisteria)'
            }}>
              <div className="absolute top-0 right-0 bg-gradient-to-r from-[var(--wisteria)] to-[var(--lavender-web)] text-[#0f1018] px-3 py-1 text-xs font-semibold rounded-bl-lg">
                RECOMMENDED
              </div>

              <div className="mb-6">
                <h3 className="text-xl font-semibold text-white mb-2">Pro</h3>
                <div className="flex items-baseline gap-1 mb-3">
                  <span className="text-4xl sm:text-5xl font-bold text-white">$3</span>
                  <span className="text-[#ccceda]">/month</span>
                </div>
                <p className="text-[#ccceda] text-sm">
                  Everything you need for professional outreach
                </p>
              </div>

              <div className="flex-1 divide-y divide-white/5 border-t border-white/10">
                <div className="flex items-center gap-3 py-3 text-[15px]">
                  <svg className="w-4 h-4 text-green-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-[#ccceda]">Everything in Free</span>
                </div>
                <div className="flex items-center gap-3 py-3 text-[15px]">
                  <svg className="w-4 h-4 text-green-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-[#ccceda]">LinkedIn profiles & email addresses</span>
                </div>
                <div className="flex items-center gap-3 py-3 text-[15px]">
                  <svg className="w-4 h-4 text-green-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-[#ccceda]">AI outreach generation with context</span>
                </div>
                <div className="flex items-center gap-3 py-3 text-[15px]">
                  <svg className="w-4 h-4 text-green-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-[#ccceda]">Outreach tracking & kanban boards</span>
                </div>
                <div className="flex items-center gap-3 py-3 text-[15px]">
                  <svg className="w-4 h-4 text-green-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-[#ccceda]">Complete message archive</span>
                </div>
                <div className="flex items-center gap-3 py-3 text-[15px]">
                  <svg className="w-4 h-4 text-green-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-[#ccceda]">Priority support</span>
                </div>
              </div>

              <button
                onClick={handleSubscribe}
                disabled={billingLoading || isPaid || checking}
                className={`w-full rounded-lg px-4 py-3 text-sm font-semibold mt-6 ${isPaid
                  ? 'border border-white/10 bg-white/5 text-neutral-400 cursor-not-allowed'
                  : 'btn-primary'
                  }`}
              >
                {checking ? '…' : billingLoading ? 'Loading...' : isPaid ? 'Current Plan' : 'Upgrade to Pro'}
              </button>
            </div>
          </div>
        </section>
        </div>
      </main>
    </div>
  );
}
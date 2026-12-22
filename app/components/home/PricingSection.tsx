'use client';

import { SignInButton } from '@clerk/nextjs';

export default function PricingSection() {
  return (
    <section className="mx-auto max-w-5xl px-4 py-16 sm:py-24" aria-labelledby="pricing-heading">
      <div className="text-center mb-14">
        <h2 id="pricing-heading" className="font-display text-3xl sm:text-4xl text-white" style={{ lineHeight: '1.15', letterSpacing: '-0.02em' }}>
          Simple pricing. Start free.
        </h2>
        <p className="mt-4 text-neutral-400 text-base">No surprises. Upgrade when you&apos;re ready.</p>
      </div>

      {/* Pricing grid — asymmetric */}
      <div className="grid gap-8 grid-cols-1 lg:grid-cols-5 items-start">
        {/* Free card — 40% */}
        <div className="lg:col-span-2 rounded-2xl border border-white/8 bg-[#0e0f1a] p-8 flex flex-col order-2 lg:order-1">
          <h3 className="text-lg font-semibold text-neutral-400 mb-4">Free</h3>
          <div className="flex items-baseline gap-1 mb-2">
            <span className="font-display text-white" style={{ fontSize: '56px', lineHeight: '1' }}>$0</span>
            <span className="text-neutral-500 text-sm">/month</span>
          </div>
          <p className="text-neutral-500 text-sm mb-8">Get started with founder outreach</p>

          <div className="space-y-3 flex-1">
            {['Browse unlimited opportunities', 'Save to dashboard', 'Basic company information'].map((f) => (
              <div key={f} className="flex items-center gap-2.5 text-base">
                <svg className="w-4 h-4 text-green-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                <span className="text-neutral-400">{f}</span>
              </div>
            ))}
            {['No LinkedIn or email access', 'No AI outreach generation', 'No outreach tracking boards'].map((f) => (
              <div key={f} className="flex items-center gap-2.5 text-base opacity-40">
                <svg className="w-4 h-4 text-neutral-600 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                <span className="text-neutral-500">{f}</span>
              </div>
            ))}
          </div>

          <SignInButton mode="modal">
            <button className="btn btn-ghost w-full mt-8 py-3 text-sm rounded-xl">Get Started</button>
          </SignInButton>
        </div>

        {/* Pro card — 60% */}
        <div className="lg:col-span-3 pro-gradient-border relative order-1 lg:order-2">
          <span className="recommended-pill">RECOMMENDED</span>
          <div className="rounded-2xl p-8 flex flex-col" style={{ background: 'linear-gradient(135deg, rgba(18,19,32,1), rgba(14,15,26,1))' }}>
            <h3 className="text-lg font-semibold text-white mb-4">Pro</h3>
            <div className="flex items-baseline gap-1 mb-2">
              <span className="font-display text-white" style={{ fontSize: '72px', lineHeight: '1' }}>$3</span>
              <span className="text-neutral-400 text-sm">/month</span>
            </div>
            <p className="text-neutral-400 text-sm mb-8">Everything you need for professional outreach</p>

            <div className="space-y-3 flex-1">
              {[
                { text: 'Everything in Free', bold: false },
                { text: 'LinkedIn profiles & email addresses', bold: true },
                { text: 'AI outreach generation', bold: true },
                { text: 'Outreach tracking kanban boards', bold: true },
                { text: 'Message archive & history', bold: false },
                { text: '7-day free trial included', bold: false },
              ].map((f) => (
                <div key={f.text} className="flex items-center gap-2.5 text-base">
                  <svg className="w-4 h-4 text-green-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                  <span className={`text-neutral-300 ${f.bold ? 'font-semibold' : ''}`}>{f.text}</span>
                </div>
              ))}
            </div>

            <SignInButton mode="modal">
              <button className="btn btn-primary w-full mt-8 py-3.5 text-sm rounded-xl font-bold">
                Start Free Trial
              </button>
            </SignInButton>
          </div>
        </div>
      </div>
    </section>
  );
}

'use client';

import Link from 'next/link';
import { SignInButton, useUser } from '@clerk/nextjs';

export default function FinalCta({ totalFounderCount }: { totalFounderCount: number }) {
  const { isSignedIn } = useUser();

  return (
    <section className="mx-auto max-w-4xl px-4 py-20 sm:py-28 text-center">
      <h2
        className="font-display text-3xl sm:text-4xl text-white mb-4"
        style={{ lineHeight: '1.15', letterSpacing: '-0.02em' }}
      >
        The next job you get probably will not come from a job board.
      </h2>
      <p className="text-neutral-400 text-base mb-10">
        Browse {totalFounderCount > 0 ? `${totalFounderCount.toLocaleString()}+` : '3,000+'} early-stage founders for free. If you want to reach out, start a 7-day trial. No credit card needed.
      </p>
      {!isSignedIn ? (
        <SignInButton mode="modal">
          <button className="btn btn-primary btn-lg px-10 py-4 text-base font-bold rounded-full">
            Get Started Free
            <svg className="w-5 h-5 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M13 7l5 5m0 0l-5 5m5-5H6" />
            </svg>
          </button>
        </SignInButton>
      ) : (
        <Link href="/opportunities" className="btn btn-primary btn-lg px-10 py-4 text-base font-bold rounded-full">
          Browse Founders
          <svg className="w-5 h-5 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M13 7l5 5m0 0l-5 5m5-5H6" />
          </svg>
        </Link>
      )}
    </section>
  );
}

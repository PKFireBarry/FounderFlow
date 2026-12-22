'use client';

import { useState, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { SignInButton, useUser } from '@clerk/nextjs';
import FounderStack from './FounderStack';
import FounderRow from './FounderRow';
import { fetchLatestEntries } from './latest-entries';
import type { Founder } from './types';

// Only needed once a visitor opens a founder card.
const FounderDetailModal = dynamic(() => import('../FounderDetailModal'), { ssr: false });

export default function HeroSection({ totalFounderCount }: { totalFounderCount: number }) {
  const { isSignedIn } = useUser();
  const [latestFounders, setLatestFounders] = useState<Founder[]>([]);
  const [isLoadingFounders, setIsLoadingFounders] = useState(true);
  const [selectedFounder, setSelectedFounder] = useState<Founder | null>(null);
  const [displayCount, setDisplayCount] = useState<number>(0);
  const counterAnimated = useRef(false);

  // Animated counter effect
  useEffect(() => {
    if (totalFounderCount > 0 && !counterAnimated.current) {
      counterAnimated.current = true;
      const target = totalFounderCount;
      const duration = 200;
      const startTime = performance.now();
      const animate = (currentTime: number) => {
        const elapsed = currentTime - startTime;
        const progress = Math.min(elapsed / duration, 1);
        // easeOutQuad
        const eased = 1 - (1 - progress) * (1 - progress);
        setDisplayCount(Math.round(eased * target));
        if (progress < 1) requestAnimationFrame(animate);
      };
      requestAnimationFrame(animate);
    }
  }, [totalFounderCount]);

  // Fetch latest founders
  useEffect(() => {
    const CACHE_TTL = 15 * 60 * 1000; // 15 minutes

    const getCache = (key: string) => {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        const { data, ts } = JSON.parse(raw);
        if (Date.now() - ts < CACHE_TTL) return data;
      } catch { /* ignore */ }
      return null;
    };

    const setCache = (key: string, data: any) => {
      try { localStorage.setItem(key, JSON.stringify({ data, ts: Date.now() })); } catch { /* ignore */ }
    };

    const fetchLatestFounders = async () => {
      const CACHE_KEY = 'ff_cache_latest_founders';
      const cached = getCache(CACHE_KEY);
      if (cached) {
        setLatestFounders(cached);
        setIsLoadingFounders(false);
        return;
      }

      try {
        const snap = await fetchLatestEntries(3);

        const allFounders = snap.docs.map((d) => {
          const data = d.data();
          let publishedStr = '';
          if (data.published) {
            if (data.published.toDate && typeof data.published.toDate === 'function') {
              try { publishedStr = data.published.toDate().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }); } catch { publishedStr = 'Unknown'; }
            } else if (typeof data.published === 'string') { publishedStr = data.published; }
            else { publishedStr = String(data.published); }
          } else { publishedStr = 'Unknown'; }

          return {
            id: d.id, name: data.name || '', role: data.role || '', company_info: data.company_info || '', company: data.company || '',
            published: publishedStr, linkedinurl: data.linkedinurl || '', email: data.email || '', company_url: data.company_url || '',
            apply_url: data.apply_url || '', url: data.url || '', looking_for: data.looking_for || ''
          };
        });

        const founders = allFounders
          .filter((f) => typeof f.company === 'string' && f.company.trim() !== '' && typeof f.name === 'string' && f.name.trim() !== '')
          .sort((a, b) => {
            const aD = a.published && a.published !== 'Unknown' ? new Date(a.published) : new Date(0);
            const bD = b.published && b.published !== 'Unknown' ? new Date(b.published) : new Date(0);
            if (!isNaN(aD.getTime()) && !isNaN(bD.getTime()) && aD.getTime() !== bD.getTime()) return bD.getTime() - aD.getTime();
            const aS = (a.linkedinurl && a.linkedinurl !== 'N/A' ? 1 : 0) + (a.email && a.email !== 'N/A' ? 1 : 0) + (a.company_url && a.company_url !== 'N/A' ? 1 : 0);
            const bS = (b.linkedinurl && b.linkedinurl !== 'N/A' ? 1 : 0) + (b.email && b.email !== 'N/A' ? 1 : 0) + (b.company_url && b.company_url !== 'N/A' ? 1 : 0);
            return bS - aS;
          })
          .slice(0, 3);

        setLatestFounders(founders);
        setCache(CACHE_KEY, founders);
      } catch (error) { console.error('Failed to fetch latest founders:', error); }
      finally { setIsLoadingFounders(false); }
    };

    fetchLatestFounders();
  }, []);

  return (
    <>
      {/* ==================== HERO — Asymmetric Split ==================== */}
      <section className="mx-auto max-w-7xl px-4 pt-12 sm:pt-16 lg:pt-20 pb-12 sm:pb-16">
        <div className="lg:grid lg:gap-12" style={{ gridTemplateColumns: '1.1fr 0.9fr' }}>
          {/* Left column */}
          <div className="flex flex-col justify-center text-center lg:text-left">
            {/* Badge pill */}
            <div className="flex justify-center lg:justify-start">
              <div
                className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs pill"
                style={{ boxShadow: '0 4px 20px rgba(180, 151, 214, 0.2)' }}
              >
                <span className="pulse-dot-green" />
                <span className="font-semibold">{displayCount > 0 ? `${displayCount}+` : '3,000+'}</span> founders in database
              </div>
            </div>

            {/* Headline */}
            <h1
              className="mt-8 font-display text-white"
              style={{
                fontSize: 'clamp(2rem, 5vw, 3.5rem)',
                lineHeight: '1.12',
                letterSpacing: '-0.025em',
              }}
            >
              Stop applying. Start emailing founders directly.
            </h1>

            {/* Subheadline */}
            <p className="mt-6 text-lg text-neutral-400 max-w-xl mx-auto lg:mx-0" style={{ lineHeight: '1.7' }}>
              FounderFlow is a directory of {totalFounderCount > 0 ? `${totalFounderCount.toLocaleString()}+` : '3,000+'} early-stage startup founders with real contact info. Skip the job boards. Reach the person who actually does the hiring.
            </p>

            {/* CTA */}
            <div className="mt-10 flex flex-col sm:flex-row items-center gap-4 justify-center lg:justify-start">
              {!isSignedIn ? (
                <>
                  <Link
                    href="/opportunities"
                    className="btn btn-primary btn-lg px-10 py-4 text-base font-bold rounded-full"
                  >
                    Browse the Directory →
                  </Link>
                  <SignInButton mode="modal">
                    <button className="btn btn-ghost btn-lg px-10 py-4 text-base font-bold rounded-full">
                      Get Started Free
                    </button>
                  </SignInButton>
                </>
              ) : (
                <Link href="/opportunities" className="btn btn-primary btn-lg px-10 py-4 text-base font-bold rounded-full">
                  Browse the Directory →
                  <svg className="w-5 h-5 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13 7l5 5m0 0l-5 5m5-5H6" />
                  </svg>
                </Link>
              )}
            </div>

            {/* Social proof bar */}
            <div className="mt-6 flex flex-wrap items-center gap-2 justify-center lg:justify-start">
              {[
                'No credit card to start',
                `${totalFounderCount > 0 ? `${totalFounderCount.toLocaleString()}+` : '3,000+'} founders listed`,
                'Updated weekly',
                'Free to browse',
              ].map((label) => (
                <span
                  key={label}
                  className="text-xs font-medium px-3 py-1 rounded-full"
                  style={{
                    background: 'rgba(180, 151, 214, 0.1)',
                    border: '1px solid rgba(180, 151, 214, 0.2)',
                    color: 'rgba(180, 151, 214, 0.85)',
                  }}
                >
                  {label}
                </span>
              ))}
            </div>
          </div>

          <FounderStack founders={latestFounders} isLoading={isLoadingFounders} onSelect={setSelectedFounder} />
        </div>

        <FounderRow founders={latestFounders} isLoading={isLoadingFounders} onSelect={setSelectedFounder} />
      </section>

      {/* Founder Detail Modal */}
      {selectedFounder && (
        <FounderDetailModal
          founderData={{
            id: selectedFounder.id,
            company: selectedFounder.company,
            companyInfo: selectedFounder.company_info,
            name: selectedFounder.name,
            role: selectedFounder.role && !['N/A', 'NA', 'n/a', 'na'].includes(selectedFounder.role) ? selectedFounder.role : 'Founder',
            lookingForTags: selectedFounder.looking_for ? selectedFounder.looking_for.split(',').map(tag => tag.trim()) : [],
            companyUrl: selectedFounder.company_url,
            rolesUrl: selectedFounder.url,
            apply_url: selectedFounder.apply_url,
            linkedinUrl: selectedFounder.linkedinurl,
            emailHref: selectedFounder.email ? `mailto:${selectedFounder.email}` : null,
            published: selectedFounder.published
          }}
          onClose={() => setSelectedFounder(null)}
          onSave={() => { }}
          isSaved={false}
          isHomePage={false}
        />
      )}
    </>
  );
}

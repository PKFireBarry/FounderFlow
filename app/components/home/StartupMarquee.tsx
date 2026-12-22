'use client';

import { useState, useEffect } from 'react';
import { fetchLatestEntries } from './latest-entries';
import { getDomainFromUrl, isNAValue, getCompanyDisplayName } from './helpers';
import type { Founder } from './types';

export default function StartupMarquee({ companyCount }: { companyCount: number }) {
  const [carouselFounders, setCarouselFounders] = useState<any[]>([]);
  const [isLoadingCarousel, setIsLoadingCarousel] = useState(true);

  // Fetch carousel founders
  useEffect(() => {
    const CACHE_KEY = 'ff_cache_carousel_founders';
    const CACHE_TTL = 15 * 60 * 1000;
    const fetchCarouselFounders = async () => {
      setIsLoadingCarousel(true);

      // Serve from cache if fresh
      try {
        const raw = localStorage.getItem(CACHE_KEY);
        if (raw) {
          const { data, ts } = JSON.parse(raw);
          if (Date.now() - ts < CACHE_TTL) {
            setCarouselFounders(data);
            setIsLoadingCarousel(false);
            return;
          }
        }
      } catch { /* ignore */ }

      try {
        const snap = await fetchLatestEntries(30);
        const founders = snap.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Founder[];
        const validated: any[] = [];

        for (let i = 0; i < Math.min(founders.length, 30); i++) {
          const f = founders[i];
          if (isNAValue(f.company)) continue;
          if (!f.company_info || f.company_info.length <= 30 || f.company_info === 'N/A' || f.company_info === 'NA') continue;
          const website = f.company_url || f.url;
          if (!website || website === 'N/A' || website === 'NA' || website === 'n/a') continue;
          const domain = getDomainFromUrl(website);
          if (!domain || domain.length <= 3) continue;
          const iconUrl = `https://icons.duckduckgo.com/ip3/${domain}.ico`;
          const hasValidName = typeof f.name === 'string' && f.name !== 'N/A' && f.name !== 'NA' && f.name.trim().length > 0;
          validated.push({
            id: f.id, name: hasValidName ? f.name : 'Unknown Founder',
            role: f.role && f.role !== 'N/A' ? f.role : 'Founder',
            company: f.company, company_info: f.company_info, iconUrl, website, domain, hasValidIcon: true
          });
          if (validated.length >= 25) break;
        }
        setCarouselFounders(validated);
        try { localStorage.setItem(CACHE_KEY, JSON.stringify({ data: validated, ts: Date.now() })); } catch { /* ignore */ }
      } catch (error) { console.error('Failed to fetch carousel founders:', error); }
      finally { setIsLoadingCarousel(false); }
    };
    const id = setTimeout(fetchCarouselFounders, 300);
    return () => clearTimeout(id);
  }, []);

  return (
    <section className={`mx-auto max-w-7xl px-4 py-12 sm:py-16 transition-opacity duration-500 ${isLoadingCarousel ? 'opacity-0' : 'opacity-100'}`}>
      <div className="text-center mb-10">
        <p className="text-sm font-medium text-neutral-500 mb-3 tracking-wide uppercase">The New Batch of Startups This Week Looking To Fill Roles</p>
        <h2 className="font-display text-2xl sm:text-3xl text-white mb-1" style={{ lineHeight: '1.15', letterSpacing: '-0.02em' }}>
          {companyCount > 0 ? `${companyCount.toLocaleString()}+` : '2,000+'} Startups &amp; Growing
        </h2>
      </div>

      {carouselFounders.length > 0 && (
        <div className="relative overflow-hidden group">
          <div
            className="flex gap-8 carousel-scroll"
            style={{
              width: `${carouselFounders.length * 2 * 100}px`,
              animation: 'scroll-left 80s linear infinite',
              willChange: 'transform',
            }}
          >
            {[...carouselFounders, ...carouselFounders].map((founder, index) => (
              <div key={`${founder.id}-${index}`} className="flex-shrink-0 flex flex-col items-center hover-scale" style={{ transition: 'transform var(--transition-base)' }}>
                <div className="w-14 h-14 rounded-xl bg-white/95 border border-white/30 flex items-center justify-center overflow-hidden relative shadow-lg">
                  <img src={founder.iconUrl} alt={`${founder.company} logo`} className="w-full h-full object-cover" loading="lazy" decoding="async" onError={(e) => { e.currentTarget.style.display = 'none'; const fallback = e.currentTarget.nextElementSibling as HTMLElement; if (fallback) fallback.style.display = 'flex'; }} />
                  <div className="hidden w-full h-full items-center justify-center text-xs font-bold text-neutral-700 absolute inset-0">{getCompanyDisplayName(founder.company).slice(0, 2).toUpperCase()}</div>
                </div>
                <div className="mt-2 text-[11px] text-neutral-500 text-center max-w-[85px] truncate font-medium">{getCompanyDisplayName(founder.company)}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <style jsx>{`
        @keyframes scroll-left {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        .group:hover .carousel-scroll {
          animation-play-state: paused;
        }
      `}</style>
    </section>
  );
}

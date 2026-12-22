'use client';

import { useState, useEffect } from 'react';
import { isValidActionableUrl } from '@/lib/url-validation';
import { getAvatarInfo, isNAValue, getCompanyDisplayName, formatPublishedDate } from './helpers';
import type { Founder } from './types';

interface Props {
  founders: Founder[];
  isLoading: boolean;
  onSelect: (founder: Founder) => void;
}

// Desktop card stack. It owns the rotation state, so the 4 second tick
// re-renders these cards and not the whole homepage.
export default function FounderStack({ founders, isLoading, onSelect }: Props) {
  const [stackIndex, setStackIndex] = useState(0);
  const [isStackPaused, setIsStackPaused] = useState(false);

  // Auto-rotate hero stack
  useEffect(() => {
    if (!founders.length || isStackPaused) return;

    const interval = setInterval(() => {
      setStackIndex((prev) => (prev + 1) % founders.length);
    }, 4000);

    return () => clearInterval(interval);
  }, [founders.length, isStackPaused]);

  return (
    <div className="hidden lg:flex flex-col items-center justify-center mt-12 lg:mt-0">
      <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-neutral-500 mb-5">
        This week&apos;s founders
      </p>

      {isLoading ? (
        <div className="flex items-center justify-center h-[320px]">
          <div className="spinner-premium"><div className="inner"></div></div>
        </div>
      ) : founders.length > 0 ? (
        <>
        <style jsx>{`
          @keyframes wiggle {
            0%, 100% { transform: translateX(var(--tx)) translateY(var(--ty)) rotate(var(--rot)) scale(1.05); }
            25% { transform: translateX(var(--tx)) translateY(var(--ty)) rotate(calc(var(--rot) - 2deg)) scale(1.05); }
            50% { transform: translateX(var(--tx)) translateY(var(--ty)) rotate(calc(var(--rot) + 2deg)) scale(1.05); }
            75% { transform: translateX(var(--tx)) translateY(var(--ty)) rotate(calc(var(--rot) - 1deg)) scale(1.05); }
          }
          .stack-card-center:hover {
            animation: wiggle 0.4s ease-in-out;
            outline-color: rgba(180, 151, 214, 0.3);
          }
        `}</style>
        <div
          className="hero-card-stack relative w-full max-w-sm h-[340px]"
          onMouseEnter={() => setIsStackPaused(true)}
          onMouseLeave={() => setIsStackPaused(false)}
        >
          {founders.map((founder, index) => {
            const avatarInfo = getAvatarInfo(founder.name, founder.company, founder.company_url, founder.url);

            const positionIndex = (index - stackIndex + founders.length) % founders.length;

            const offsets = [
              { x: -30, y: 20, rotate: -4 }, // Position 0: Left back
              { x: 0, y: 0, rotate: 0 },     // Position 1: Center front
              { x: 30, y: 20, rotate: 4 },   // Position 2: Right back
            ];

            const visualPosition = positionIndex % offsets.length;
            const { x, y, rotate } = offsets[visualPosition] || offsets[1];

            const isCenter = visualPosition === 1;

            return (
              <div
                key={founder.id}
                className={`stack-card absolute inset-0 outline bg-[#0e0f1a] rounded-2xl p-5 cursor-pointer hover:scale-105 transition-all ease-in-out ${isCenter ? 'stack-card-center' : ''}`}
                style={{
                  '--tx': `${x}px`,
                  '--ty': `${y}px`,
                  '--rot': `${rotate}deg`,
                  transform: `translateX(var(--tx)) translateY(var(--ty)) rotate(var(--rot))`,
                  zIndex: isCenter ? 30 : 10,
                  opacity: isCenter ? 1 : 0.7,
                } as React.CSSProperties}
                onClick={() => {
                  if (!isCenter) {
                    setStackIndex((index - 1 + founders.length) % founders.length);
                  } else {
                    onSelect(founder);
                  }
                }}
              >
                {/* Card header */}
                <div className="flex items-start gap-3 mb-4">
                  <div className="card-initials flex h-10 w-10 items-center justify-center rounded-xl overflow-hidden flex-shrink-0" style={{ background: 'rgba(5,32,74,.20)', color: 'var(--lavender-web)', border: '1px solid var(--oxford-blue)' }}>
                    {avatarInfo.faviconUrl ? (
                      <img src={avatarInfo.faviconUrl} alt="" className="w-8 h-8 rounded-sm" loading="lazy" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; const next = e.currentTarget.nextElementSibling as HTMLElement; if (next) next.style.display = 'block'; }} />
                    ) : null}
                    <span className={`font-semibold text-sm ${avatarInfo.faviconUrl ? 'hidden' : 'block'}`}>{avatarInfo.initials}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-base font-semibold text-white truncate">{getCompanyDisplayName(founder.company)}</h3>
                    <div className="text-xs text-neutral-400 line-clamp-2 mt-1">
                      {founder.company_info && typeof founder.company_info === 'string'
                        ? (founder.company_info.length > 80 ? `${founder.company_info.substring(0, 80)}...` : founder.company_info)
                        : 'Technology company'}
                    </div>
                  </div>
                </div>

                {/* Contact & Role */}
                <div className="mb-3">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-[10px] font-medium text-neutral-500 uppercase tracking-wider">Contact</span>
                      <div className="text-sm font-medium text-white truncate mt-0.5">
                        {(!founder.name || isNAValue(founder.name)) ? 'Unknown' : founder.name}
                      </div>
                    </div>
                    <div className="flex flex-col items-end">
                      <span className="text-[10px] font-medium text-neutral-500 uppercase tracking-wider mb-0.5">Role</span>
                      <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide" style={{ border: '1px solid rgba(180,151,214,.3)', background: 'rgba(180,151,214,.12)', color: 'var(--wisteria)' }}>
                        {founder.role && !isNAValue(founder.role) ? founder.role : 'Founder'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Looking For Section */}
                {founder.looking_for && !isNAValue(founder.looking_for) && (
                  <div className="mb-3">
                    <span className="text-[10px] font-medium text-neutral-500 uppercase tracking-wider">Looking For</span>
                    <div className="text-xs text-neutral-300 mt-1 line-clamp-2 leading-relaxed">
                      {founder.looking_for}
                    </div>
                  </div>
                )}

                {/* Footer with Icons & Date */}
                <div className="flex items-center justify-between mt-auto pt-4 border-t border-white/5">
                  <div className="flex items-center gap-3">
                    {/* LinkedIn */}
                    {founder.linkedinurl && !isNAValue(founder.linkedinurl) && isValidActionableUrl(founder.linkedinurl) && (
                      <div className="text-neutral-500 hover:text-[#0077b5] transition-colors" title="LinkedIn Profile Available">
                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M4.98 3.5C4.98 4.88 3.87 6 2.5 6S0 4.88 0 3.5 1.12 1 2.5 1s2.48 1.12 2.48 2.5zM0 8h5v16H0zM8 8h4.8v2.2h.07c.67-1.2 2.3-2.46 4.74-2.46 5.07 0 6 3.34 6 7.68V24h-5V16.4c0-1.81-.03-4.14-2.52-4.14-2.52 0-2.91 1.97-2.91 4v7.74H8z" /></svg>
                      </div>
                    )}

                    {/* Email */}
                    {founder.email && !isNAValue(founder.email) && (
                      <div className="text-neutral-500 hover:text-emerald-400 transition-colors" title="Email Available">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
                      </div>
                    )}

                    {/* Website */}
                    {((founder.company_url && !isNAValue(founder.company_url) && isValidActionableUrl(founder.company_url)) || (founder.url && !isNAValue(founder.url) && isValidActionableUrl(founder.url))) && (
                      <div className="text-neutral-500 hover:text-neutral-300 transition-colors" title="Company Website Available">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z" /></svg>
                      </div>
                    )}

                    {/* Apply */}
                    {founder.apply_url && !isNAValue(founder.apply_url) && isValidActionableUrl(founder.apply_url) && (
                      <div className="text-neutral-500 hover:text-[var(--wisteria)] transition-colors" title="Direct Apply Link Available">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                      </div>
                    )}
                  </div>
                  <div className="text-[10px] text-neutral-500">{formatPublishedDate(founder.published)}</div>
                </div>
              </div>
            );
          })}
        </div>
        </>
      ) : null}
    </div>
  );
}

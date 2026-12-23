"use client";

import { useState, useSyncExternalStore } from 'react';
import { ageText, formatDay, isRecent, todayDay } from './dates';

const noSubscribe = () => () => {};

/** Today in the visitor's browser. These pages are cached, so the server's day can be old. */
export function useToday(serverToday: number): number {
  return useSyncExternalStore(noSubscribe, todayDay, () => serverToday);
}

const TONES = {
  now: { border: '1px solid rgba(52,211,153,.3)', background: 'rgba(52,211,153,.1)', color: '#6ee7b7' },
  older: { border: '1px solid rgba(234,179,8,.22)', background: 'rgba(234,179,8,.06)', color: 'rgba(234,179,8,.8)' },
  old: { border: '1px solid rgba(255,255,255,.1)', background: 'rgba(255,255,255,.04)', color: '#9ca3af' },
};

/** Green within 30 days, amber within a year, gray after that. Nothing when the date is unknown. */
export function FreshBadge({ day, today: serverToday, as = 'company' }: { day: number; today: number; as?: 'company' | 'role' }) {
  const today = useToday(serverToday);
  if (!day) return null;
  const recent = isRecent(day, today);
  const age = ageText(day, today);
  const tone = recent ? TONES.now : today - day < 365 ? TONES.older : TONES.old;
  const text = as === 'role'
    ? age.charAt(0).toUpperCase() + age.slice(1)
    : recent ? 'Hiring now' : `Last role ${age}`;
  return (
    <span
      title={`Posted ${formatDay(day)}`}
      className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium leading-tight whitespace-nowrap"
      style={tone}
    >
      {recent && <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full" style={{ background: '#34d399' }} />}
      {text}
    </span>
  );
}

export function CompanyIcon({ name, domain, size = 44 }: { name: string; domain?: string | null; size?: number }) {
  const [failed, setFailed] = useState(false);
  const inner = Math.round(size * 0.62);
  return (
    <span
      className="flex flex-shrink-0 items-center justify-center overflow-hidden rounded-xl font-semibold text-[var(--lavender-web)]"
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.36),
        background: 'linear-gradient(135deg, rgba(180,151,214,0.1), rgba(5,32,74,0.15))',
        border: '1px solid rgba(180,151,214,0.2)',
      }}
    >
      {domain && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`https://icons.duckduckgo.com/ip3/${domain}.ico`}
          alt=""
          width={inner}
          height={inner}
          loading="lazy"
          decoding="async"
          className="rounded-sm"
          // The icon may have failed before this component was ready to hear it.
          ref={(img) => { if (img?.complete && img.naturalWidth === 0) setFailed(true); }}
          onError={() => setFailed(true)}
        />
      ) : (
        name.trim()[0]?.toUpperCase() ?? '?'
      )}
    </span>
  );
}

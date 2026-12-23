"use client";

import { memo } from 'react';
import Link from 'next/link';
import type { CompanyCard } from '../../lib/companies';
import { COMPANY_KINDS } from './categories';
import { ageText, formatDay } from './dates';
import { CompanyIcon, FreshBadge, useToday } from './Freshness';

const LABEL = 'text-[9px] font-semibold uppercase tracking-wider text-neutral-500';
const kindLabels = new Map(COMPANY_KINDS.map((k) => [k.id, k.label]));

interface Props {
  company: CompanyCard;
  today: number;
  /** When the list is about one kind of role: the day of the newest such role, and its name. */
  roleDay?: number;
  roleLabel?: string;
  onOpen?: () => void;
}

function CompanyCardLink({ company, today: serverToday, roleDay, roleLabel, onOpen }: Props) {
  const today = useToday(serverToday);
  const day = roleDay ?? company.newest;
  const tags = company.keywords.slice(0, 3);
  const more = company.keywords.length - tags.length;
  const kinds = company.kinds.slice(0, 2).map((id) => kindLabels.get(id)).filter(Boolean).join(' · ');

  return (
    <Link
      href={`/companies/${company.slug}`}
      prefetch={false}
      onClick={onOpen}
      className="glass-card hover-lift group flex min-w-0 flex-col p-4 sm:p-5"
      style={{ borderColor: 'rgba(180,151,214,.12)', backdropFilter: 'none' }}
    >
      <div className="flex items-start gap-3">
        <CompanyIcon name={company.name} domain={company.domain} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[15px] transition-colors group-hover:text-[var(--wisteria)]" title={company.name}>
            {company.name}
          </h3>
          <div className="mt-1 flex min-h-[20px] flex-wrap items-center gap-x-2 gap-y-1">
            <FreshBadge day={day} today={serverToday} />
            {kinds && <span className="truncate text-[11px] text-neutral-500">{kinds}</span>}
          </div>
        </div>
      </div>

      {company.blurb && (
        <p className="mt-3 text-xs text-neutral-400 line-clamp-2">{company.blurb}</p>
      )}

      {tags.length > 0 && (
        <div className="mt-3">
          <div className={`${LABEL} mb-1.5`}>Looking for</div>
          <div className="flex flex-wrap gap-1.5">
            {tags.map((tag) => (
              <span
                key={tag}
                className="max-w-full truncate rounded-full px-2 py-0.5 text-[10px] font-medium leading-tight"
                style={{ background: 'rgba(225,226,239,.08)', border: '1px solid rgba(225,226,239,.12)', color: 'var(--lavender-web)' }}
              >
                {tag}
              </span>
            ))}
            {more > 0 && (
              <span
                className="rounded-full px-2 py-0.5 text-[10px] font-medium leading-tight text-neutral-500"
                style={{ background: 'rgba(255,255,255,.04)', border: '1px solid rgba(255,255,255,.06)' }}
              >
                +{more} more
              </span>
            )}
          </div>
        </div>
      )}

      <div className="mt-auto pt-4">
        <div className="flex items-end justify-between gap-3 border-t border-white/6 pt-3 text-xs text-neutral-400">
          {day > 0 ? (
            <div className="min-w-0">
              <div className={`${LABEL} mb-0.5 truncate`}>Newest {roleLabel ? `${roleLabel} ` : ''}role</div>
              <div className="truncate">{formatDay(day)} <span className="text-neutral-500">· {ageText(day, today)}</span></div>
            </div>
          ) : <span />}
          <div className="flex-shrink-0 text-right tabular-nums">
            <div>{company.roleCount} {company.roleCount === 1 ? 'role' : 'roles'}</div>
            {company.contactCount > 0 && (
              <div className="text-neutral-500">{company.contactCount} {company.contactCount === 1 ? 'contact' : 'contacts'}</div>
            )}
          </div>
        </div>
      </div>
    </Link>
  );
}

export default memo(CompanyCardLink);

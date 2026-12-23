"use client";

import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { CompanyCard } from '../../lib/companies';
import CompanyCardLink from './CompanyCardLink';
import { COMPANY_KINDS, ROLE_TYPES } from './categories';
import { HIRING_NOW_DAYS, isRecent } from './dates';
import { useToday } from './Freshness';
import { CARD_GRID } from './styles';

const LETTERS = ['#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
const PAGE_SIZE = 48;
const STATE_KEY = 'companies-list-state';

const letterOf = (name: string) => {
  const first = name.trim().charAt(0).toUpperCase();
  return first >= 'A' && first <= 'Z' ? first : '#';
};

type Sort = 'newest' | 'name' | 'roles';

interface View {
  query: string;
  now: boolean;
  type: string;
  kind: string;
  letter: string;
  sort: Sort;
  page: number;
}

const START: View = { query: '', now: false, type: '', kind: '', letter: '', sort: 'newest', page: 1 };

interface Props {
  companies: CompanyCard[];
  /** The server's day, so the first render matches the page it sent. */
  today: number;
}

export default function CompanyIndexFilter({ companies, today: serverToday }: Props) {
  const today = useToday(serverToday);
  const [view, setView] = useState<View>(START);
  const resultsRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef(view);
  useEffect(() => { viewRef.current = view; }, [view]);

  // Opening a company and coming back returns to the same filters, page and place.
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(STATE_KEY);
      if (!saved) return;
      sessionStorage.removeItem(STATE_KEY);
      const { scroll, ...rest } = JSON.parse(saved);
      setView({ ...START, ...rest });
      requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, Number(scroll) || 0)));
    } catch { /* storage blocked: start fresh */ }
  }, []);
  const remember = useCallback(() => {
    try {
      sessionStorage.setItem(STATE_KEY, JSON.stringify({ ...viewRef.current, scroll: window.scrollY }));
    } catch { /* storage blocked */ }
  }, []);

  const change = (patch: Partial<View>) => setView((v) => ({ ...v, page: 1, ...patch }));

  const haystacks = useMemo(
    () => companies.map((c) => `${c.name} ${c.blurb ?? ''} ${c.keywords.join(' ')}`.toLowerCase()),
    [companies]
  );

  const query = useDeferredValue(view.query);
  const { now, type, kind, letter, sort } = view;

  const { list, typeCounts, kindCounts, nowCount } = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const list: CompanyCard[] = [];
    const typeCounts: Record<string, number> = {};
    const kindCounts: Record<string, number> = {};
    let nowCount = 0;

    companies.forEach((c, i) => {
      if (letter && letterOf(c.name) !== letter) return;
      if (!words.every((w) => haystacks[i].includes(w))) return;
      const inKind = !kind || c.kinds.includes(kind);
      const inType = !type || type in c.types;
      const recent = isRecent(type ? c.types[type] ?? 0 : c.newest, today);

      // Each count says how many companies that button would show.
      if (inKind) {
        for (const [id, day] of Object.entries(c.types)) {
          if (!now || isRecent(day, today)) typeCounts[id] = (typeCounts[id] ?? 0) + 1;
        }
      }
      if (inType && (!now || recent)) {
        for (const id of c.kinds) kindCounts[id] = (kindCounts[id] ?? 0) + 1;
      }
      if (inKind && inType) {
        if (recent) nowCount++;
        if (!now || recent) list.push(c);
      }
    });

    const day = (c: CompanyCard) => (type ? c.types[type] ?? 0 : c.newest);
    if (sort === 'newest') list.sort((a, b) => day(b) - day(a));
    else if (sort === 'roles') list.sort((a, b) => b.roleCount - a.roleCount || day(b) - day(a));
    // By name is the order they arrive in.
    return { list, typeCounts, kindCounts, nowCount };
  }, [companies, haystacks, query, letter, kind, type, now, sort, today]);

  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const page = Math.min(view.page, pages);
  const shown = list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const typeLabel = ROLE_TYPES.find((t) => t.id === type)?.label;
  const dayOfCard = (c: CompanyCard) => (type ? c.types[type] ?? 0 : c.newest);
  const filtered = !!(view.query || now || type || kind || letter);

  const goTo = (next: number) => {
    setView((v) => ({ ...v, page: next }));
    resultsRef.current?.scrollIntoView({ block: 'start' });
  };

  const cards = (items: CompanyCard[]) => (
    <div className={CARD_GRID}>
      {items.map((c) => (
        <CompanyCardLink
          key={c.slug}
          company={c}
          today={serverToday}
          roleDay={type ? c.types[type] ?? 0 : undefined}
          roleLabel={typeLabel}
          onOpen={remember}
        />
      ))}
    </div>
  );

  const hiring = sort === 'newest' ? shown.filter((c) => isRecent(dayOfCard(c), today)) : [];
  const older = sort === 'newest' ? shown.slice(hiring.length) : [];

  return (
    <div className="xl:grid xl:grid-cols-[320px_minmax(0,1fr)] xl:items-start xl:gap-6">
      <section
        aria-label="Filter companies"
        className="mb-6 rounded-2xl p-3 sm:p-4 xl:sticky xl:top-20 xl:mb-0 xl:max-h-[calc(100dvh-6rem)] xl:overflow-y-auto xl:[scrollbar-width:thin]"
        style={{ border: '1px solid rgba(255,255,255,.08)', background: 'rgba(255,255,255,.03)' }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-[1_1_100%] sm:flex-[1_1_280px]">
            <svg className="pointer-events-none absolute left-3 top-1/2 z-[1] h-4 w-4 -translate-y-1/2 text-neutral-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            {/* paddingLeft is inline because the global input style would override the class */}
            <input
              type="search"
              aria-label="Search companies"
              placeholder="Search companies or roles"
              value={view.query}
              onChange={(e) => change({ query: e.target.value })}
              className="w-full"
              style={{ paddingLeft: '2.25rem' }}
            />
          </div>
          <button
            type="button"
            aria-pressed={now}
            onClick={() => change({ now: !now })}
            className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg px-3.5 text-sm font-medium whitespace-nowrap transition-colors sm:flex-none"
            style={{
              border: `1px solid ${now ? 'rgba(52,211,153,.45)' : 'rgba(255,255,255,.1)'}`,
              background: now ? 'rgba(52,211,153,.14)' : 'rgba(255,255,255,.04)',
              color: now ? '#6ee7b7' : '#ccceda',
            }}
          >
            <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: '#34d399' }} />
            Hiring now
            <span className="text-xs tabular-nums opacity-70">{nowCount.toLocaleString('en-US')}</span>
          </button>
          <select
            aria-label="Sort companies"
            value={sort}
            onChange={(e) => change({ sort: e.target.value as Sort })}
            className="h-10 flex-1 sm:flex-none"
          >
            <option value="newest">Newest role</option>
            <option value="roles">Most roles</option>
            <option value="name">Name A → Z</option>
          </select>
        </div>

        <ChipRow title="Hiring for" categories={ROLE_TYPES} counts={typeCounts} value={type} onChange={(id) => change({ type: id })} />
        <ChipRow title="What they do" note="from each company’s own description" categories={COMPANY_KINDS} counts={kindCounts} value={kind} onChange={(id) => change({ kind: id })} />

        <div className="scrollbar-none mt-3 flex gap-0.5 overflow-x-auto border-t border-white/6 pt-2.5 xl:flex-wrap xl:overflow-visible" role="group" aria-label="First letter">
          {LETTERS.map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={letter === l}
              onClick={() => change({ letter: letter === l ? '' : l })}
              className={`h-8 w-8 flex-shrink-0 rounded text-[11px] font-semibold transition-colors ${letter === l ? 'text-[var(--wisteria)]' : 'text-neutral-500 hover:text-neutral-200'}`}
              style={{
                background: letter === l ? 'rgba(180,151,214,.18)' : 'transparent',
                border: `1px solid ${letter === l ? 'rgba(180,151,214,.3)' : 'transparent'}`,
              }}
            >
              {l}
            </button>
          ))}
        </div>
      </section>

      <div className="min-w-0">
      <div ref={resultsRef} className="scroll-mt-24">
        <div className="mb-4 flex min-h-[24px] flex-wrap items-center justify-between gap-2 text-sm text-[#ccceda]" aria-live="polite">
          <span>
            {list.length.toLocaleString('en-US')} {list.length === 1 ? 'company' : 'companies'}
            {pages > 1 && <span className="text-neutral-500"> · page {page} of {pages}</span>}
          </span>
          {filtered && (
            <button type="button" onClick={() => setView({ ...START, sort })} className="text-xs font-medium text-[var(--wisteria)] transition-colors hover:text-white">
              Clear filters
            </button>
          )}
        </div>

        {list.length === 0 ? (
          <div className="rounded-2xl px-4 py-16 text-center" style={{ border: '1px dashed rgba(255,255,255,.1)' }}>
            <div className="text-lg text-[#ccceda]">No companies match</div>
            <p className="mt-1 text-sm text-[#a9abb6]">
              {now ? `Nobody here posted a matching role in the last ${HIRING_NOW_DAYS} days.` : 'Try a broader word or fewer filters.'}
            </p>
            <button type="button" onClick={() => (now ? change({ now: false }) : setView({ ...START, sort }))} className="btn btn-ghost btn-sm mt-4">
              {now ? 'Include older roles' : 'Clear filters'}
            </button>
          </div>
        ) : sort === 'newest' ? (
          <div className="space-y-8">
            {hiring.length > 0 && (
              <section>
                <GroupHeading recent title="Hiring now" note={`${typeLabel ? `${typeLabel} role` : 'A role'} posted in the last ${HIRING_NOW_DAYS} days`} />
                {cards(hiring)}
              </section>
            )}
            {older.length > 0 && (
              <section>
                <GroupHeading title="Older listings" note={`Nothing new in the last ${HIRING_NOW_DAYS} days`} />
                {cards(older)}
              </section>
            )}
          </div>
        ) : cards(shown)}

        {pages > 1 && <Pager page={page} pages={pages} onChange={goTo} />}
      </div>

      <AllCompanies companies={companies} />
      </div>
    </div>
  );
}

function GroupHeading({ title, note, recent = false }: { title: string; note: string; recent?: boolean }) {
  return (
    <div className="mb-3 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
      <h2 className="text-base">
        {recent && <span aria-hidden="true" className="mr-2 inline-block h-2 w-2 rounded-full align-middle" style={{ background: '#34d399' }} />}
        {title}
      </h2>
      <span className="text-xs text-neutral-500">{note}</span>
    </div>
  );
}

function ChipRow({ title, note, categories, counts, value, onChange }: {
  title: string;
  note?: string;
  categories: { id: string; label: string }[];
  counts: Record<string, number>;
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="mt-3" role="group" aria-label={title}>
      <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
        {title}
        {note && <span className="ml-1.5 font-normal normal-case tracking-normal">{note}</span>}
      </div>
      <div className="scrollbar-none flex gap-1.5 overflow-x-auto sm:flex-wrap sm:overflow-visible">
        {categories.map(({ id, label }) => {
          const on = id === value;
          const count = counts[id] ?? 0;
          if (!count && !on) return null;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? '' : id)}
              className="inline-flex flex-shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs whitespace-nowrap transition-colors"
              style={{
                borderColor: on ? 'rgba(180,151,214,.5)' : 'rgba(255,255,255,.1)',
                background: on ? 'rgba(180,151,214,.15)' : 'transparent',
                color: on ? '#fff' : '#ccceda',
              }}
            >
              {label}
              <span className="text-[10px] tabular-nums opacity-60">{count.toLocaleString('en-US')}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Pager({ page, pages, onChange }: { page: number; pages: number; onChange: (page: number) => void }) {
  const first = Math.max(1, Math.min(page - 2, pages - 4));
  const numbers = Array.from({ length: Math.min(5, pages) }, (_, i) => first + i);
  const button = 'min-w-9 rounded-lg px-2.5 py-2 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50';
  const idle = 'text-[#ccceda] enabled:hover:bg-white/5 enabled:hover:text-white';
  return (
    <nav aria-label="Pages" className="mt-8 flex items-center justify-center gap-1 border-t border-white/6 pt-4">
      <button type="button" className={`${button} ${idle}`} disabled={page === 1} onClick={() => onChange(page - 1)}>Prev</button>
      {numbers.map((n) => (
        <button
          key={n}
          type="button"
          aria-current={n === page ? 'page' : undefined}
          onClick={() => onChange(n)}
          className={`${button} ${n === page ? 'bg-[var(--lavender-web)] font-semibold text-black' : idle}`}
        >
          {n}
        </button>
      ))}
      <button type="button" className={`${button} ${idle}`} disabled={page === pages} onClick={() => onChange(page + 1)}>Next</button>
    </nav>
  );
}

// Search engines only see what the server sends, and the grid above shows one page
// of it. This closed list keeps a plain link to every company in the page (an SEO
// audit found most company pages had no other link pointing at them). Closed, the
// browser does not lay it out, so it costs far less than a card each.
const AllCompanies = memo(function AllCompanies({ companies }: { companies: CompanyCard[] }) {
  const groups = new Map<string, CompanyCard[]>();
  for (const company of companies) {
    const letter = letterOf(company.name);
    const group = groups.get(letter);
    if (group) group.push(company);
    else groups.set(letter, [company]);
  }
  return (
    <details className="group mt-10 rounded-2xl" style={{ border: '1px solid rgba(255,255,255,.08)', background: 'rgba(255,255,255,.02)' }}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 text-sm font-medium text-[#ccceda] transition-colors hover:text-white">
        All {companies.length.toLocaleString('en-US')} companies, A to Z
        <svg className="h-4 w-4 text-neutral-500 transition-transform group-open:rotate-180" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </summary>
      <div className="space-y-5 px-4 pb-5 pt-1">
        {LETTERS.filter((l) => groups.has(l)).map((l) => (
          <div key={l}>
            <div className="mb-1.5 text-xs font-semibold text-[var(--wisteria)]">{l}</div>
            <ul className="columns-2 gap-4 text-xs sm:columns-[200px] [&_a]:block [&_a]:truncate [&_a]:py-1 [&_a]:text-neutral-400 [&_a:hover]:text-white">
              {groups.get(l)!.map((c) => (
                <li key={c.slug}><a href={`/companies/${c.slug}`}>{c.name}</a></li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </details>
  );
});

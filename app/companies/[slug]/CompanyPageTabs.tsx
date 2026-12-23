"use client";

import { useState } from 'react';
import { EntryRecord, ContactRecord } from '../../../lib/companies';
import { isNA } from '../../../lib/entry-helpers';
import ContactInfoGate from '../../components/ContactInfoGate';
import IntegratedOutreachModal from '../../components/IntegratedOutreachModal';
import { FreshBadge, useToday } from '../Freshness';
import { HIRING_NOW_DAYS, dayOf, formatDay, isRecent } from '../dates';

interface Props {
  entries: EntryRecord[];
  contacts: ContactRecord[];
  companyDisplayName: string;
  companyInfo: string;
  today: number;
}

interface OutreachTarget {
  contact: ContactRecord;
}

export default function CompanyPageTabs({
  entries,
  contacts,
  companyDisplayName,
  companyInfo,
  today,
}: Props) {
  const [tab, setTab] = useState<'roles' | 'contacts'>('roles');
  const [outreachTarget, setOutreachTarget] = useState<OutreachTarget | null>(null);

  return (
    <>
      {/* Tab bar */}
      <div role="tablist" className="mb-5 flex" style={{ borderBottom: '1px solid rgba(255,255,255,.08)' }}>
        <TabBtn label="Roles" count={entries.length} active={tab === 'roles'} onClick={() => setTab('roles')} />
        <TabBtn label="Contacts" count={contacts.length} active={tab === 'contacts'} onClick={() => setTab('contacts')} />
      </div>

      {tab === 'roles' && (
        <RolesTab entries={entries} companyInfo={companyInfo} today={today} />
      )}

      {tab === 'contacts' && (
        <ContactsTab
          contacts={contacts}
          companyDisplayName={companyDisplayName}
          companyInfo={companyInfo}
          onOutreach={c => setOutreachTarget({ contact: c })}
        />
      )}

      {outreachTarget && (
        <IntegratedOutreachModal
          jobData={{
            company: companyDisplayName,
            company_info: companyInfo,
            name: outreachTarget.contact.name,
            role: outreachTarget.contact.role,
            email: outreachTarget.contact.email,
            linkedinurl: outreachTarget.contact.linkedinurl,
            company_url: outreachTarget.contact.company_url,
          }}
          userProfile={null}
          onClose={() => setOutreachTarget(null)}
        />
      )}
    </>
  );
}

function TabBtn({ label, count, active, onClick }: { label: string; count: number; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className="flex items-center gap-2 px-4 py-3 text-sm font-medium transition-all -mb-px"
      style={{
        borderBottom: active ? '2px solid var(--wisteria)' : '2px solid transparent',
        color: active ? '#fff' : 'rgba(255,255,255,.38)',
      }}
    >
      {label}
      <span
        className="text-[11px] px-1.5 py-0.5 rounded-full font-semibold tabular-nums"
        style={{
          background: active ? 'rgba(180,151,214,.18)' : 'rgba(255,255,255,.06)',
          color: active ? 'rgba(180,151,214,.9)' : 'rgba(255,255,255,.25)',
          border: active ? '1px solid rgba(180,151,214,.25)' : '1px solid rgba(255,255,255,.08)',
        }}
      >
        {count}
      </span>
    </button>
  );
}

// ── Roles tab ──────────────────────────────────────────────────────────────

function RolesTab({ entries, companyInfo, today: serverToday }: { entries: EntryRecord[]; companyInfo: string; today: number }) {
  const today = useToday(serverToday);
  if (entries.length === 0) {
    return <p className="py-8 text-center text-sm text-neutral-400">No roles listed yet.</p>;
  }

  const ageOf = (e: EntryRecord) => today - dayOf(e.published);
  const groups = [
    { title: `Last ${HIRING_NOW_DAYS} days`, color: '#6ee7b7', items: entries.filter(e => isRecent(dayOf(e.published), today)) },
    { title: 'Earlier this past year', color: 'rgba(234,179,8,.8)', items: entries.filter(e => dayOf(e.published) > 0 && ageOf(e) > HIRING_NOW_DAYS && ageOf(e) < 365) },
    { title: 'Over a year ago', color: '#9ca3af', items: entries.filter(e => dayOf(e.published) > 0 && ageOf(e) >= 365) },
    { title: 'No date', color: '#9ca3af', items: entries.filter(e => dayOf(e.published) === 0) },
  ].filter(g => g.items.length > 0);

  return (
    <div className="space-y-6">
      {groups.map(({ title, color, items }) => (
        <section key={title}>
          <p className="mb-2.5 text-[10px] font-semibold uppercase tracking-widest" style={{ color }}>
            {title}
          </p>
          <div
            className="overflow-hidden"
            style={{ borderRadius: '12px', border: '1px solid rgba(255,255,255,.08)', background: 'rgba(255,255,255,.02)' }}
          >
            {items.map((e, i) => (
              <RoleRow
                key={e.id}
                entry={e}
                isLast={i === items.length - 1}
                startOpen={entries.length === 1}
                companyInfo={companyInfo}
                today={serverToday}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

const squash = (text: string) => text.replace(/\s+/g, '').toLowerCase();

function RoleRow({ entry, isLast, startOpen, companyInfo, today }: {
  entry: EntryRecord;
  isLast: boolean;
  startOpen: boolean;
  companyInfo: string;
  today: number;
}) {
  const [open, setOpen] = useState(startOpen);

  const hasApply = !isNA(entry.apply_url);
  const hasEmail = !isNA(entry.email);
  const hasLinkedIn = !isNA(entry.linkedinurl);
  const hasAnyChannel = hasApply || hasEmail || hasLinkedIn;
  const day = dayOf(entry.published);
  const person = [entry.name, entry.role].filter(v => !isNA(v)).join(' · ');
  // The company card beside this list already shows its description.
  const ownInfo = !isNA(entry.company_info) && squash(entry.company_info) !== squash(companyInfo);

  return (
    <div style={{ borderBottom: isLast ? 'none' : '1px solid rgba(255,255,255,.05)' }}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        className={`flex w-full items-start gap-3 px-4 py-4 text-left transition-colors ${open ? '' : 'hover:bg-white/[.03]'}`}
        style={{ background: open ? 'rgba(180,151,214,.04)' : undefined }}
      >
        <svg
          className="mt-1 flex-shrink-0 transition-transform duration-200"
          style={{
            width: '13px', height: '13px',
            color: open ? 'rgba(180,151,214,.8)' : 'rgba(255,255,255,.35)',
            transform: open ? 'rotate(90deg)' : 'none',
          }}
          fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5l7 7-7 7" />
        </svg>

        <span className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
          <span className="min-w-0">
            <span className={`text-sm font-medium break-words ${open ? 'block' : 'line-clamp-2'}`} style={{ color: 'rgba(255,255,255,.9)' }}>
              {!isNA(entry.looking_for) ? entry.looking_for : 'Open role'}
            </span>
            {person && <span className="mt-0.5 block break-words text-xs text-neutral-400">{person}</span>}
          </span>
          <span className="flex flex-shrink-0 items-center gap-3">
            <FreshBadge day={day} today={today} as="role" />
            {day > 0 && <span className="text-[11px] tabular-nums text-neutral-400 sm:w-[84px] sm:text-right">{formatDay(day)}</span>}
            <span className="flex items-center gap-1.5 sm:w-[30px] sm:justify-end">
              {hasApply && <ChannelDot type="apply" />}
              {hasEmail && <ChannelDot type="email" />}
              {hasLinkedIn && <ChannelDot type="linkedin" />}
            </span>
          </span>
        </span>
      </button>

      {open && (ownInfo || hasAnyChannel) && (
        <div
          className="px-4 pb-4 pt-3"
          style={{ background: 'rgba(0,0,0,.2)', borderTop: '1px solid rgba(255,255,255,.05)' }}
        >
          <div className="ml-[25px] space-y-3.5">
            {ownInfo && <DetailBlock label="About the company" value={entry.company_info} />}

            {/* Action buttons */}
            {hasAnyChannel && (
              <div className="flex flex-wrap items-center gap-2">
                {hasApply && (
                  <a
                    href={entry.apply_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={e => e.stopPropagation()}
                    className="btn btn-ghost btn-sm"
                  >
                    Apply ↗
                  </a>
                )}
                {hasEmail && (
                  <ContactInfoGate feature="Email" description="Upgrade to view email addresses." bypassGate={!entry.locked}>
                    <a
                      href={`mailto:${entry.email}`}
                      onClick={e => e.stopPropagation()}
                      className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg font-medium transition-colors"
                      style={{
                        border: '1px solid rgba(74,222,128,.22)',
                        background: 'rgba(74,222,128,.08)',
                        color: 'rgba(74,222,128,.85)',
                      }}
                    >
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                      </svg>
                      Email
                    </a>
                  </ContactInfoGate>
                )}
                {hasLinkedIn && (
                  <ContactInfoGate feature="LinkedIn" description="Upgrade to view LinkedIn profiles." bypassGate={!entry.locked}>
                    <a
                      href={entry.linkedinurl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={e => e.stopPropagation()}
                      className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg font-medium transition-colors"
                      style={{
                        border: '1px solid rgba(96,165,250,.22)',
                        background: 'rgba(96,165,250,.08)',
                        color: 'rgba(96,165,250,.85)',
                      }}
                    >
                      <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
                      </svg>
                      LinkedIn
                    </a>
                  </ContactInfoGate>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ChannelDot({ type }: { type: 'apply' | 'email' | 'linkedin' }) {
  const styles: Record<string, { bg: string; label: string }> = {
    apply: { bg: 'rgba(255,255,255,.22)', label: 'Apply' },
    email: { bg: 'rgba(74,222,128,.5)', label: 'Email' },
    linkedin: { bg: 'rgba(96,165,250,.5)', label: 'LinkedIn' },
  };
  const s = styles[type];
  return (
    <span
      title={s.label}
      className="h-2 w-2 rounded-full"
      style={{ background: s.bg }}
    />
  );
}

function DetailBlock({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-widest mb-1" style={{ color: 'rgba(255,255,255,.22)' }}>
        {label}
      </p>
      <p className="max-w-[80ch] break-words text-sm" style={{ color: 'rgba(255,255,255,.7)' }}>{value}</p>
    </div>
  );
}

// ── Contacts tab ───────────────────────────────────────────────────────────

function ContactsTab({
  contacts,
  companyDisplayName,
  companyInfo,
  onOutreach,
}: {
  contacts: ContactRecord[];
  companyDisplayName: string;
  companyInfo: string;
  onOutreach: (c: ContactRecord) => void;
}) {
  if (contacts.length === 0) {
    return <p className="py-8 text-center text-sm text-neutral-400">No contacts listed yet.</p>;
  }

  return (
    <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))]">
      {contacts.map((contact, i) => {
        const hasEmail = !isNA(contact.email);
        const hasLinkedIn = !isNA(contact.linkedinurl);

        return (
          <div
            key={i}
            className="flex min-w-0 flex-col gap-4 rounded-xl p-4"
            style={{ border: '1px solid rgba(255,255,255,.08)', background: 'rgba(255,255,255,.02)' }}
          >
            <div className="flex min-w-0 items-start gap-3">
            {/* Avatar initials */}
            <div
              className="h-10 w-10 rounded-lg flex-shrink-0 flex items-center justify-center text-xs font-bold"
              style={{ background: 'rgba(5,32,74,.35)', border: '1px solid rgba(5,32,74,.8)', color: 'var(--lavender-web)' }}
            >
              {contact.name?.trim()
                ? contact.name.trim().split(/\s+/).slice(0, 2).map((w: string) => w[0]?.toUpperCase()).join('')
                : '?'}
            </div>

            <div className="flex-1 min-w-0">
              <div className="break-words text-sm font-medium" style={{ color: 'rgba(255,255,255,.88)' }}>
                {!isNA(contact.name) ? contact.name : 'Unknown'}
              </div>
              {!isNA(contact.role) && (
                <div className="mt-0.5 break-words text-xs text-neutral-400">{contact.role}</div>
              )}
            </div>
            </div>

            <div className="mt-auto flex flex-wrap items-center gap-2">
              {hasEmail && (
                <ContactInfoGate
                  bypassGate={!contact.locked}
                  feature="Email Address"
                  description="Upgrade to see email addresses and generate personalized outreach."
                  fallback={
                    <span
                      className="text-xs px-3 py-1.5 rounded-lg cursor-not-allowed"
                      style={{ border: '1px solid rgba(74,222,128,.12)', background: 'rgba(74,222,128,.04)', color: 'rgba(74,222,128,.3)' }}
                    >
                      Email
                    </span>
                  }
                >
                  <a
                    href={`mailto:${contact.email}`}
                    className="text-xs px-3 py-1.5 rounded-lg transition-colors"
                    style={{ border: '1px solid rgba(74,222,128,.22)', background: 'rgba(74,222,128,.08)', color: 'rgba(74,222,128,.85)' }}
                  >
                    Email
                  </a>
                </ContactInfoGate>
              )}
              {hasLinkedIn && (
                <ContactInfoGate
                  bypassGate={!contact.locked}
                  feature="LinkedIn Profile"
                  description="Upgrade to see LinkedIn profiles and generate personalized outreach."
                  fallback={
                    <span
                      className="text-xs px-3 py-1.5 rounded-lg cursor-not-allowed"
                      style={{ border: '1px solid rgba(96,165,250,.12)', background: 'rgba(96,165,250,.04)', color: 'rgba(96,165,250,.3)' }}
                    >
                      LinkedIn
                    </span>
                  }
                >
                  <a
                    href={contact.linkedinurl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs px-3 py-1.5 rounded-lg transition-colors"
                    style={{ border: '1px solid rgba(96,165,250,.22)', background: 'rgba(96,165,250,.08)', color: 'rgba(96,165,250,.85)' }}
                  >
                    LinkedIn
                  </a>
                </ContactInfoGate>
              )}
              <ContactInfoGate
                feature="Outreach Generation"
                description="Upgrade to generate personalized outreach messages."
              >
                <button
                  onClick={() => onOutreach(contact)}
                  className="text-xs px-3 py-1.5 rounded-lg transition-colors"
                  style={{
                    border: '1px solid rgba(180,151,214,.22)',
                    background: 'rgba(180,151,214,.08)',
                    color: 'rgba(180,151,214,.8)',
                  }}
                >
                  Outreach
                </button>
              </ContactInfoGate>
            </div>
          </div>
        );
      })}
    </div>
  );
}

import { notFound } from 'next/navigation';
import { Metadata } from 'next';
import Link from 'next/link';
import { getCompanyBySlug, getRelatedCompanies, listRoleHubs, roleToSlug, buildCompanyDescription } from '../../../lib/companies';
import Navigation from '../../components/Navigation';
import Footer from '../../components/Footer';
import CompanyActions from './CompanyActions';
import CompanyPageTabs from './CompanyPageTabs';
import BackButton from './BackButton';
import { CompanyIcon, FreshBadge } from '../Freshness';
import { dayOf, formatDay, todayDay } from '../dates';
import { socialMetadata } from '@/lib/social-metadata';
import { auth } from '@clerk/nextjs/server';
import { getContactAccess, canSeeContact, redactContactInfo } from '@/lib/contact-reveal';
import type { EntryRecord, ContactRecord } from '../../../lib/companies';

// Rendered per request so every response carries that request's CSP nonce
// (see middleware.ts). The data itself is still cached in lib/companies.ts.
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const result = await getCompanyBySlug(slug);
  if (!result) return { title: 'Company not found | FounderFlow' };
  const { company } = result;
  const description = buildCompanyDescription(company);
  return {
    title: `${company.displayName} — Open roles & hiring history | FounderFlow`,
    description,
    alternates: { canonical: `https://www.founderflow.space/companies/${slug}` },
    ...socialMetadata({
      title: `${company.displayName} | FounderFlow`,
      description,
      path: `/companies/${slug}`,
    }),
  };
}

export default async function CompanyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const result = await getCompanyBySlug(slug);
  if (!result) notFound();

  // Contact details are redacted here, on the server, before anything is
  // handed to the client components: whatever reaches them ends up in the
  // page's HTML for anyone to read. Paid accounts see everything, free
  // accounts see the contacts they've revealed, and nobody else sees any.
  const { userId } = await auth();
  const access = await getContactAccess(userId ?? null);
  const entries: EntryRecord[] = result.entries.map(e =>
    canSeeContact(access, e.id) ? e : { ...(redactContactInfo(e) as EntryRecord), locked: true }
  );
  const contacts: ContactRecord[] = result.contacts.map(c =>
    canSeeContact(access, c.entryIds) ? c : { ...(redactContactInfo(c) as ContactRecord), locked: true }
  );
  const { company } = result;
  const faviconUrl = company.domain
    ? `https://icons.duckduckgo.com/ip3/${company.domain}.ico`
    : null;
  const relatedCompanies = await getRelatedCompanies(slug);
  const roleHubs = await listRoleHubs();
  const hubbedRoles = new Set(roleHubs.map(h => h.role));

  const today = todayDay();
  const newest = dayOf(company.lastPublished);
  const first = dayOf(company.firstPublished);
  // Firestore ranks text dates above real ones, so order by actual day.
  const roles = [...entries].sort((a, b) => dayOf(b.published) - dayOf(a.published));

  // JobPosting markup was removed: FounderFlow isn't the hiringOrganization and these
  // pages have no apply flow, so per-posting JobPosting schema can't meet Google's
  // policy requirements (see 2026-09-22 SEO audit — sitewide "n/a" titles, missing
  // validThrough/employmentType/baseSalary, manual-action risk at ~2,091-page scale).
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        name: company.displayName,
        url: company.domain ? `https://${company.domain}` : undefined,
        logo: faviconUrl ?? undefined,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://www.founderflow.space' },
          { '@type': 'ListItem', position: 2, name: 'Companies', item: 'https://www.founderflow.space/companies' },
          { '@type': 'ListItem', position: 3, name: company.displayName, item: `https://www.founderflow.space/companies/${slug}` },
        ],
      },
    ],
  };

  return (
    <div className="flex min-h-screen flex-col text-white">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Navigation />

      <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-5 sm:px-6 sm:py-6 2xl:max-w-[1600px]">
        <BackButton />

        <div className="mt-4 grid items-start gap-5 lg:grid-cols-[minmax(300px,380px)_minmax(0,1fr)] lg:gap-6">
          {/* Company card: stays in view beside the roles on wide screens */}
          <aside
            className="card-elevated scrollbar-none min-w-0 p-5 sm:p-6 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto"
            style={{ boxShadow: '0 -2px 30px rgba(0,0,0,.4), 0 0 60px rgba(180,151,214,.05)' }}
          >
            <div className="flex items-start gap-4">
              <CompanyIcon name={company.displayName} domain={company.domain} size={56} />
              <div className="min-w-0 flex-1">
                <h1 className="break-words text-xl sm:text-2xl">{company.displayName}</h1>
                {company.domain && (
                  <a
                    href={`https://${company.domain}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-0.5 inline-block max-w-full truncate text-xs hover:underline"
                    style={{ color: 'rgba(180,151,214,.85)' }}
                  >
                    {company.domain} ↗
                  </a>
                )}
              </div>
            </div>

            {newest > 0 && (
              <div className="mt-4">
                <FreshBadge day={newest} today={today} />
              </div>
            )}

            {company.bestCompanyInfo && (
              <p className="mt-3 break-words text-sm text-neutral-300">{company.bestCompanyInfo}</p>
            )}

            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-white/8 pt-4 sm:grid-cols-4 lg:grid-cols-2">
              <Fact label="Roles" value={String(company.roleCount)} />
              {company.contactCount > 0 && <Fact label="Contacts" value={String(company.contactCount)} />}
              {newest > 0 && <Fact label="Newest role" value={formatDay(newest)} />}
              {first > 0 && first !== newest && <Fact label="First listed" value={formatDay(first)} />}
            </dl>

            {company.roleKeywords.length > 0 && (
              <div className="mt-4 border-t border-white/8 pt-4">
                <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-neutral-500">Has looked for</div>
                <div className="flex flex-wrap gap-1.5">
                  {company.roleKeywords.map((role) =>
                    hubbedRoles.has(role) ? (
                      <Link
                        key={role}
                        href={`/companies/hiring-for/${roleToSlug(role)}`}
                        className="inline-flex items-center rounded-full px-2.5 py-1 text-[11px] transition-colors hover:bg-white/10"
                        style={{ border: '1px solid rgba(180,151,214,.25)', color: 'var(--wisteria)' }}
                      >
                        {role}
                      </Link>
                    ) : (
                      <span
                        key={role}
                        className="inline-flex items-center rounded-full px-2.5 py-1 text-[11px] text-neutral-400"
                        style={{ border: '1px solid rgba(255,255,255,.1)' }}
                      >
                        {role}
                      </span>
                    )
                  )}
                </div>
              </div>
            )}

            <CompanyActions slug={slug} company={company} />
          </aside>

          <div className="min-w-0">
            <CompanyPageTabs
              entries={roles}
              contacts={contacts}
              companyDisplayName={company.displayName}
              companyInfo={company.bestCompanyInfo}
              today={today}
            />

            {relatedCompanies.length > 0 && (
              <section className="mt-10">
                <h2 className="mb-3 text-base">Other companies hiring for similar roles</h2>
                <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))]">
                  {relatedCompanies.map((related) => (
                    <Link
                      key={related.slug}
                      href={`/companies/${related.slug}`}
                      className="glass-card hover-lift flex min-w-0 items-start gap-3 p-4"
                      style={{ borderColor: 'rgba(180,151,214,.12)', backdropFilter: 'none' }}
                    >
                      <CompanyIcon name={related.displayName} domain={related.domain} size={36} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-white">{related.displayName}</div>
                        <div className="mt-1"><FreshBadge day={dayOf(related.lastPublished)} today={today} /></div>
                        {related.bestCompanyInfo && (
                          <p className="mt-2 text-xs text-neutral-400 line-clamp-2">{related.bestCompanyInfo}</p>
                        )}
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium tabular-nums text-white">{value}</dd>
    </div>
  );
}

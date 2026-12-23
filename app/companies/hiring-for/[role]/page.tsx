import { notFound } from 'next/navigation';
import { Metadata } from 'next';
import Link from 'next/link';
import { listCompanyCards, getRoleHubBySlug } from '../../../../lib/companies';
import Navigation from '../../../components/Navigation';
import Footer from '../../../components/Footer';
import CompanyCardLink from '../../CompanyCardLink';
import { HIRING_NOW_DAYS, formatDay, isRecent, todayDay } from '../../dates';
import { CARD_GRID } from '../../styles';
import { socialMetadata } from '@/lib/social-metadata';

// Rendered per request so every response carries that request's CSP nonce
// (see middleware.ts). The data itself is still cached in lib/companies.ts.
export const dynamic = 'force-dynamic';

const MAX_OLDER_CARDS = 96;

export async function generateMetadata({ params }: { params: Promise<{ role: string }> }): Promise<Metadata> {
  const { role } = await params;
  const hub = await getRoleHubBySlug(role);
  if (!hub) return { title: 'Role not found | FounderFlow' };
  const today = todayDay();
  // Count this role's own listings, the same way the page body does.
  const recent = (await listCompanyCards()).filter((c) => {
    const i = c.keywords.indexOf(hub.role);
    return i >= 0 && isRecent(c.keywordDays[i], today);
  }).length;
  const title = `${hub.role} jobs at early-stage startups | FounderFlow`;
  const description = recent > 0
    ? `${hub.role} jobs at startups: ${hub.companies.length} companies have listed this role, ${recent} of them in the last ${HIRING_NOW_DAYS} days. Message the founder directly.`
    : `${hub.companies.length} startups have listed ${hub.role} jobs. See who hired for this role and message the founder directly.`;
  return {
    title,
    description,
    alternates: { canonical: `https://www.founderflow.space/companies/hiring-for/${hub.slug}` },
    ...socialMetadata({
      title,
      description,
      path: `/companies/hiring-for/${hub.slug}`,
    }),
  };
}

export default async function RoleHubPage({ params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  const hub = await getRoleHubBySlug(role);
  if (!hub) notFound();

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://www.founderflow.space' },
      { '@type': 'ListItem', position: 2, name: 'Companies', item: 'https://www.founderflow.space/companies' },
      { '@type': 'ListItem', position: 3, name: 'Browse by Role', item: 'https://www.founderflow.space/companies/hiring-for' },
      { '@type': 'ListItem', position: 4, name: hub.role, item: `https://www.founderflow.space/companies/hiring-for/${hub.slug}` },
    ],
  };

  const today = todayDay();
  const companies = (await listCompanyCards())
    .flatMap(({ keywordDays, ...card }) => {
      const i = card.keywords.indexOf(hub.role);
      return i < 0 ? [] : [{ card, day: keywordDays[i] }];
    })
    .sort((a, b) => b.day - a.day);
  const hiringNow = companies.filter((c) => isRecent(c.day, today));
  const older = companies.slice(hiringNow.length);
  // The biggest roles have hundreds of older companies: past the newest, a plain
  // link and date each keeps every one reachable without a heavy page.
  const olderCards = older.slice(0, MAX_OLDER_CARDS);
  const olderLinks = older.slice(MAX_OLDER_CARDS);

  return (
    <div className="flex min-h-screen flex-col text-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <Navigation />
      <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-5 sm:px-6 sm:py-8 2xl:max-w-[2160px]">
        <Link href="/companies/hiring-for" className="mb-3 inline-flex items-center gap-1.5 text-sm text-neutral-400 transition-colors hover:text-white">
          <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Browse by Role
        </Link>
        <h1 className="text-2xl sm:text-3xl">{hub.role} jobs at startups</h1>
        <p className="mb-6 mt-1.5 text-sm text-neutral-400">
          {companies.length.toLocaleString('en-US')} early-stage {companies.length === 1 ? 'startup has' : 'startups have'} listed {hub.role} roles
          {' · '}
          {hiringNow.length > 0 ? (
            <span style={{ color: '#6ee7b7' }}>{hiringNow.length.toLocaleString('en-US')} in the last {HIRING_NOW_DAYS} days</span>
          ) : `none in the last ${HIRING_NOW_DAYS} days`}
        </p>

        {hiringNow.length > 0 && (
          <section className="mb-10">
            <h2 className="mb-3 text-base">
              <span aria-hidden="true" className="mr-2 inline-block h-2 w-2 rounded-full align-middle" style={{ background: '#34d399' }} />
              Hiring now
              <span className="ml-2.5 text-xs font-normal tracking-normal text-neutral-500">Posted in the last {HIRING_NOW_DAYS} days</span>
            </h2>
            <div className={CARD_GRID}>
              {hiringNow.map(({ card, day }) => (
                <CompanyCardLink key={card.slug} company={card} today={today} roleDay={day} roleLabel={hub.role} />
              ))}
            </div>
          </section>
        )}

        {older.length > 0 && (
          <section>
            <h2 className="mb-3 text-base">
              Older listings
              <span className="ml-2.5 text-xs font-normal tracking-normal text-neutral-500">Newest first. They may have filled the role.</span>
            </h2>
            <div className={CARD_GRID}>
              {olderCards.map(({ card, day }) => (
                <CompanyCardLink key={card.slug} company={card} today={today} roleDay={day} roleLabel={hub.role} />
              ))}
            </div>
            {olderLinks.length > 0 && (
              <ul className="mt-6 grid gap-x-6 border-t border-white/6 pt-4 text-sm grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))]">
                {olderLinks.map(({ card, day }) => (
                  <li key={card.slug}>
                    <a href={`/companies/${card.slug}`} className="flex items-baseline justify-between gap-3 border-b border-white/5 py-2 text-[#ccceda] hover:text-white">
                      <span className="truncate">{card.name}</span>
                      {day > 0 && <span className="flex-shrink-0 text-xs tabular-nums text-neutral-500">{formatDay(day)}</span>}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}

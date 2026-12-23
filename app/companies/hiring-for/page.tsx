import { Metadata } from 'next';
import Link from 'next/link';
import { listCompanyCards, listRoleHubs } from '../../../lib/companies';
import Navigation from '../../components/Navigation';
import Footer from '../../components/Footer';
import { HIRING_NOW_DAYS, isRecent, todayDay } from '../dates';
import { socialMetadata } from '@/lib/social-metadata';

export const metadata: Metadata = {
  title: 'Browse Startups by Role | FounderFlow',
  description: 'Find early-stage startups hiring for a specific role, from engineering to sales to operations.',
  alternates: {
    canonical: 'https://www.founderflow.space/companies/hiring-for',
  },
  ...socialMetadata({
    title: 'Browse Startups by Role | FounderFlow',
    description: 'Find early-stage startups hiring for a specific role, from engineering to sales to operations.',
    path: '/companies/hiring-for',
  }),
};

export default async function RoleHubIndexPage() {
  const [hubs, cards] = await Promise.all([listRoleHubs(), listCompanyCards()]);
  const today = todayDay();

  const hiringNow = new Map<string, number>();
  for (const card of cards) {
    card.keywords.forEach((role, i) => {
      if (isRecent(card.keywordDays[i], today)) hiringNow.set(role, (hiringNow.get(role) ?? 0) + 1);
    });
  }
  const active = hubs
    .filter((hub) => hiringNow.has(hub.role))
    .sort((a, b) => hiringNow.get(b.role)! - hiringNow.get(a.role)! || b.companies.length - a.companies.length);
  const quiet = hubs.filter((hub) => !hiringNow.has(hub.role));

  return (
    <div className="flex min-h-screen flex-col text-white">
      <Navigation />
      <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-5 sm:px-6 sm:py-8 2xl:max-w-[2160px]">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div>
            <h1 className="text-2xl sm:text-3xl">Browse by Role</h1>
            <p className="mt-1.5 text-sm text-neutral-400">
              Startups in the directory, grouped by the kind of role they&apos;re trying to fill.
            </p>
          </div>
          <Link href="/companies" className="btn btn-ghost btn-sm">All companies</Link>
        </header>

        {active.length > 0 && (
          <section>
            <h2 className="mb-3 text-base">
              <span aria-hidden="true" className="mr-2 inline-block h-2 w-2 rounded-full align-middle" style={{ background: '#34d399' }} />
              Hiring now
              <span className="ml-2.5 text-xs font-normal tracking-normal text-neutral-500">Roles posted in the last {HIRING_NOW_DAYS} days</span>
            </h2>
            <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(min(100%,210px),1fr))]">
              {active.map((hub) => (
                <Link
                  key={hub.slug}
                  href={`/companies/hiring-for/${hub.slug}`}
                  className="glass-card hover-lift flex min-w-0 flex-col p-4"
                  style={{ borderColor: 'rgba(180,151,214,.18)', backdropFilter: 'none' }}
                >
                  <span className="truncate text-[15px] font-semibold" style={{ color: 'var(--wisteria)' }}>{hub.role}</span>
                  <span className="mt-1.5 flex flex-wrap gap-x-2.5 text-xs tabular-nums">
                    <span style={{ color: '#6ee7b7' }}>{hiringNow.get(hub.role)!.toLocaleString('en-US')} hiring now</span>
                    <span className="text-neutral-500">{hub.companies.length.toLocaleString('en-US')} in total</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {quiet.length > 0 && (
          <section className={active.length > 0 ? 'mt-10' : ''}>
            <h2 className="mb-3 text-base">
              Older listings
              <span className="ml-2.5 text-xs font-normal tracking-normal text-neutral-500">Nothing new in the last {HIRING_NOW_DAYS} days</span>
            </h2>
            <div className="flex flex-wrap gap-2">
              {quiet.map((hub) => (
                <Link
                  key={hub.slug}
                  href={`/companies/hiring-for/${hub.slug}`}
                  className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm text-[#ccceda] transition-colors hover:bg-white/10 hover:text-white"
                  style={{ border: '1px solid rgba(255,255,255,.1)', background: 'rgba(255,255,255,.03)' }}
                >
                  {hub.role}
                  <span className="text-xs tabular-nums text-neutral-500">{hub.companies.length.toLocaleString('en-US')}</span>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}

import { Metadata } from 'next';
import Link from 'next/link';
import { listCompanyCards } from '../../lib/companies';
import Navigation from '../components/Navigation';
import Footer from '../components/Footer';
import CompanyIndexFilter from './CompanyIndexFilter';
import { HIRING_NOW_DAYS, isRecent, todayDay } from './dates';
import { socialMetadata } from '@/lib/social-metadata';

export const metadata: Metadata = {
  title: 'All companies hiring | FounderFlow',
  description: 'Browse every company in the FounderFlow directory — 1.5+ years of startup hiring history with direct founder contacts.',
  ...socialMetadata({
    title: 'All companies hiring | FounderFlow',
    description: 'Every startup that has posted on FounderFlow, with their full hiring history.',
    path: '/companies',
  }),
  alternates: {
    canonical: 'https://www.founderflow.space/companies',
  },
};

export default async function CompaniesPage() {
  // keywordDays is only for the role pages, so it stays out of what the browser gets.
  const companies = (await listCompanyCards()).map(({ keywordDays: _days, ...card }) => card);
  const today = todayDay();
  const hiringNow = companies.filter((c) => isRecent(c.newest, today)).length;

  return (
    <div className="flex min-h-screen flex-col text-white">
      <Navigation />
      <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-5 sm:px-6 sm:py-8 2xl:max-w-[2160px]">
        <header className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div>
            <h1 className="text-2xl sm:text-3xl">Companies hiring</h1>
            <p className="mt-1.5 text-sm text-neutral-400">
              {companies.length.toLocaleString('en-US')} companies &middot; 1.5+ years of startup hiring history
              {hiringNow > 0 && (
                <> &middot; <span style={{ color: '#6ee7b7' }}>{hiringNow.toLocaleString('en-US')} posted a role in the last {HIRING_NOW_DAYS} days</span></>
              )}
            </p>
          </div>
          <Link href="/companies/hiring-for" className="btn btn-ghost btn-sm">
            Browse by role
          </Link>
        </header>

        <CompanyIndexFilter companies={companies} today={today} />
      </main>
      <Footer />
    </div>
  );
}

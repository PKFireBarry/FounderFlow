"use client";

import { useUser } from '@clerk/nextjs';
import { useEffect, useState, useCallback } from 'react';
import { clientDb, collection, query, where, getDocs, Timestamp, deleteDoc, doc } from '@/lib/firebase/user-data';
import Link from 'next/link';
import Navigation from '../components/Navigation';
import PageLoading from '../components/PageLoading';
import { useToast } from '../hooks/useToast';
import IntegratedOutreachModal from '../components/IntegratedOutreachModal';
import ProfileEditor from '../components/ProfileEditor';
import ArchiveTab from '../components/ArchiveTab';
import ConfirmationModal from '../components/ConfirmationModal';
import EntryCard from '../opportunities/components/EntryCard';
import { ApplyIcon, BookmarkIcon, ChatIcon, LockIcon } from '../opportunities/components/Icons';
import { externalHref, STALE_AFTER_DAYS, type Founder } from '../opportunities/components/founder';
import NotificationSettings from '../components/NotificationSettings';
import { useSubscription } from '../hooks/useSubscription';
import PaywallModal from '../components/PaywallModal';
import FounderDetailModal from '../components/FounderDetailModal';
import { isValidActionableUrl } from '../../lib/url-validation';
import { isLockedContact } from '../../lib/contact-sentinels';
import { openOutreachChannel } from '../../lib/followups';

interface SavedJob {
  id: string;
  userId: string;
  jobId: string;
  savedAt?: Timestamp | null;
  // Job data
  company: string;
  company_info?: string;
  name?: string;
  role?: string;
  looking_for?: string;
  company_url?: string;
  url?: string;
  apply_url?: string;
  linkedinurl?: string;
  email?: string;
  published?: Timestamp | null;
}

interface UserProfile {
  resumeText: string;
  goals: string;
  resumeFilename: string;
}

// One width for the tabs and all three panels, so nothing shifts when you switch.
const CONTAINER = 'mx-auto max-w-7xl 2xl:max-w-[1600px] px-4';
const PANEL = 'rounded-2xl border border-white/10 bg-[#11121b] p-4 sm:p-6';
const FIELD = 'focus-ring rounded-lg border border-white/10 bg-[#141522] px-3 py-2 text-sm text-white';

const TABS = [
  { key: 'contacts', label: 'Contacts', paid: false },
  { key: 'context', label: 'Context Settings', paid: true },
  { key: 'archive', label: 'Archive', paid: true },
] as const;

const PAGE_BTN = 'focus-ring rounded-lg border border-white/10 px-3 py-1.5 text-sm text-[#ccceda] transition-colors hover:bg-white/5 hover:text-white disabled:cursor-not-allowed disabled:opacity-40';

// Same outline as a contact card, so the grid doesn't jump when the contacts arrive.
function ContactSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col rounded-2xl border border-white/10 bg-[#11121b] p-4">
      <div className="flex items-start gap-3">
        <div className="skeleton h-12 w-12 shrink-0" />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="skeleton h-4 w-3/4" />
          <div className="skeleton h-3 w-full" />
          <div className="skeleton h-3 w-1/2" />
        </div>
      </div>
      <div className="mt-6 space-y-3">
        <div className="skeleton h-3 w-1/3" />
        <div className="skeleton h-6 w-2/3" />
        <div className="skeleton h-6 w-1/2" />
      </div>
      <div className="mt-8 border-t border-white/10 pt-4">
        <div className="skeleton h-3 w-full" />
        <div className="skeleton mt-4 h-10 w-full" />
      </div>
    </div>
  );
}

const META_LABEL = "text-[9px] font-semibold uppercase tracking-wider text-neutral-500 mb-0.5";

const STAGE_CLASS: Record<string, string> = {
  sent: 'bg-[#7f8bb3]/20 text-[#7f8bb3]',
  responded: 'bg-[#b497d6]/20 text-[#b497d6]',
  in_talks: 'bg-[#c7a8e6]/20 text-[#c7a8e6]',
  interviewing: 'bg-[#e1e2ef]/20 text-[#e1e2ef]',
  rejected: 'bg-[#9b4444]/20 text-[#9b4444]',
  connected: 'bg-[#7fb3a6]/20 text-[#7fb3a6]',
  ghosted: 'bg-[#8b7f7f]/20 text-[#8b7f7f]',
};

// Saved rows hold blanks as "n/a" text, and `published` is either a timestamp
// or the date text the directory card was showing when it was saved.
function toFounder(job: SavedJob): Founder {
  const clean = (v?: string) => {
    const text = (v ?? '').trim();
    return /^(n\/?a|unknown|unknown company|null|undefined|none)?$/i.test(text) ? null : text;
  };
  const valid = (v: string | undefined, context: 'apply_url' | 'linkedin_url' | 'careers_url' | 'company_url') =>
    v && isValidActionableUrl(v, { context }) ? v : null;

  const published: unknown = job.published;
  const date = typeof published === 'string'
    ? new Date(published.split(' • ')[0])
    : job.published?.toDate?.() ?? null;
  const publishedDate = date && !isNaN(date.getTime()) ? date : null;
  const daysOld = publishedDate
    ? Math.max(0, Math.floor(Date.now() / 86_400_000) - Math.floor(publishedDate.getTime() / 86_400_000))
    : null;

  const applyUrl = valid(job.apply_url, 'apply_url');
  const careersUrl = job.url !== job.apply_url ? valid(job.url, 'careers_url') : null;
  const companyUrl = job.company_url !== job.apply_url && job.company_url !== job.url ? valid(job.company_url, 'company_url') : null;
  const email = clean(job.email)?.replace(/^mailto:/i, '');

  return {
    id: job.id,
    company: clean(job.company),
    companyDomain: null,
    companyInfo: clean((job.company_info || '').replace(/^\s*n\/a\b\s*/i, '').replace(/^\((.*)\)$/, '$1')),
    name: clean(job.name),
    role: clean(job.role),
    lookingForTags: (job.looking_for || '').split(/[,;\n]/).map(t => clean(t)).filter((t): t is string => !!t),
    restCount: 0,
    companyUrl,
    rolesUrl: careersUrl,
    apply_url: applyUrl,
    linkedinUrl: valid(job.linkedinurl, 'linkedin_url'),
    emailHref: email && email.includes('@') ? `mailto:${email}` : null,
    published: publishedDate ? publishedDate.toLocaleDateString() : 'N/A',
    daysOld,
    publishedDate,
    isStale: daysOld !== null && daysOld > STALE_AFTER_DAYS,
  };
}

export default function Dashboard() {
  const { isSignedIn, isLoaded, user } = useUser();
  const [savedJobs, setSavedJobs] = useState<SavedJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'contacts' | 'context' | 'archive'>('contacts');
  const [sortBy, setSortBy] = useState('most_recent');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [entriesPerPage, setEntriesPerPage] = useState(8);
  const [selectedJobForOutreach, setSelectedJobForOutreach] = useState<SavedJob | null>(null);
  const [showOutreachModal, setShowOutreachModal] = useState(false);
  const [jobToDelete, setJobToDelete] = useState<SavedJob | null>(null);
  const [detailsId, setDetailsId] = useState<string | null>(null);
  // Looked up by id, so the open window fills in once the contact is revealed.
  const detailsJob = savedJobs.find(j => j.id === detailsId) ?? null;
  // Free accounts only: how many of today's 3 reveals are left. The server does the counting.
  const [revealQuota, setRevealQuota] = useState<{ limit: number; remaining: number; resetsAt: number | null } | null>(null);
  const [revealingId, setRevealingId] = useState<string | null>(null);
  const [showPaywall, setShowPaywall] = useState(false);
  const { ToastContainer, error: showError } = useToast();
  const [, setUserProfile] = useState<UserProfile | null>(null);
  const { isPaid, loading: planLoading } = useSubscription();

  // Memoize the profile update callback to prevent unnecessary re-renders
  const handleProfileUpdate = useCallback((profile: UserProfile) => {
    setUserProfile(profile);
  }, []);

  const tsToMs = (ts?: Timestamp | null): number => {
    if (!ts) return 0;
    return ts.toMillis();
  };

  const loadSavedJobs = useCallback(async () => {
    if (!user?.id) return;
    try {
      const q = query(
        collection(clientDb, "saved_jobs"),
        where("userId", "==", user.id)
      );
      const snapshot = await getDocs(q);
      setSavedJobs(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as SavedJob[]);
    } catch (error) {
      console.error("Error loading saved jobs:", error);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn || !user?.id) {
      setLoading(false);
      return;
    }
    loadSavedJobs();
  }, [isLoaded, isSignedIn, user?.id, loadSavedJobs]);

  const loadRevealQuota = useCallback(async () => {
    try {
      const res = await fetch('/api/reveals');
      if (res.ok) setRevealQuota((await res.json()).quota ?? null);
    } catch { /* the details still open, with the upgrade as the only way in */ }
  }, []);

  useEffect(() => {
    if (isSignedIn && !planLoading && !isPaid) loadRevealQuota();
  }, [isSignedIn, planLoading, isPaid, loadRevealQuota]);

  // Spends one of today's reveals on a saved contact, the same way the directory
  // does. The list is read again because one founder can have several listings
  // saved, and they all open together.
  const revealContact = async (job: SavedJob) => {
    setRevealingId(job.id);
    try {
      const res = await fetch(`/api/opportunities/${encodeURIComponent(job.jobId)}/reveal`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (data?.quota) setRevealQuota(data.quota);
      if (res.ok) await loadSavedJobs();
      else if (res.status === 404) showError("This listing is no longer in the directory, so its contact can't be revealed. No reveal was used.");
      // Out of reveals: the open window already switches to saying so.
      else if (!data?.quota) showError("That didn't work. Please try again.");
    } catch {
      showError("That didn't work. Please try again.");
    } finally {
      setRevealingId(null);
    }
  };

  // Onboarding: switch to context tab via URL param or custom event
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('tab') === 'context') setActiveTab('context');

    const handler = (e: Event) => {
      const tab = (e as CustomEvent<{ tab: string }>).detail?.tab;
      if (tab === 'context') setActiveTab('context');
      if (tab === 'contacts') setActiveTab('contacts');
    };
    window.addEventListener('onboarding:switch-tab', handler);

    return () => window.removeEventListener('onboarding:switch-tab', handler);
  }, []);


  const confirmDeleteJob = () => {
    if (jobToDelete) {
      removeSavedJob(jobToDelete.id);
      setJobToDelete(null);
    }
  };

  // Remove a saved contact from user's saved list
  const removeSavedJob = async (savedJobDocId: string) => {
    try {
      const jobToDelete = savedJobs.find(j => j.id === savedJobDocId);

      // Delete by querying for the jobId instead of using document ID
      if (jobToDelete?.jobId) {
        const q = query(
          collection(clientDb, "saved_jobs"),
          where("userId", "==", user?.id),
          where("jobId", "==", jobToDelete.jobId)
        );
        const snapshot = await getDocs(q);
        const deletePromises = snapshot.docs.map(doc => deleteDoc(doc.ref));
        await Promise.all(deletePromises);

        // Log to server console
        await fetch('/api/debug-saved-jobs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'delete_by_jobId',
            jobId: jobToDelete.jobId,
            jobData: { company: jobToDelete?.company },
            deletedDocs: snapshot.docs.length
          })
        });
      } else {
        // Fallback to document ID deletion
        await deleteDoc(doc(clientDb, "saved_jobs", savedJobDocId));

        await fetch('/api/debug-saved-jobs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'delete_by_docId',
            docId: savedJobDocId,
            jobData: { company: jobToDelete?.company }
          })
        });
      }

      // Update local state immediately
      setSavedJobs(prev => prev.filter(j => j.id !== savedJobDocId));

    } catch (error) {
      console.error("Delete failed:", error);
      alert("Failed to delete contact. Error: " + (error as Error).message);
    }
  };

  // Fetch outreach records to get the latest stage for each contact
  const [outreachRecords, setOutreachRecords] = useState<any[]>([]);

  useEffect(() => {
    if (!isSignedIn || !user?.id) return;

    const loadOutreachRecords = async () => {
      try {
        const q = query(
          collection(clientDb, "outreach_records"),
          where("ownerUserId", "==", user.id)
        );
        const snapshot = await getDocs(q);

        const records = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));

        setOutreachRecords(records);
      } catch (error) {
        console.error("Error loading outreach records:", error);
      }
    };

    loadOutreachRecords();
    // Answering a reminder or saving a message changes a contact's stage: show it straight away.
    return openOutreachChannel(loadOutreachRecords).close;
  }, [isSignedIn, user?.id]);

  // Get the latest outreach info for a specific contact
  const getLatestOutreachInfo = (founderName: string, company: string) => {
    // Find all outreach records for this founder/company combination
    const contactRecords = outreachRecords.filter(record =>
      record.founderName === founderName && record.company === company
    );

    if (contactRecords.length === 0) {
      return { lastOutreach: 'never', stage: null, stageDisplay: null };
    }

    // Sort by creation date to get the most recent
    const sortedRecords = contactRecords.sort((a, b) => {
      const dateA = a.createdAt?.toDate?.() || new Date(a.createdAt || 0);
      const dateB = b.createdAt?.toDate?.() || new Date(b.createdAt || 0);
      return dateB.getTime() - dateA.getTime();
    });

    const latestRecord = sortedRecords[0];
    const createdDate = latestRecord.createdAt?.toDate?.() || new Date(latestRecord.createdAt || 0);

    // Calculate time ago
    const now = new Date();
    const diffMs = now.getTime() - createdDate.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    const diffWeeks = Math.floor(diffDays / 7);

    let lastOutreach;
    if (diffDays < 1) lastOutreach = 'today';
    else if (diffDays === 1) lastOutreach = '1 day ago';
    else if (diffDays < 7) lastOutreach = `${diffDays} days ago`;
    else if (diffWeeks === 1) lastOutreach = '1 week ago';
    else lastOutreach = `${diffWeeks} weeks ago`;

    // Stage display names
    const stageDisplayNames: Record<string, string> = {
      sent: "Sent",
      responded: "Responded",
      in_talks: "In Talks",
      interviewing: "Interviewing",
      rejected: "Rejected",
      connected: "Connected",
      ghosted: "Ghosted"
    };

    return {
      lastOutreach,
      stage: latestRecord.stage,
      stageDisplay: stageDisplayNames[latestRecord.stage] || latestRecord.stage,
      messageType: latestRecord.messageType
    };
  };

  const filteredJobs = savedJobs.filter(job => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return (
      job.company?.toLowerCase().includes(query) ||
      job.company_info?.toLowerCase().includes(query) ||
      job.name?.toLowerCase().includes(query) ||
      job.role?.toLowerCase().includes(query) ||
      job.looking_for?.toLowerCase().includes(query)
    );
  });

  const sortedJobs = [...filteredJobs].sort((a, b) => {
    switch (sortBy) {
      case 'most_recent':
        return tsToMs(b.savedAt) - tsToMs(a.savedAt);
      case 'a_to_z':
        return (a.name || a.company || '').localeCompare(b.name || b.company || '');
      case 'last_outreach':
        // Sort by most recent outreach activity
        const aOutreach = getLatestOutreachInfo(a.name || '', a.company || '');
        const bOutreach = getLatestOutreachInfo(b.name || '', b.company || '');

        // If neither has outreach, sort by saved date
        if (aOutreach.lastOutreach === 'never' && bOutreach.lastOutreach === 'never') {
          return tsToMs(b.savedAt) - tsToMs(a.savedAt);
        }

        // If one has outreach and other doesn't, prioritize the one with outreach
        if (aOutreach.lastOutreach === 'never') return 1;
        if (bOutreach.lastOutreach === 'never') return -1;

        // Both have outreach, get the actual records to compare dates
        const aRecords = outreachRecords.filter(record =>
          record.founderName === (a.name || '') && record.company === (a.company || '')
        );
        const bRecords = outreachRecords.filter(record =>
          record.founderName === (b.name || '') && record.company === (b.company || '')
        );

        const aLatest = aRecords.sort((x, y) => {
          const dateX = x.createdAt?.toDate?.() || new Date(x.createdAt || 0);
          const dateY = y.createdAt?.toDate?.() || new Date(y.createdAt || 0);
          return dateY.getTime() - dateX.getTime();
        })[0];

        const bLatest = bRecords.sort((x, y) => {
          const dateX = x.createdAt?.toDate?.() || new Date(x.createdAt || 0);
          const dateY = y.createdAt?.toDate?.() || new Date(y.createdAt || 0);
          return dateY.getTime() - dateX.getTime();
        })[0];

        const aDate = aLatest?.createdAt?.toDate?.() || new Date(aLatest?.createdAt || 0);
        const bDate = bLatest?.createdAt?.toDate?.() || new Date(bLatest?.createdAt || 0);

        return bDate.getTime() - aDate.getTime();
      default:
        return 0;
    }
  });

  // Pagination
  const totalEntries = sortedJobs.length;
  const totalPages = Math.ceil(totalEntries / entriesPerPage);
  // Removing the only contact on the last page steps back a page instead of showing an empty one.
  const page = Math.min(currentPage, Math.max(1, totalPages));
  const startIndex = (page - 1) * entriesPerPage;
  const endIndex = startIndex + entriesPerPage;
  const paginatedJobs = sortedJobs.slice(startIndex, endIndex);

  // Reset to page 1 when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, sortBy, entriesPerPage]);

  if (!isLoaded) return <PageLoading />;

  if (!isSignedIn) {
    return (
      <div className="min-h-screen">
        <Navigation />
        <div className="flex items-center justify-center min-h-[calc(100vh-4rem)] px-4">
          <div className={`${PANEL} max-w-md text-center`}>
            <h1 className="text-2xl font-semibold text-white mb-2">Welcome to Founder Flow</h1>
            <p className="text-[#ccceda]">Sign in to save opportunities and manage your outreach</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen antialiased">
      <Navigation />

      {/* Tabs */}
      <div className={`${CONTAINER} pt-4 sm:pt-6`}>
        <div role="tablist" aria-label="Page sections" className="flex w-full sm:inline-flex sm:w-auto gap-1 rounded-xl border border-white/10 panel p-1 text-sm">
          {TABS.map((tab) => {
            const selected = activeTab === tab.key;
            const locked = tab.paid && !isPaid;
            return (
              <button
                key={tab.key}
                id={`tab-${tab.key}-btn`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`tab-${tab.key}`}
                data-tour={tab.key === 'context' ? 'tour-resume-upload' : undefined}
                className={`tab-btn focus-ring inline-flex flex-1 sm:flex-none items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 sm:px-4 py-2 font-medium ${selected ? 'bg-[var(--lavender-web)] text-[#0f1018]' : 'text-neutral-300'}`}
                onClick={() => {
                  if (locked) {
                    if (!planLoading) setShowPaywall(true);
                  } else setActiveTab(tab.key);
                }}
              >
                {tab.label}
                {locked && !planLoading && <LockIcon className="h-3 w-3 text-yellow-400" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Contacts Tab */}
      {activeTab === 'contacts' && (
        <section id="tab-contacts" role="tabpanel" aria-labelledby="tab-contacts-btn" data-tour="tour-saved-contacts" className={`${CONTAINER} py-5 sm:py-8`}>
          {/* Page title and count */}
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h1 className="text-lg sm:text-xl font-semibold text-white">Saved Founder Contacts</h1>
            {!loading && (
              <span className="text-xs sm:text-sm text-[#ccceda]">Showing {paginatedJobs.length} of {totalEntries}</span>
            )}
          </div>

          {/* Search, sort and page size */}
          <div className="mb-5 flex flex-wrap items-center gap-3">
            <div className="relative w-full md:w-auto md:flex-1">
              <svg className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-[#a9abb6]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              {/* paddingLeft is inline because the global input style would override the class */}
              <input
                type="search"
                aria-label="Search saved contacts"
                placeholder="Search by keywords"
                className={`${FIELD} w-full placeholder-[#a9abb6]`}
                style={{ paddingLeft: '2.25rem' }}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-[#ccceda]">
              Sort
              <select className={FIELD} value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                <option className="text-neutral-900" value="most_recent">Most Recent</option>
                <option className="text-neutral-900" value="last_outreach">Last Outreach</option>
                <option className="text-neutral-900" value="a_to_z">A → Z</option>
              </select>
            </label>
            <label className="ml-auto md:ml-0 flex items-center gap-2 text-sm text-[#ccceda]">
              Per page
              <select className={FIELD} value={entriesPerPage} onChange={(e) => setEntriesPerPage(Number(e.target.value))}>
                <option className="text-neutral-900" value="8">8</option>
                <option className="text-neutral-900" value="25">25</option>
                <option className="text-neutral-900" value="50">50</option>
              </select>
            </label>
          </div>

          {/* Cards grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
            {loading ? (
              [...Array(8)].map((_, i) => <ContactSkeleton key={i} />)
            ) : paginatedJobs.length === 0 ? (
              <div className="col-span-full rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-4 py-14 text-center">
                <div className="w-14 h-14 panel rounded-full flex items-center justify-center mx-auto mb-4">
                  <BookmarkIcon className="h-6 w-6 text-[var(--wisteria)]" />
                </div>
                <h3 className="text-lg font-medium text-white mb-2">{searchQuery ? 'No contacts found' : 'No saved contacts yet'}</h3>
                <p className="text-[#ccceda] mb-6 max-w-sm mx-auto">
                  {searchQuery ? 'Try adjusting your search terms.' : 'Browse opportunities and save contacts to start building your network.'}
                </p>
                {searchQuery ? (
                  <button type="button" onClick={() => setSearchQuery('')} className="btn btn-ghost">
                    Clear search
                  </button>
                ) : (
                  <Link href="/opportunities" className="btn btn-primary">
                    Browse the Directory
                  </Link>
                )}
              </div>
            ) : (
              paginatedJobs.map((job) => {
                const founder = toFounder(job);
                const outreachInfo = getLatestOutreachInfo(job.name || '', job.company || '');
                const hasApply = !!job.apply_url && isValidActionableUrl(job.apply_url, { context: 'apply_url' });
                const openOutreach = () => {
                  if (isPaid) {
                    setSelectedJobForOutreach(job);
                    setShowOutreachModal(true);
                  } else {
                    setShowPaywall(true);
                  }
                };

                // Outreach is Pro only, so on a free account the card opens the
                // contact's details, where a locked one can be revealed.
                const openCard = () => {
                  if (isPaid) return openOutreach();
                  if (isLockedContact(founder.linkedinUrl, founder.emailHref)) loadRevealQuota();
                  setDetailsId(job.id);
                };

                return (
                  <EntryCard
                    key={job.id}
                    founder={founder}
                    isSaved
                    isSignedIn
                    // Saved copies hold placeholders until the account reveals
                    // the contact, so show whatever isn't a placeholder.
                    anonFreePreview
                    onSave={() => {}}
                    onCardClick={openCard}
                    onOutreach={openOutreach}
                    headerAction={
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setJobToDelete(job);
                        }}
                        aria-label="Remove saved contact"
                        className="focus-ring inline-flex items-center justify-center rounded-lg border border-white/10 p-1.5 text-neutral-500 hover:bg-white/10 hover:text-white flex-shrink-0"
                      >
                        <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4"><path d="M9 3h6a1 1 0 0 1 1 1v2h4v2h-1v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V8H4V6h4V4a1 1 0 0 1 1-1Zm2 5h2v10h-2V8Z" /></svg>
                      </button>
                    }
                    actions={
                      <div className="flex justify-center gap-2 py-2">
                        <button
                          type="button"
                          data-tour="tour-generate-ai"
                          onClick={(e) => { e.stopPropagation(); openOutreach(); }}
                          className="card-action !max-w-none whitespace-nowrap"
                          style={isPaid
                            ? { background: 'linear-gradient(90deg, var(--wisteria), var(--lavender-web))', color: '#0f1018' }
                            : { background: 'rgba(180,151,214,.06)', border: '1px solid rgba(180,151,214,.2)', color: 'var(--wisteria)' }}
                        >
                          {isPaid ? <ChatIcon /> : <LockIcon />}
                          {hasApply ? 'Outreach' : 'Generate Outreach'}
                        </button>
                        {hasApply && job.apply_url && (
                          <a
                            href={externalHref(job.apply_url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="card-action !max-w-none"
                            style={{ background: 'rgba(52,211,153,.1)', border: '1px solid rgba(52,211,153,.25)', color: '#6ee7b7' }}
                          >
                            <ApplyIcon className="h-3.5 w-3.5" />
                            Apply
                          </a>
                        )}
                      </div>
                    }
                    meta={
                      <dl className="mb-2.5 grid grid-cols-2 gap-x-2 gap-y-2 text-xs">
                        <div>
                          <dt className={META_LABEL}>Added</dt>
                          <dd className="text-neutral-400">{job.savedAt && job.savedAt.toDate ? job.savedAt.toDate().toLocaleDateString() : 'Unknown'}</dd>
                        </div>
                        <div className="text-right">
                          <dt className={META_LABEL}>Last outreach</dt>
                          <dd className="text-neutral-400">{outreachInfo.lastOutreach}</dd>
                        </div>
                        {outreachInfo.stage && (
                          <>
                            <div>
                              <dt className={META_LABEL}>Current stage</dt>
                              <dd>
                                <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${STAGE_CLASS[outreachInfo.stage] ?? 'bg-neutral-500/20 text-neutral-400'}`}>
                                  {outreachInfo.stageDisplay}
                                </span>
                              </dd>
                            </div>
                            <div className="text-right">
                              <dt className={META_LABEL}>Channel</dt>
                              <dd className="text-neutral-400">{outreachInfo.messageType === 'email' ? 'Email' : 'LinkedIn'}</dd>
                            </div>
                          </>
                        )}
                      </dl>
                    }
                  />
                );
              })
            )}
          </div>

          {/* Pagination */}
          {!loading && totalPages > 1 && (
            <nav aria-label="Pages" className="mt-8 flex flex-wrap items-center justify-center gap-1.5">
              <button type="button" onClick={() => setCurrentPage(Math.max(1, page - 1))} disabled={page === 1} className={PAGE_BTN}>
                Prev
              </button>
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                let pageNum;
                if (totalPages <= 5) {
                  pageNum = i + 1;
                } else if (page <= 3) {
                  pageNum = i + 1;
                } else if (page >= totalPages - 2) {
                  pageNum = totalPages - 4 + i;
                } else {
                  pageNum = page - 2 + i;
                }

                return (
                  <button
                    key={pageNum}
                    type="button"
                    aria-current={page === pageNum ? 'page' : undefined}
                    onClick={() => setCurrentPage(pageNum)}
                    className={page === pageNum
                      ? 'focus-ring min-w-9 rounded-lg border border-transparent bg-[var(--lavender-web)] px-3 py-1.5 text-sm font-semibold text-[#0f1018]'
                      : `${PAGE_BTN} min-w-9`}
                  >
                    {pageNum}
                  </button>
                );
              })}
              <button type="button" onClick={() => setCurrentPage(Math.min(totalPages, page + 1))} disabled={page === totalPages} className={PAGE_BTN}>
                Next
              </button>
            </nav>
          )}
        </section>
      )}

      {/* Context Settings Tab */}
      {activeTab === 'context' && (
        <section id="tab-context" role="tabpanel" aria-labelledby="tab-context-btn" className={`${CONTAINER} py-5 sm:py-8`}>
          <div className="mb-5">
            <h1 className="text-lg sm:text-xl font-semibold text-white">Outreach Context Settings</h1>
            <p className="text-sm text-[#ccceda]">Configure your personal details, AI context, and notification preferences.</p>
          </div>
          {/* Very wide screens: reminders sit beside the profile instead of under it */}
          <div className="grid gap-6 2xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] 2xl:items-start">
            <div data-tour="tour-context-section" className={PANEL}>
              <ProfileEditor onProfileUpdate={handleProfileUpdate} />
            </div>
            <div className={PANEL}>
              <NotificationSettings />
            </div>
          </div>
        </section>
      )}

      {/* Archive Tab */}
      {activeTab === 'archive' && (
        <section id="tab-archive" role="tabpanel" aria-labelledby="tab-archive-btn" className={`${CONTAINER} py-5 sm:py-8`}>
          <ArchiveTab />
        </section>
      )}

      {/* AI Outreach Modal */}
      {showOutreachModal && selectedJobForOutreach && (
        <IntegratedOutreachModal
          jobData={selectedJobForOutreach}
          userProfile={null}
          onClose={() => {
            setShowOutreachModal(false);
            setSelectedJobForOutreach(null);
          }}
        />
      )}

      {/* Contact details, for free accounts */}
      {detailsJob && (() => {
        const founder = toFounder(detailsJob);
        return (
          <FounderDetailModal
            founderData={founder}
            onClose={() => setDetailsId(null)}
            onSave={() => {
              setJobToDelete(detailsJob);
              setDetailsId(null);
            }}
            isSaved
            anonFreePreview
            freeReveal={revealQuota && isLockedContact(founder.linkedinUrl, founder.emailHref)
              ? { ...revealQuota, busy: revealingId === detailsJob.id, onReveal: () => revealContact(detailsJob) }
              : null}
          />
        );
      })()}

      <ToastContainer />

      {/* Delete Contact Confirmation Modal */}
      <ConfirmationModal
        isOpen={!!jobToDelete}
        onClose={() => setJobToDelete(null)}
        onConfirm={confirmDeleteJob}
        title="Remove Contact"
        message={`Are you sure you want to remove ${jobToDelete?.name || jobToDelete?.company} from your saved contacts? This action cannot be undone.`}
        confirmText="Remove"
        cancelText="Cancel"
      />

      {/* Paywall Modal */}
      <PaywallModal
        isOpen={showPaywall}
        onClose={() => setShowPaywall(false)}
        feature="Premium Features"
        description="Upgrade to access outreach generation, context settings, message archive, and all contact information including LinkedIn profiles and email addresses."
      />
    </div>
  );
}
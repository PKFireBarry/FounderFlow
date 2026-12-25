"use client";

import React, { useEffect, useState, useRef, useCallback, useMemo } from "react";
import { clientDb, collection, getDocs, query, addDoc, doc, deleteDoc, where } from '@/lib/firebase/user-data';
import { useUser, SignUpButton } from '@clerk/nextjs';
import { usePostHog } from 'posthog-js/react';
import Navigation from "../components/Navigation";
import FounderDetailModal from "../components/FounderDetailModal";
import IntegratedOutreachModal from "../components/IntegratedOutreachModal";
import PaywallModal from "../components/PaywallModal";
import { useSubscription } from "../hooks/useSubscription";
import { isValidApplyUrl } from "../../lib/url-validation";
import { extractRoleKeywords } from "@/lib/entry-helpers";
import { isNA, firstNonNA, chooseLinks } from "../../lib/entry-links";
import { isLockedContact } from "../../lib/contact-sentinels";
import TagFilter from "./components/TagFilter";
import ViewToggle, { type ViewMode } from "./components/ViewToggle";
import EntryCard from "./components/EntryCard";
import EntryRow, { ListHeader } from "./components/EntryRow";
import SidePanel from "./components/SidePanel";
import { STALE_AFTER_DAYS, jobData, type Founder } from "./components/founder";

interface ToastData {
  message: string;
  action?: { label: string; href: string };
}

// Toast notification component
function Toast({ data, onClose }: { data: ToastData; onClose: () => void }) {
  useEffect(() => {
    const timer = setTimeout(() => {
      onClose();
    }, 4000);
    return () => clearTimeout(timer);
  }, [onClose]);

  return (
    <div className="pointer-events-auto rounded-xl border px-3 py-2 text-sm shadow-lg flex items-center gap-3"
      style={{
        borderColor: 'rgba(180,151,214,.3)',
        background: 'rgba(180,151,214,.12)',
        color: 'var(--wisteria)'
      }}>
      <span>{data.message}</span>
      {data.action && (
        <a
          href={data.action.href}
          className="text-xs font-semibold underline underline-offset-2 hover:opacity-80 flex-shrink-0"
        >
          {data.action.label}
        </a>
      )}
    </div>
  );
}


interface EntryDoc {
  id: string;
  [key: string]: any;
}

function tagsFrom(value: any, max = 6): string[] {
  if (isNA(value)) return [];
  const items = String(value)
    .split(",")
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && !isNA(t));
  const uniq: string[] = [];
  for (const t of items) if (!uniq.includes(t)) uniq.push(t);
  return uniq.slice(0, max);
}


const LIST_PAGE = 40;

// The list is a wide table, so phones and upright tablets get cards only.
const LIST_QUERY =
  "(pointer: fine) and (min-width: 768px), (orientation: landscape) and (min-width: 1024px) and (min-height: 500px)";
// The side panel needs room beside the list; below this the popup is used.
const PANEL_QUERY = "(min-width: 1024px)";

function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setMatches(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [query]);
  return matches;
}

export default function EntryPage() {
  const { isSignedIn, user } = useUser();
  const posthog = usePostHog();
  const [items, setItems] = useState<EntryDoc[]>([]);
  // True while only the newest listings are in and the rest are on their way.
  const [loadingRest, setLoadingRest] = useState(false);
  const [savedJobIds, setSavedJobIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastData | null>(null);
  // Free accounts only: how many of today's 3 reveals are left. The server
  // enforces the limit; this only drives the button text.
  const [revealQuota, setRevealQuota] = useState<{ limit: number; remaining: number; resetsAt: number | null } | null>(null);
  const [revealingId, setRevealingId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Keeps the last listing in the panel while it slides shut.
  const [closingId, setClosingId] = useState<string | null>(null);
  useEffect(() => {
    if (selectedId) {
      setClosingId(selectedId);
      return;
    }
    const timer = setTimeout(() => setClosingId(null), 350);
    return () => clearTimeout(timer);
  }, [selectedId]);
  // The list scrolls inside the window, so a new page starts it at the top again.
  const listRef = useRef<HTMLDivElement>(null);
  const scrollListTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    listRef.current?.scrollTo({ top: 0 });
  };
  const [outreachTarget, setOutreachTarget] = useState<Founder | null>(null);
  const [showUpgrade, setShowUpgrade] = useState(false);
  const { isPaid } = useSubscription();
  const isWide = useMediaQuery(PANEL_QUERY);
  const listAllowed = useMediaQuery(LIST_QUERY);
  const [anonModalCount, setAnonModalCount] = useState(0);
  const [anonViewedIds, setAnonViewedIds] = useState<Set<string>>(new Set());
  const [showSoftGate, setShowSoftGate] = useState(false);
  const [softGateDismissed, setSoftGateDismissed] = useState(false);
  // filters and pagination
  const [q, setQ] = useState("");
  const [skillsQ, setSkillsQ] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [onlyRoles, setOnlyRoles] = useState(false);
  const [onlyLinkedIn, setOnlyLinkedIn] = useState(false);
  const [onlyEmail, setOnlyEmail] = useState(false);
  const [selectedTags, setSelectedTags] = useState<Set<string>>(new Set());
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  // viewMode is the saved preference; view is what this screen can show.
  const view: ViewMode = listAllowed ? viewMode : "grid";
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    const handler = () => setMobileFiltersOpen(true);
    // The tour points at a card and its Save button, which the list doesn't have.
    const showCards = () => setViewMode("grid");
    window.addEventListener('onboarding:open-filters', handler);
    window.addEventListener('onboarding:show-cards', showCards);
    return () => {
      window.removeEventListener('onboarding:open-filters', handler);
      window.removeEventListener('onboarding:show-cards', showCards);
    };
  }, []);

  const toggleTag = useCallback((tag: string) => {
    setSelectedTags((prev) => {
      const next = new Set(prev);
      if (next.has(tag)) next.delete(tag);
      else next.add(tag);
      return next;
    });
  }, []);

  const clearTags = useCallback(() => setSelectedTags(new Set()), []);

  const [sortBy, setSortBy] = useState<"date_desc" | "date_asc" | "company_az">("date_desc");
  const [currentPage, setCurrentPage] = useState(1);
  const [entriesPerPage, setEntriesPerPage] = useState(12);

  // Auto-fit entries to viewport height
  useEffect(() => {
    function computeFit() {
      const vw = window.innerWidth;
      // A list is for scanning, so it scrolls: a fixed, dense page.
      if (view === "list") return LIST_PAGE;

      // Cards: enough to scroll through. Fitting one screen showed only 4 of thousands.
      const cols = vw >= 1536 ? 5 : vw >= 1280 ? 4 : vw >= 1024 ? 3 : vw >= 640 ? 2 : 1;
      return cols === 1 ? 12 : cols * 5;
    }
    // Set initial fit and reset page
    setEntriesPerPage(computeFit());
    if (!restoredRef.current) setCurrentPage(1);
    // On resize, only update entries per page — don't reset page (mobile address bar show/hide triggers resize)
    const onResize = () => { setEntriesPerPage(computeFit()); };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [view]);
  const prevFiltersRef = useRef({ q: "", skillsQ: "", onlyRoles: false, onlyLinkedIn: false, onlyEmail: false, sortBy: "date_desc" as "date_desc" | "date_asc" | "company_az", selectedTagsSize: 0 });
  const restoredRef = useRef(false);

  // Reset to page 1 when filters change
  useEffect(() => {
    if (
      prevFiltersRef.current.q !== q ||
      prevFiltersRef.current.skillsQ !== skillsQ ||
      prevFiltersRef.current.onlyRoles !== onlyRoles ||
      prevFiltersRef.current.onlyLinkedIn !== onlyLinkedIn ||
      prevFiltersRef.current.onlyEmail !== onlyEmail ||
      prevFiltersRef.current.sortBy !== sortBy ||
      prevFiltersRef.current.selectedTagsSize !== selectedTags.size
    ) {
      prevFiltersRef.current = { q, skillsQ, onlyRoles, onlyLinkedIn, onlyEmail, sortBy, selectedTagsSize: selectedTags.size };
      setCurrentPage(1);
    }
  }, [q, skillsQ, onlyRoles, onlyLinkedIn, onlyEmail, sortBy, selectedTags.size]);

  // PostHog: track page view with auth state
  useEffect(() => {
    if (posthog) {
      posthog.capture('opportunities_page_viewed', {
        auth_state: !isSignedIn ? 'anonymous' : 'free'
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveOppsState = useCallback(() => {
    try {
      sessionStorage.setItem('ff_opps_state', JSON.stringify({
        q, onlyRoles, onlyLinkedIn, onlyEmail,
        selectedTags: [...selectedTags],
        viewMode, sortBy, currentPage,
        scrollY: window.scrollY,
        listScroll: listRef.current?.scrollTop ?? 0,
      }));
    } catch { /* ignore */ }
  }, [q, onlyRoles, onlyLinkedIn, onlyEmail, selectedTags, viewMode, sortBy, currentPage]);

  // Restore filter state + scroll position when navigating back from a company page
  useEffect(() => {
    const saved = sessionStorage.getItem('ff_opps_state');
    if (saved) {
      try {
        const s = JSON.parse(saved);
        restoredRef.current = true;
        prevFiltersRef.current = {
          q: s.q ?? "",
          skillsQ: "",
          onlyRoles: !!s.onlyRoles,
          onlyLinkedIn: !!s.onlyLinkedIn,
          onlyEmail: !!s.onlyEmail,
          sortBy: s.sortBy ?? "date_desc",
          selectedTagsSize: s.selectedTags?.length ?? 0,
        };
        if (s.q !== undefined) setQ(s.q);
        if (s.onlyRoles !== undefined) setOnlyRoles(s.onlyRoles);
        if (s.onlyLinkedIn !== undefined) setOnlyLinkedIn(s.onlyLinkedIn);
        if (s.onlyEmail !== undefined) setOnlyEmail(s.onlyEmail);
        if (s.selectedTags) setSelectedTags(new Set(s.selectedTags));
        if (s.viewMode) setViewMode(s.viewMode);
        if (s.sortBy) setSortBy(s.sortBy);
        if (s.currentPage) setCurrentPage(s.currentPage);
        if (s.scrollY) setTimeout(() => window.scrollTo({ top: s.scrollY, behavior: 'instant' }), 80);
        if (s.listScroll) setTimeout(() => listRef.current?.scrollTo({ top: s.listScroll }), 80);
      } catch { /* ignore corrupt state */ }
      sessionStorage.removeItem('ff_opps_state');
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load anon modal count and soft gate state from storage (24hr TTL)
  useEffect(() => {
    const raw = localStorage.getItem('ff_anon_views');
    if (raw) {
      try {
        const data = JSON.parse(raw);
        const age = Date.now() - (data.timestamp || 0);
        if (age > 24 * 60 * 60 * 1000) {
          localStorage.setItem('ff_anon_views', JSON.stringify({ count: 0, timestamp: Date.now() }));
          setAnonModalCount(0);
        } else {
          setAnonModalCount(data.count || 0);
        }
      } catch {
        // Legacy plain number format — migrate
        const count = parseInt(raw, 10) || 0;
        localStorage.setItem('ff_anon_views', JSON.stringify({ count, timestamp: Date.now() }));
        setAnonModalCount(count);
      }
    }
    const dismissed = sessionStorage.getItem('ff_soft_gate_dismissed');
    if (dismissed) setSoftGateDismissed(true);
  }, []);


  useEffect(() => {
    const CACHE_KEY = 'ff_cache_opportunities_entries';
    const CACHE_TTL = 10 * 60 * 1000; // 10 minutes

    let cancelled = false;
    // Keep anything already unlocked or previewed when a fuller list replaces the first one.
    const mergeRows = (rows: EntryDoc[]) =>
      setItems(prev => {
        const seen = new Map(prev.map(it => [it.id, it]));
        return rows.map(row => {
          const old = seen.get(row.id);
          return old ? { ...row, __revealed: old.__revealed, contactPreview: old.contactPreview } : row;
        });
      });
    const load = async (url: string) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Failed to load (${res.status})`);
      const { entries, revealQuota: quota } = await res.json();
      if (!cancelled) {
        mergeRows(entries as EntryDoc[]);
        setRevealQuota(quota ?? null);
      }
      return entries as EntryDoc[];
    };

    const run = async () => {
      // Serve from cache if fresh. Signed-in users always hit the network so a
      // just-upgraded Pro subscriber doesn't sit behind a stale redacted cache.
      if (!isSignedIn) {
        try {
          const raw = localStorage.getItem(CACHE_KEY);
          if (raw) {
            const { data, ts } = JSON.parse(raw);
            if (Date.now() - ts < CACHE_TTL) {
              setItems(data as EntryDoc[]);
              setLoadingRest(false);
              setLoading(false);
              return;
            }
          }
        } catch { /* ignore corrupt cache */ }
      }

      try {
        // Fetched server-side: contact info (email/linkedinurl) for entries
        // the caller isn't entitled to is redacted before it ever reaches the
        // browser. See app/api/opportunities/route.ts.
        // The newest listings first, then everything.
        setLoadingRest(true);
        await load('/api/opportunities?first=120');
        if (cancelled) return;
        setLoading(false);
        const rows = await load('/api/opportunities');
        if (cancelled) return;
        setLoadingRest(false);
        if (!isSignedIn) {
          try { localStorage.setItem(CACHE_KEY, JSON.stringify({ data: rows, ts: Date.now() })); } catch { /* ignore quota errors */ }
        }
      } catch (e: any) {
        if (!cancelled) setError(e?.message ?? "Failed to load");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    run();
    return () => { cancelled = true; };
    // Rerun only when signed-in state really changes, not while it is still unknown,
    // so a signed-out visit does not download the list twice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!isSignedIn]);

  // Asks the server to unlock one entry's contact info. Signed-out visitors
  // use one of their 3 daily previews and only get a masked teaser. Free
  // accounts use one of their 3 daily reveals and get the real details,
  // which then stay unlocked on their account. Paid accounts never need
  // this: the list already has everything. All limits are enforced server-side.
  const revealContact = useCallback(async (id: string) => {
    setRevealingId(id);
    try {
      const res = await fetch(`/api/opportunities/${id}/reveal`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (data?.quota) setRevealQuota(data.quota);
      if (!res.ok) {
        if (res.status === 403 && data?.error === 'quota_exceeded' && data?.quota) {
          setToast({ message: "You've used today's 3 free reveals. Upgrade to Pro to see every contact." });
        }
        return;
      }
      if (data.partial) {
        // Signed-out teaser: masked email domain and whether LinkedIn exists.
        // The real values never reach the browser.
        const contactPreview = { email: data.email ?? null, hasLinkedIn: !!data.hasLinkedIn };
        setItems(prev => prev.map(it => it.id === id ? { ...it, contactPreview } : it));
        return;
      }
      setItems(prev => prev.map(it => it.id === id
        ? { ...it, __revealed: chooseLinks({ email: data.email, linkedinurl: data.linkedinurl, url: data.url, company_url: it.company_url }) }
        : it));
    } catch { /* ignore — card stays locked */ } finally {
      setRevealingId(null);
    }
  }, []);

  // Load user's saved jobs
  useEffect(() => {
    if (!isSignedIn || !user?.id) {
      setSavedJobIds(new Set());
      return;
    }

    const loadSavedJobs = async () => {
      try {
        const q = query(
          collection(clientDb, "saved_jobs"),
          where("userId", "==", user.id)
        );
        const snapshot = await getDocs(q);
        const jobIds = new Set(snapshot.docs.map(doc => doc.data().jobId));
        setSavedJobIds(jobIds);
      } catch (error) {
        console.error("Error loading saved jobs:", error);
      }
    };

    loadSavedJobs();
  }, [isSignedIn, user?.id]);

  const saveJob = async (jobData: any) => {
    if (!isSignedIn || !user?.id) return;

    try {
      if (savedJobIds.has(jobData.id)) {
        // Unsave - find and delete the saved job
        const q = query(
          collection(clientDb, "saved_jobs"),
          where("userId", "==", user.id),
          where("jobId", "==", jobData.id)
        );
        const snapshot = await getDocs(q);
        const deletePromises = snapshot.docs.map(doc => deleteDoc(doc.ref));
        await Promise.all(deletePromises);

        setSavedJobIds(prev => {
          const newSet = new Set(prev);
          newSet.delete(jobData.id);
          return newSet;
        });
        setToast({ message: 'Removed from dashboard.' });
      } else {
        // Save the job - filter out undefined values to avoid Firebase errors
        const cleanJobData = Object.fromEntries(
          Object.entries(jobData).filter(([_, value]) => value !== undefined)
        );

        // Log to server console
        await fetch('/api/debug-saved-jobs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'create',
            jobData: { id: jobData.id, company: jobData.company }
          })
        });

        await addDoc(collection(clientDb, "saved_jobs"), {
          userId: user.id,
          jobId: jobData.id,
          savedAt: new Date(),
          ...cleanJobData
        });

        setSavedJobIds(prev => new Set([...prev, jobData.id]));
        setToast({ message: 'Saved to dashboard.', action: { label: 'Generate outreach →', href: '/dashboard' } });
      }
    } catch (error) {
      console.error("Error saving/unsaving job:", error);
    }
  };

  function asDate(raw: any): Date | null {
    if (!raw) return null;
    try {
      // Firestore Timestamp instance
      if (typeof raw?.toDate === "function") return raw.toDate();
      if (typeof raw?.toMillis === "function") return new Date(raw.toMillis());
      // Firestore-JSON-like shapes
      if (raw?.type === "firestore/timestamp/1.0" && (raw?.seconds || raw?._seconds)) {
        const s = Number(raw.seconds ?? raw._seconds);
        if (!Number.isNaN(s)) return new Date(s * 1000);
      }
      if (raw?.seconds || raw?._seconds) {
        const s = Number(raw.seconds ?? raw._seconds);
        if (!Number.isNaN(s)) return new Date(s * 1000);
      }
      if (typeof raw === "number") {
        // Heuristic: > 10^12 -> ms, > 10^9 -> seconds
        if (raw > 1e12) return new Date(raw);
        if (raw > 1e9) return new Date(raw * 1000);
        return new Date(raw);
      }
      if (typeof raw === "string") {
        const n = Number(raw);
        if (!Number.isNaN(n) && raw.trim() !== "") return asDate(n);
        const t = Date.parse(raw);
        if (!Number.isNaN(t)) return new Date(t);
      }
    } catch {
      // ignore
    }
    return null;
  }

  function getEntryDateMs(it: any): number {
    const raw = firstNonNA(
      it?.published,
      it?.publishedAt,
      it?.published_at,
      it?.date,
      it?.createdAt,
      it?.created_at,
      it?.created,
      it?.timestamp,
      it?.__createdAtMillis,
      it?.__updatedAtMillis,
      it?.published?.seconds,
      it?.published?._seconds,
    );
    const d = asDate(raw);
    return d ? d.getTime() : 0;
  }

  function formatPublished(raw: any): string {
    const d = asDate(raw);
    if (!d) return "N/A";
    const abs = d.toLocaleDateString();
    const now = Date.now();
    if (now < d.getTime()) return abs;
    const days = Math.floor(now / 86_400_000) - Math.floor(d.getTime() / 86_400_000);
    let rel = "today";
    if (days === 1) rel = "1 day ago";
    else if (days > 1 && days < 30) rel = `${days} days ago`;
    else if (days >= 30 && days < 365) rel = `${Math.floor(days / 30)} mo ago`;
    else if (days >= 365) rel = `${Math.floor(days / 365)} yr ago`;
    return `${abs} • ${rel}`;
  }

  function getDaysOld(raw: any): number | null {
    const d = asDate(raw);
    if (!d) return null;
    return Math.max(0, Math.floor(Date.now() / 86_400_000) - Math.floor(d.getTime() / 86_400_000));
  }

  const tagIndex = useMemo<[string, number][]>(() => {
    const counts = new Map<string, number>();
    for (const it of items) {
      const keywords = extractRoleKeywords(it.looking_for);
      for (const kw of keywords) {
        counts.set(kw, (counts.get(kw) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 50);
  }, [items]);

  function toFounder(it: EntryDoc): Founder {
    const clean = (v: unknown) => (isNA(v) ? null : String(v));
    const ms = getEntryDateMs(it);
    const daysOld = getDaysOld(it.published);
    const allTags = tagsFrom(it.looking_for, Number.MAX_SAFE_INTEGER);
    const links = chooseLinks(it);
    const revealed = it.__revealed;
    return {
      id: it.id,
      company: clean(it.company),
      companyDomain: links.companyDomain,
      companyInfo: clean(it.company_info),
      name: clean(it.name),
      role: clean(it.role),
      lookingForTags: allTags.slice(0, 6),
      restCount: Math.max(0, allTags.length - 6),
      companyUrl: links.companyUrl,
      rolesUrl: links.rolesUrl,
      apply_url: links.apply_url,
      linkedinUrl: revealed?.linkedinUrl ?? links.linkedinUrl,
      emailHref: revealed?.emailHref ?? links.emailHref,
      published: formatPublished(it.published),
      daysOld,
      publishedDate: ms ? new Date(ms) : null,
      isStale: daysOld !== null && daysOld > STALE_AFTER_DAYS,
      contactPreview: it.contactPreview ?? null,
    };
  }

  // Opening a listing. A signed-out visitor spends one of their free previews.
  const openEntry = (id: string) => {
    if (!isSignedIn && !anonViewedIds.has(id)) {
      const newCount = anonModalCount + 1;
      setAnonModalCount(newCount);
      if (newCount <= 3) {
        setAnonViewedIds(prev => new Set(prev).add(id));
        revealContact(id);
      }
      const existing = JSON.parse(localStorage.getItem('ff_anon_views') || '{}');
      localStorage.setItem('ff_anon_views', JSON.stringify({
        count: newCount,
        timestamp: existing.timestamp || Date.now()
      }));
      if (newCount >= 3 && !softGateDismissed) {
        setShowSoftGate(true);
        posthog?.capture('soft_gate_shown', { trigger: 'modal_opens', count: newCount });
      }
    }
    setSelectedId(id);
  };

  const openOutreach = (f: Founder) => {
    if (isPaid) setOutreachTarget(f);
    else setShowUpgrade(true);
  };

  if (loading) {
    return (
      <div className="min-h-screen" style={{
        background: `
          radial-gradient(900px 500px at 10% -10%, rgba(5,32,74,.12) 0%, transparent 60%),
          radial-gradient(900px 500px at 90% -10%, rgba(180,151,214,.12) 0%, transparent 60%),
          linear-gradient(180deg, #0c0d14, #0a0b12 60%, #08090f 100%)
        `,
        color: '#ececf1'
      }}>
        <Navigation />
        <h1 className="sr-only">Browse Early-Stage Startup Opportunities</h1>
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="flex flex-col items-center gap-4">
            <div className="animate-spin rounded-full h-12 w-12 border-2 border-transparent border-t-white/60 border-r-white/60"></div>
            <div className="text-sm text-neutral-400">Loading directory...</div>
          </div>
        </div>
      </div>
    );
  }
  if (error) return <div className="p-6 text-red-600">Error: {error}</div>;

  const hasActiveFilters = Boolean(q.trim() || skillsQ.trim() || onlyRoles || onlyLinkedIn || onlyEmail || sortBy !== "date_desc" || selectedTags.size > 0);
  // Anon users get 3 free full-detail previews. Cards already viewed stay unlocked.
  const anonCanPreviewNew = !isSignedIn && anonModalCount < 3;
  const anonHasViewed = (id: string) => !isSignedIn && anonViewedIds.has(id);

  // Start from items; if no active filters, require at least one actionable link to reduce noise
  let filtered = items.filter((it) => {
    const { rolesUrl, apply_url, linkedinUrl, emailHref, companyUrl } = chooseLinks(it);
    if (!hasActiveFilters && !(companyUrl || rolesUrl || apply_url || linkedinUrl)) return false;
    if (onlyRoles && (!apply_url || !isValidApplyUrl(apply_url))) return false;
    if (onlyLinkedIn && !linkedinUrl) return false;
    if (onlyEmail && !emailHref) return false;
    return true;
  });

  // Apply text filters
  if (q.trim()) {
    const s = q.trim().toLowerCase();
    filtered = filtered.filter((it) => {
      const hay = [
        it?.company,
        it?.name,
        it?.company_info,
        it?.role,
        it?.looking_for,
      ]
        .map((v) => (v == null ? "" : String(v).toLowerCase()))
        .join(" ");
      return hay.includes(s);
    });
  }

  // Filter by skills/roles (combines looking_for and role fields)
  if (skillsQ.trim()) {
    const s = skillsQ.trim().toLowerCase();
    filtered = filtered.filter((it) => {
      const skillsHay = [
        it?.looking_for,
        it?.role,
      ]
        .map((v) => (v == null ? "" : String(v).toLowerCase()))
        .join(" ");
      return skillsHay.includes(s);
    });
  }

  // Filter by selected tags (OR semantics)
  if (selectedTags.size > 0) {
    filtered = filtered.filter((it) => {
      const keywords = extractRoleKeywords(it.looking_for);
      return keywords.some((kw) => selectedTags.has(kw));
    });
  }

  // Sort
  filtered = [...filtered];
  if (sortBy === "date_desc") {
    filtered.sort((a, b) => getEntryDateMs(b) - getEntryDateMs(a));
  } else if (sortBy === "date_asc") {
    filtered.sort((a, b) => getEntryDateMs(a) - getEntryDateMs(b));
  } else if (sortBy === "company_az") {
    filtered.sort((a, b) => String(a?.company ?? "").localeCompare(String(b?.company ?? "")));
  }

  // Pagination
  const totalEntries = filtered.length;
  const totalPages = Math.ceil(totalEntries / entriesPerPage);
  const startIndex = (currentPage - 1) * entriesPerPage;
  const endIndex = startIndex + entriesPerPage;
  const paginatedEntries = filtered.slice(startIndex, endIndex);
  const founders = paginatedEntries.map(toFounder);

  const selectedEntry = selectedId ? items.find((it) => it.id === selectedId) : undefined;
  const selected = selectedEntry ? toFounder(selectedEntry) : null;
  const showPanel = view === "list" && isWide && !!selected;
  const closingEntry = closingId ? items.find((it) => it.id === closingId) : undefined;
  const panelFounder = showPanel ? selected : closingEntry ? toFounder(closingEntry) : null;
  const isList = view === "list" && totalEntries > 0;
  const bannerShown = showSoftGate && !softGateDismissed && !isSignedIn;
  // Whether the cards may draw contact details the server sent. Signed-in
  // accounts always may: the server only sends real details they're allowed
  // to see, and the cards still lock anything that is a placeholder.
  const freePreviewFor = (id: string) => !!isSignedIn || anonCanPreviewNew || anonHasViewed(id);
  // The free account's "Reveal" button for a locked listing.
  const freeRevealFor = (f: Founder) =>
    revealQuota && isLockedContact(f.linkedinUrl, f.emailHref)
      ? {
          remaining: revealQuota.remaining,
          limit: revealQuota.limit,
          resetsAt: revealQuota.resetsAt,
          busy: revealingId === f.id,
          onReveal: () => revealContact(f.id),
        }
      : null;
  const quickFilters = [
    { label: "Has apply link", on: onlyRoles, set: setOnlyRoles },
    { label: "Has email", on: onlyEmail, set: setOnlyEmail },
    { label: "Has LinkedIn", on: onlyLinkedIn, set: setOnlyLinkedIn },
  ];

  return (
    <div className={isList ? "flex h-[100dvh] min-h-[600px] flex-col" : "min-h-screen"} style={{
      background: `
        radial-gradient(900px 500px at 10% -10%, rgba(5,32,74,.12) 0%, transparent 60%),
        radial-gradient(900px 500px at 90% -10%, rgba(180,151,214,.12) 0%, transparent 60%),
        linear-gradient(180deg, #0c0d14, #0a0b12 60%, #08090f 100%)
      `,
      color: '#ececf1'
    }}>
      {/* CSS Variables */}
      <style jsx global>{`
        :root {
          --silver: #bfacaaff;
          --black: #02020aff;
          --oxford-blue: #05204aff;
          --wisteria: #b497d6ff;
          --lavender-web: #e1e2efff;
          --duke-blue: var(--oxford-blue);
          --murrey: var(--wisteria);
          --folly: var(--wisteria);
          --orange-pantone: var(--lavender-web);
          --amber: var(--lavender-web);
          --duke-12: rgba(5,32,74,.12);
          --duke-20: rgba(5,32,74,.20);
          --murrey-12: rgba(180,151,214,.12);
          --murrey-30: rgba(180,151,214,.30);
        }
      `}</style>

      <Navigation />

      <main className={isList ? `mx-auto flex w-full max-w-[2200px] min-h-0 flex-1 flex-col px-3 py-3 sm:px-6 sm:py-4 ${bannerShown ? "pb-16 sm:pb-16" : ""}` : "max-w-7xl 2xl:max-w-[1600px] mx-auto px-3 py-4 sm:px-6 sm:py-8 space-y-6"}>
        {/* Header */}
        <header className={isList ? "mb-3 flex-shrink-0 [@media(max-height:760px)]:mb-2" : "mb-6"}>
          <div className={`mb-3 flex items-center justify-between ${isList ? "[@media(max-height:760px)]:mb-1.5" : ""}`}>
            <h1 className="text-lg sm:text-xl font-semibold text-white">Browse the Directory</h1>
            <div className="flex items-center gap-3">
              <div className="text-sm text-[#ccceda]">Showing {paginatedEntries.length} of {loadingRest ? '…' : totalEntries}</div>
              {listAllowed && <ViewToggle value={viewMode} onChange={setViewMode} />}
            </div>
          </div>

          {/* Filters Panel — unified layout */}
          <section data-tour="tour-filters" className={`rounded-2xl p-3 sm:p-4 ${isList ? "[@media(max-height:760px)]:!p-2" : ""}`} style={{
            border: '1px solid rgba(255,255,255,.08)',
            background: 'rgba(255,255,255,.03)'
          }}>
            {/* One row in list view on wide screens, so the list gets the height */}
            <div className={isList ? "lg:flex lg:items-center lg:gap-3" : ""}>
            {/* Search bar + filter toggle (always visible) */}
            <div className={`flex items-center gap-2 ${isList ? "lg:flex-1" : ""}`}>
              <div className="relative flex-1">
                <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 md:w-4 md:h-4 text-neutral-500 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                {/* paddingLeft is inline because the global input style would override the class */}
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setSearchFocused(false)}
                  type="text"
                  placeholder="Search founders, companies, roles..."
                  className="w-full rounded-lg border border-white/10 bg-[#141522] pl-9 md:pl-10 pr-3 py-2 md:py-2.5 text-sm text-white placeholder-[#a9abb6] focus:outline-none focus:ring-2"
                  style={{ '--tw-ring-color': 'var(--amber)', paddingLeft: '2.25rem' } as any}
                />
                {searchFocused && (
                  <div
                    className="absolute left-0 top-full mt-1.5 z-10 rounded-lg px-3 py-2 text-xs text-[#ccceda] shadow-lg"
                    style={{ background: '#1a1b2a', border: '1px solid rgba(255,255,255,.1)' }}
                  >
                    Tip: broad terms work best — try “backend” or “design” instead of an exact job title. This is a curated lead list, not a job board, so exact titles rarely match.
                  </div>
                )}
              </div>
              <button
                data-tour="tour-filter-toggle"
                onClick={() => setMobileFiltersOpen(!mobileFiltersOpen)}
                className="relative flex items-center gap-1.5 rounded-lg border px-3 py-2 md:py-2.5 text-xs md:text-sm font-medium transition-colors"
                style={{
                  borderColor: mobileFiltersOpen ? 'rgba(180,151,214,.4)' : 'rgba(255,255,255,.1)',
                  background: mobileFiltersOpen ? 'rgba(180,151,214,.12)' : 'rgba(20,21,34,1)',
                  color: mobileFiltersOpen ? '#fff' : '#ccceda',
                }}
              >
                <svg className="w-3.5 h-3.5 md:w-4 md:h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
                </svg>
                Filters
                {hasActiveFilters && (
                  <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full" style={{ background: 'var(--wisteria)' }} />
                )}
              </button>
            </div>

            <div className={`mt-2.5 flex flex-wrap gap-1.5 ${isList ? "lg:mt-0 lg:flex-nowrap" : ""}`}>
              {quickFilters.map((f) => (
                <button
                  key={f.label}
                  type="button"
                  aria-pressed={f.on}
                  onClick={() => f.set(!f.on)}
                  className="rounded-full border px-3 py-1.5 text-xs transition-colors"
                  style={{
                    borderColor: f.on ? 'rgba(180,151,214,.5)' : 'rgba(255,255,255,.1)',
                    background: f.on ? 'rgba(180,151,214,.15)' : 'transparent',
                    color: f.on ? '#fff' : '#ccceda',
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
            </div>

            {/* Expandable filter options */}
            {mobileFiltersOpen && (
              <div className="mt-3 grid gap-3 md:grid-cols-[1fr_auto] md:items-start md:gap-4">
                <div className="grid gap-2">
                  <div className="text-[10px] md:text-xs uppercase tracking-wider text-neutral-500 font-semibold">Sort</div>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as any)}
                    className="w-full md:w-48 rounded-lg border border-white/10 bg-[#141522] px-3 py-2 md:py-2.5 text-xs md:text-sm text-white focus:outline-none focus:ring-2"
                    style={{ '--tw-ring-color': 'var(--amber)' } as any}
                  >
                    <option value="date_desc">Newest</option>
                    <option value="date_asc">Oldest</option>
                    <option value="company_az">Name A → Z</option>
                  </select>
                </div>
                {tagIndex.length > 0 && (
                  <div className="md:col-span-2">
                    <TagFilter tagIndex={tagIndex} selectedTags={selectedTags} onToggle={toggleTag} onClear={clearTags} />
                  </div>
                )}
              </div>
            )}
          </section>
        </header>

        {/* Main Content */}
        <section className={isList ? "flex min-h-0 flex-1 flex-col" : "mb-6"}>
          {totalEntries === 0 ? (
            <div className="text-center py-12">
              <div className="text-[#ccceda] text-lg">No entries found</div>
              <p className="text-[#a9abb6] text-sm mt-1">Try adjusting your filters</p>
            </div>
          ) : (
            <>
              {view === "grid" ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                  {founders.map((f, idx) => (
                    <EntryCard
                      key={f.id}
                      founder={f}
                      isSaved={savedJobIds.has(f.id)}
                      isSignedIn={!!isSignedIn}
                      anonFreePreview={freePreviewFor(f.id)}
                      onSave={saveJob}
                      onCardClick={() => openEntry(f.id)}
                      onOutreach={() => openOutreach(f)}
                      onSaveState={saveOppsState}
                      dataTour={idx === 0 ? 'tour-entry-card' : undefined}
                    />
                  ))}
                </div>
              ) : (
                <div className="flex min-h-0 flex-1">
                  <div className="flex min-w-0 flex-1 flex-col rounded-xl overflow-hidden"
                    style={{ border: "1px solid rgba(255,255,255,.06)", background: "rgba(255,255,255,.02)" }}>
                    <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto">
                      <div className="sticky top-0 z-10 bg-[#10111b]">
                        <ListHeader compact={showPanel} />
                      </div>
                      {founders.map((f) => (
                        <EntryRow key={f.id} founder={f} compact={showPanel} selected={showPanel && f.id === selectedId} onOpen={() => openEntry(f.id)} />
                      ))}
                    </div>
                  </div>
                  {/* The panel opens by widening, which slides the list over */}
                  {isWide && (
                    <div
                      className={`flex-shrink-0 overflow-hidden transition-[width,margin,opacity] duration-300 ease-out motion-reduce:transition-none ${showPanel ? "ml-4 w-[clamp(420px,38vw,820px)] opacity-100" : "ml-0 w-0 opacity-0"}`}
                      inert={!showPanel}
                    >
                      {panelFounder && (
                        <div className="h-full w-[clamp(420px,38vw,820px)]">
                          <SidePanel
                            founder={panelFounder}
                            isSaved={savedJobIds.has(panelFounder.id)}
                            anonFreePreview={freePreviewFor(panelFounder.id)}
                            freeReveal={freeRevealFor(panelFounder)}
                            onClose={() => setSelectedId(null)}
                            onSave={saveJob}
                            onOutreach={() => openOutreach(panelFounder)}
                            onSaveState={saveOppsState}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Pagination */}
              {totalPages > 1 && (
                <nav className={isList ? "flex flex-shrink-0 items-center justify-center gap-1 pt-2" : `sticky ${bannerShown ? "bottom-[68px]" : "bottom-0"} bg-[#0a0b14]/95 backdrop-blur-sm py-3 mt-6 -mx-3 px-3 sm:-mx-6 sm:px-6 flex items-center justify-center gap-1 z-10`}
                  style={isList ? undefined : { borderTop: '1px solid rgba(255,255,255,.06)' }}>
                  <button
                    onClick={() => { setCurrentPage(Math.max(1, currentPage - 1)); scrollListTop(); }}
                    disabled={currentPage === 1}
                    className={`rounded-lg px-2.5 py-1.5 text-sm transition-colors ${currentPage === 1
                      ? 'opacity-50 cursor-not-allowed text-[#ccceda]'
                      : 'text-[#ccceda] hover:text-white hover:bg-white/5'
                      }`}
                  >
                    Prev
                  </button>
                  {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                    let pageNum;
                    if (totalPages <= 5) {
                      pageNum = i + 1;
                    } else if (currentPage <= 3) {
                      pageNum = i + 1;
                    } else if (currentPage >= totalPages - 2) {
                      pageNum = totalPages - 4 + i;
                    } else {
                      pageNum = currentPage - 2 + i;
                    }

                    return (
                      <button
                        key={pageNum}
                        onClick={() => { setCurrentPage(pageNum); scrollListTop(); }}
                        className={`rounded-lg px-2.5 py-1.5 text-sm transition-colors ${currentPage === pageNum
                          ? 'bg-[var(--amber)] text-black'
                          : 'text-[#ccceda] hover:text-white hover:bg-white/5'
                          }`}
                      >
                        {pageNum}
                      </button>
                    );
                  })}
                  <button
                    onClick={() => { setCurrentPage(Math.min(totalPages, currentPage + 1)); scrollListTop(); }}
                    disabled={currentPage === totalPages}
                    className={`rounded-lg px-2.5 py-1.5 text-sm transition-colors ${currentPage === totalPages
                      ? 'opacity-50 cursor-not-allowed text-[#ccceda]'
                      : 'text-[#ccceda] hover:text-white hover:bg-white/5'
                      }`}
                  >
                    Next
                  </button>
                </nav>
              )}
            </>
          )}
        </section>

        {/* Toast notifications */}
        <div className="pointer-events-none fixed right-4 top-16 z-50 space-y-2">
          {toast && (
            <Toast
              data={toast}
              onClose={() => setToast(null)}
            />
          )}
        </div>

        {/* Founder Detail Modal */}
        {selected && !showPanel && (
          <FounderDetailModal
            founderData={selected}
            onClose={() => setSelectedId(null)}
            onSave={saveJob}
            isSaved={savedJobIds.has(selected.id)}
            anonFreePreview={freePreviewFor(selected.id)}
            freeReveal={freeRevealFor(selected)}
            onSaveState={saveOppsState}
            onOutreach={isSignedIn ? () => openOutreach(selected) : undefined}
          />
        )}

        {outreachTarget && (
          <IntegratedOutreachModal
            jobData={jobData(outreachTarget)}
            userProfile={null}
            onClose={() => setOutreachTarget(null)}
          />
        )}
        <PaywallModal
          isOpen={showUpgrade}
          onClose={() => setShowUpgrade(false)}
          feature="AI Outreach"
          description="Upgrade to generate personalized outreach messages."
        />
      </main>

      {/* Soft Gate Banner — shown after 3 modal opens for anonymous users */}
      {bannerShown && (
        <div className="fixed bottom-0 left-0 right-0 z-50 border-t border-white/10" style={{ background: '#11121b' }}>
          <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
            <p className="text-sm text-neutral-200">
              You&apos;ve used your 3 free previews. Sign up free, no card: every contact for 7 days, then 3 a day.
            </p>
            <div className="flex items-center gap-2 flex-shrink-0">
              <SignUpButton mode="modal" forceRedirectUrl="/opportunities?welcome=1">
                <button
                  onClick={() => posthog?.capture('soft_gate_converted')}
                  className="rounded-lg px-4 py-1.5 text-sm font-semibold"
                  style={{ background: 'linear-gradient(90deg,var(--wisteria),var(--lavender-web))', color: '#0f1018' }}
                >
                  Sign up free
                </button>
              </SignUpButton>
              <button
                onClick={() => {
                  posthog?.capture('soft_gate_dismissed');
                  setSoftGateDismissed(true);
                  sessionStorage.setItem('ff_soft_gate_dismissed', '1');
                }}
                className="text-neutral-400 hover:text-white px-2 py-1 text-lg leading-none"
                aria-label="Dismiss"
              >
                ×
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

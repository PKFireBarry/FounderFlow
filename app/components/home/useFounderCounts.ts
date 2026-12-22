'use client';

import { useState, useEffect } from 'react';
import { fetchLatestEntries } from './latest-entries';

// Entry and company totals shown in several homepage sections.
export function useFounderCounts() {
  const [totalFounderCount, setTotalFounderCount] = useState<number>(0);
  const [companyCount, setCompanyCount] = useState<number>(0);

  // Fetch total count
  useEffect(() => {
    const CACHE_KEY = 'ff_cache_total_count';
    const CACHE_TTL = 15 * 60 * 1000;
    const fetchTotalCount = async () => {
      try {
        const raw = localStorage.getItem(CACHE_KEY);
        if (raw) {
          const { data, ts } = JSON.parse(raw);
          if (Date.now() - ts < CACHE_TTL) { setTotalFounderCount(data); return; }
        }
      } catch { /* ignore */ }
      try {
        const count = (await fetchLatestEntries(1)).totalCount;
        setTotalFounderCount(count);
        try { localStorage.setItem(CACHE_KEY, JSON.stringify({ data: count, ts: Date.now() })); } catch { /* ignore */ }
      } catch { setTotalFounderCount(500); }
    };
    const id = setTimeout(fetchTotalCount, 500);
    return () => clearTimeout(id);
  }, []);

  // Real distinct-company count (different from totalFounderCount, which counts
  // individual entries/contacts) — used for "X Startups" so that claim can't
  // silently reuse the wrong metric again.
  useEffect(() => {
    const CACHE_KEY = 'ff_cache_company_count';
    const CACHE_TTL = 15 * 60 * 1000;
    const fetchCompanyCount = async () => {
      try {
        const raw = localStorage.getItem(CACHE_KEY);
        if (raw) {
          const { data, ts } = JSON.parse(raw);
          if (Date.now() - ts < CACHE_TTL) { setCompanyCount(data); return; }
        }
      } catch { /* ignore */ }
      try {
        const res = await fetch('/api/stats');
        const { companyCount: count } = await res.json();
        setCompanyCount(count);
        try { localStorage.setItem(CACHE_KEY, JSON.stringify({ data: count, ts: Date.now() })); } catch { /* ignore */ }
      } catch { /* leave at 0, falls back to the static copy below */ }
    };
    const id = setTimeout(fetchCompanyCount, 500);
    return () => clearTimeout(id);
  }, []);

  return { totalFounderCount, companyCount };
}

import 'server-only';
import { unstable_cache } from 'next/cache';
import { db, collection, getDocs, query, orderBy } from '@/lib/firebase/server';
import { deriveCompanySlug, normalizeCompanyName, getDomainFromSlugEntry } from './company-slug';
import { isNA, extractRoleKeywords } from './entry-helpers';
import { pickNewestHiring } from './newest-companies';
import { dayOf, isoDay } from '../app/companies/dates';
import { COMPANY_KINDS, ROLE_TYPES, matchCategories } from '../app/companies/categories';

export interface EntryRecord {
  id: string;
  name: string;
  company: string;
  role: string;
  company_info: string;
  published: string;
  linkedinurl: string;
  email: string;
  company_url: string;
  apply_url: string;
  url: string;
  looking_for: string;
  // Set by the page when the viewer can't see this contact yet.
  locked?: boolean;
}

export interface CompanyRecord {
  slug: string;
  displayName: string;
  domain: string | null;
  bestCompanyInfo: string;
  entryIds: string[];
  roleCount: number;
  lastPublished: string;
  firstPublished: string;
  contactCount: number;
  roleKeywords: string[];
}

/** What the company cards and filters need, without the full records. Days are whole days since 1970 (0 = no date). */
export interface CompanyCard {
  slug: string;
  name: string;
  domain?: string;
  blurb?: string;
  kinds: string[];
  /** Role type id -> day of the newest listing of that type. */
  types: Record<string, number>;
  /** Newest listing first. */
  keywords: string[];
  /** What they are looking for, in the listing's own words (newest first), and how many more. */
  wants: string[];
  wantsMore: number;
  roleCount: number;
  contactCount: number;
  newest: number;
}

/** A card plus the newest day of each keyword (same order as `keywords`). Stays on the server. */
export interface CompanyCardWithDays extends CompanyCard {
  keywordDays: number[];
}

export interface CompanyDetail {
  company: CompanyRecord;
  entries: EntryRecord[];
  contacts: ContactRecord[];
}

export interface ContactRecord {
  name: string;
  role: string;
  email: string;
  linkedinurl: string;
  company_url: string;
  entryId: string;
  entryIds: string[];
  // Set by the page when the viewer can't see this contact yet; the email
  // and linkedinurl are placeholders then.
  locked?: boolean;
}

async function fetchAllEntries(): Promise<EntryRecord[]> {
  const entryCollection = collection(db, 'entry');
  const entryQuery = query(entryCollection, orderBy('published', 'desc'));
  const snapshot = await getDocs(entryQuery);

  return snapshot.docs.map(doc => {
    const data = doc.data();
    let publishedStr = '';
    if (data.published) {
      if (data.published.toDate && typeof data.published.toDate === 'function') {
        try { publishedStr = data.published.toDate().toISOString().split('T')[0]; } catch { publishedStr = ''; }
      } else if (typeof data.published === 'string') {
        publishedStr = data.published;
      }
    }
    return {
      id: doc.id,
      name: String(data.name || ''),
      company: String(data.company || ''),
      role: String(data.role || ''),
      company_info: String(data.company_info || ''),
      published: publishedStr,
      linkedinurl: String(data.linkedinurl || ''),
      email: String(data.email || ''),
      company_url: String(data.company_url || ''),
      apply_url: String(data.apply_url || ''),
      url: String(data.url || ''),
      looking_for: String(data.looking_for || ''),
    };
  });
}

function buildIndex(entries: EntryRecord[]): Map<string, EntryRecord[]> {
  const index = new Map<string, EntryRecord[]>();
  for (const entry of entries) {
    const slug = deriveCompanySlug(entry);
    if (!slug) continue;
    const group = index.get(slug) ?? [];
    group.push(entry);
    index.set(slug, group);
  }
  return index;
}

// Scraped blurbs sometimes run sentences together ("solutions.(Remote)"); add the
// missing space after sentence punctuation and collapse stray whitespace.
function cleanBlurb(raw: string): string {
  // "n/a (NYC)" is a missing description with a location, not a description.
  if (/^\s*n\/a\b\s*(\([^)]*\))?\s*\.?\s*$/i.test(raw)) return '';
  return raw
    .replace(/([a-z0-9)][.!?])(?=[A-Z(])/g, '$1 ')
    .replace(/\s+/g, ' ')
    .trim();
}

const META_DESCRIPTION_MAX = 158;

/**
 * Meta description for a company page: the company's own blurb (when there is one)
 * plus a factual line built from real data, trimmed to fit a SERP snippet. Raw
 * blurbs alone run 39-86 characters, well short of a useful snippet.
 */
export function buildCompanyDescription(company: CompanyRecord): string {
  const roles = `${company.roleCount} listed role${company.roleCount !== 1 ? 's' : ''}`;
  const tail = `${company.displayName}: ${roles}, hiring history and contacts on FounderFlow.`;

  const blurb = company.bestCompanyInfo;
  if (!blurb) return tail;

  // Keep whole sentences that fit; only fall back to a word-boundary cut when even
  // the first sentence is too long for the space left after the tail.
  const budget = META_DESCRIPTION_MAX - tail.length - 1;
  const sentences = blurb.split(/(?<=[.!?])\s+/);
  let picked = '';
  for (const sentence of sentences) {
    const next = picked ? `${picked} ${sentence}` : sentence;
    if (next.length > budget) break;
    picked = next;
  }
  if (!picked) {
    if (budget < 40) return tail;
    const cut = blurb.slice(0, budget - 1);
    picked = `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,;:.]+$/, '')}…`;
  } else if (!/[.!?]$/.test(picked)) {
    picked += '.';
  }
  return `${picked.charAt(0).toUpperCase()}${picked.slice(1)} ${tail}`;
}

function buildCompanyRecord(slug: string, entries: EntryRecord[]): CompanyRecord {
  const displayName = normalizeCompanyName(entries.map(e => e.company));
  const domain = entries.map(e => getDomainFromSlugEntry(e)).find(Boolean) ?? null;
  const bestCompanyInfo = cleanBlurb(entries.find(e => !isNA(e.company_info))?.company_info ?? '');

  const deduped = dedupeContacts(entries);

  // `published` is not always "YYYY-MM-DD", so compare real days, not strings.
  const days = entries.map(e => dayOf(e.published)).filter(Boolean).sort((a, b) => b - a);

  const roleKeywords = Array.from(
    new Set(entries.flatMap(e => extractRoleKeywords(e.looking_for)))
  );

  return {
    slug,
    displayName,
    domain,
    bestCompanyInfo,
    entryIds: entries.map(e => e.id),
    roleCount: entries.length,
    lastPublished: isoDay(days[0] ?? 0),
    firstPublished: isoDay(days[days.length - 1] ?? 0),
    contactCount: deduped.length,
    roleKeywords,
  };
}

const CARD_BLURB_MAX = 160;

function buildCompanyCard(slug: string, entries: EntryRecord[]): CompanyCardWithDays {
  const record = buildCompanyRecord(slug, entries);
  const types: Record<string, number> = {};
  const keywordDays = new Map<string, number>();
  const newestFirst = entries
    .map(entry => ({ entry, day: dayOf(entry.published) }))
    .sort((a, b) => b.day - a.day);

  const wants = new Map<string, string>();
  for (const { entry, day } of newestFirst) {
    if (isNA(entry.looking_for)) continue;
    for (const want of String(entry.looking_for).split(/[,;\n]+|\s+and\s+an?\s+/i).map(w => w.trim().replace(/^(?:and\s+|or\s+)?(?:an?\s+)?/i, '')).filter(w => w && !isNA(w))) {
      if (!wants.has(want.toLowerCase())) wants.set(want.toLowerCase(), want);
    }
    for (const type of matchCategories(ROLE_TYPES, entry.looking_for)) {
      if (!(type in types)) types[type] = day;
    }
    for (const keyword of extractRoleKeywords(entry.looking_for)) {
      if (!keywordDays.has(keyword)) keywordDays.set(keyword, day);
    }
  }

  const info = record.bestCompanyInfo;
  return {
    slug,
    name: record.displayName,
    domain: record.domain ?? undefined,
    blurb: info.length > CARD_BLURB_MAX ? `${info.slice(0, CARD_BLURB_MAX).trimEnd()}…` : info || undefined,
    kinds: matchCategories(COMPANY_KINDS, info),
    types,
    keywords: [...keywordDays.keys()],
    wants: [...wants.values()].slice(0, 3),
    wantsMore: Math.max(0, wants.size - 3),
    keywordDays: [...keywordDays.values()],
    roleCount: record.roleCount,
    contactCount: record.contactCount,
    newest: newestFirst[0]?.day ?? 0,
  };
}

export function roleToSlug(role: string): string {
  return role.toLowerCase().replace(/\s+/g, '-');
}

const MIN_COMPANIES_PER_ROLE_HUB = 5;

// Words the keyword splitter picks up that are not roles; no hub page for these.
const NOT_A_ROLE = new Set([
  'many', 'most', 'months', 'off', 'free', 'paid', 'multiple', 'private', 'public', 'east', 'north', 'coast',
  'america', 'europe', 'apac', 'emea', 'dach', 'london', 'nyc', 'global', 'regional', 'future', 'space', 'core',
  'test', 'gen', 'group', 'company', 'speaking', 'compensation', 'launch', 'startups', 'scale', 'motion', 'wildcard',
]);

export interface RoleHub {
  role: string;
  slug: string;
  companies: CompanyRecord[];
}

/**
 * Groups companies by extracted role keyword, for hub pages that give each
 * company page a real inbound link (most have none otherwise). Roles with too
 * few companies are dropped rather than shipped as another thin page.
 */
export async function listRoleHubs(): Promise<RoleHub[]> {
  const companies = await listCompanies();
  const byRole = new Map<string, CompanyRecord[]>();

  for (const company of companies) {
    for (const role of company.roleKeywords) {
      const group = byRole.get(role) ?? [];
      group.push(company);
      byRole.set(role, group);
    }
  }

  return Array.from(byRole.entries())
    .filter(([role, companies]) => companies.length >= MIN_COMPANIES_PER_ROLE_HUB && !NOT_A_ROLE.has(role.toLowerCase()))
    .map(([role, companies]) => ({ role, slug: roleToSlug(role), companies }))
    .sort((a, b) => b.companies.length - a.companies.length);
}

export async function getRoleHubBySlug(slug: string): Promise<RoleHub | null> {
  const hubs = await listRoleHubs();
  return hubs.find(h => h.slug === slug) ?? null;
}

/**
 * Companies sharing at least one role keyword with the given company, ranked
 * by how many keywords they share. Gives every company page real sibling
 * links instead of the zero it has today.
 */
export async function getRelatedCompanies(slug: string, limit = 6): Promise<CompanyRecord[]> {
  const companies = await listCompanies();
  const target = companies.find(c => c.slug === slug);
  if (!target || target.roleKeywords.length === 0) return [];

  const targetKeywords = new Set(target.roleKeywords);

  return companies
    .filter(c => c.slug !== slug)
    .map(c => ({
      company: c,
      sharedCount: c.roleKeywords.filter(k => targetKeywords.has(k)).length,
    }))
    .filter(({ sharedCount }) => sharedCount > 0)
    // Equal matches: the one with the newest listing first.
    .sort((a, b) =>
      b.sharedCount - a.sharedCount || b.company.lastPublished.localeCompare(a.company.lastPublished)
    )
    .slice(0, limit)
    .map(({ company }) => company);
}

function normalizeName(raw: string): string {
  if (isNA(raw)) return '';
  return raw.toLowerCase().trim().replace(/\s+/g, ' ');
}

function firstToken(name: string): string {
  return name.split(' ')[0] ?? '';
}

function secondToken(name: string): string {
  return name.split(' ')[1] ?? '';
}

function namesMatch(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const fa = firstToken(a), fb = firstToken(b);
  if (fa !== fb) return false;
  const sa = secondToken(a), sb = secondToken(b);
  // one has only first name → treat as same person
  if (!sa || !sb) return true;
  // both have last name → same or one is an initial of the other
  if (sa === sb) return true;
  if (sa[0] === sb[0] && (sa.length === 1 || sb.length === 1)) return true;
  return false;
}

function pickBestName(names: string[]): string {
  const valid = names.filter(n => !isNA(n) && n.trim().length > 0);
  if (!valid.length) return '';
  // Prefer longest (most complete) name
  return valid.reduce((best, cur) => cur.trim().length > best.trim().length ? cur : best);
}

function mergeContacts(entries: EntryRecord[]): ContactRecord[] {
  // Most recent first — we prefer the newer data when merging fields
  const sorted = [...entries].sort((a, b) => {
    if (!a.published && !b.published) return 0;
    if (!a.published) return 1;
    if (!b.published) return -1;
    return b.published.localeCompare(a.published);
  });

  const groups: EntryRecord[][] = [];

  for (const entry of sorted) {
    const norm = normalizeName(entry.name);
    if (!norm) continue; // skip entries with no usable name

    const matchIndex = groups.findIndex(g => namesMatch(normalizeName(g[0].name), norm));
    if (matchIndex >= 0) {
      groups[matchIndex].push(entry);
    } else {
      groups.push([entry]);
    }
  }

  return groups.map(group => {
    // Pick best non-NA value for each field, preferring most recent (group is already sorted)
    const pick = (fn: (e: EntryRecord) => string) =>
      group.map(fn).find(v => !isNA(v)) ?? '';

    return {
      name: pickBestName(group.map(e => e.name)),
      role: pick(e => e.role),
      email: pick(e => e.email),
      linkedinurl: pick(e => e.linkedinurl),
      company_url: pick(e => e.company_url),
      entryId: group[0].id,
      entryIds: group.map(e => e.id),
    };
  });
}

// Keep old name as alias so buildCompanyRecord can call it
function dedupeContacts(entries: EntryRecord[]): ContactRecord[] {
  return mergeContacts(entries);
}

// Short-lived in-process memo (NOT persisted to Next's Data Cache) so that a
// burst of calls — e.g. all ~2,100 company pages hitting a cold per-slug
// cache during the same build — share one Firestore read instead of one
// each. This is purely a same-process dedupe window, not a data cache, so
// it never risks the 2MB unstable_cache size limit itself.
//
// Holds the resolved array (not a long-lived promise): awaiting one promise
// shared across many requests chains every request's async graph together, and
// Next's dev-mode async tracker (visitAsyncNode) overflows the stack walking it
// ("Maximum call stack size exceeded" / "frame.join is not a function").
let allEntriesMemo: { entries: EntryRecord[]; fetchedAt: number } | null = null;
let allEntriesInflight: Promise<EntryRecord[]> | null = null;
const ALL_ENTRIES_MEMO_TTL_MS = 5 * 60 * 1000;

async function getAllEntriesMemoized(): Promise<EntryRecord[]> {
  if (allEntriesMemo && Date.now() - allEntriesMemo.fetchedAt <= ALL_ENTRIES_MEMO_TTL_MS) {
    return allEntriesMemo.entries;
  }
  if (!allEntriesInflight) {
    allEntriesInflight = fetchAllEntries()
      .then(entries => {
        allEntriesMemo = { entries, fetchedAt: Date.now() };
        return entries;
      })
      .finally(() => {
        allEntriesInflight = null;
      });
  }
  return allEntriesInflight;
}

// Company data refreshes every 12 hours. It used to be hourly, which meant
// crawlers walking the ~2,100 company pages kept triggering rebuilds that
// reread the whole Firestore entry collection.
const getCachedRecords = unstable_cache(
  async (): Promise<CompanyRecord[]> => {
    const entries = await getAllEntriesMemoized();
    const index = buildIndex(entries);
    const records = Array.from(index, ([slug, slugEntries]) => buildCompanyRecord(slug, slugEntries));
    records.sort((a, b) => a.displayName.localeCompare(b.displayName));
    return records;
  },
  ['companies-records-v5'],
  { revalidate: 12 * 60 * 60, tags: ['companies'] }
);

// Its own cache entry, so the records above stay well under the 2MB limit.
const getCachedCards = unstable_cache(
  async (): Promise<CompanyCardWithDays[]> => {
    const index = buildIndex(await getAllEntriesMemoized());
    return Array.from(index, ([slug, slugEntries]) => buildCompanyCard(slug, slugEntries))
      .sort((a, b) => a.name.localeCompare(b.name));
  },
  ['company-cards-v5'],
  { revalidate: 12 * 60 * 60, tags: ['companies'] }
);

/** Every company as a light card, by name. */
export async function listCompanyCards(): Promise<CompanyCardWithDays[]> {
  return getCachedCards();
}

// Cached per-slug rather than as one shared map: a map holding every
// company's full entries in a single unstable_cache entry previously blew
// past the 2MB per-entry limit once the dataset grew (this is what caused
// the "frame.join is not a function" crash on company pages — Next's error
// formatting choking while trying to report the real oversized-cache error).
// One company's entries (typically 1-3) never comes close to that limit,
// regardless of how large the overall dataset grows.
const getCachedEntriesForSlug = unstable_cache(
  async (slug: string): Promise<EntryRecord[]> => {
    const entries = await getAllEntriesMemoized();
    const index = buildIndex(entries);
    return index.get(slug) ?? [];
  },
  ['company-entries-for-slug-v2'],
  { revalidate: 12 * 60 * 60, tags: ['companies'] }
);

export async function listCompanies(): Promise<CompanyRecord[]> {
  return getCachedRecords();
}

export async function getCompanyBySlug(slug: string): Promise<CompanyDetail | null> {
  const [records, entries] = await Promise.all([getCachedRecords(), getCachedEntriesForSlug(slug)]);
  const company = records.find(r => r.slug === slug);
  if (!company) return null;
  const contacts = dedupeContacts(entries);
  return { company, entries, contacts };
}

// The newest non-stealth job posts, one per company, chosen by real date.
// Firestore's own orderBy can't be used for this: `published` holds both
// timestamps and strings, and it ranks every string above every timestamp.
export const getNewestHiringEntries = unstable_cache(
  async (): Promise<EntryRecord[]> => pickNewestHiring(await getAllEntriesMemoized(), 3),
  ['newest-hiring-entries-v1'],
  { revalidate: 900, tags: ['companies'] }
);

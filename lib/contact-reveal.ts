import 'server-only';
import { db, doc, getDoc, setDoc, Timestamp, adminDb, type DocumentReference } from '@/lib/firebase/server';
import { createHash } from 'crypto';
import { chooseLinks, cleanEmail, asHttpUrl, canonicalizeUrl } from './entry-links';
import {
  EMAIL_SENTINEL,
  LINKEDIN_SENTINEL,
  FREE_REVEAL_LIMIT,
  REVEAL_WINDOW_MS,
  fillLockedFields,
  hasLockedField,
} from './contact-sentinels';

// Sentinel values swapped in for real email/linkedinurl fields before an
// entry is sent to a caller who isn't entitled to see them. They're
// shaped like real values (valid email / valid linkedin.com URL) so the
// existing chooseLinks() resolution logic still detects "this entry has a
// LinkedIn/email" and renders the paywall chip — it just never resolves to
// the real contact info.
export { EMAIL_SENTINEL, LINKEDIN_SENTINEL };

export const ANON_COOKIE_NAME = 'ff_anon_id';
const ANON_REVEAL_LIMIT = FREE_REVEAL_LIMIT;
const ANON_REVEAL_WINDOW_MS = REVEAL_WINDOW_MS;

export async function isPaidUser(userId: string | null): Promise<boolean> {
  if (!userId) return false;
  const subDoc = await getDoc(doc(db, 'user_subscriptions', userId));
  if (!subDoc.exists()) return false;
  const data = subDoc.data();
  // Same rule as the browser's useSubscription: an active Stripe subscription,
  // or any plan or trial whose expiry is still in the future.
  if (data.status === 'active') return true;
  const expiresAt = data.expiresAt?.toDate?.() ?? null;
  return expiresAt ? expiresAt > new Date() : false;
}

// ---------------------------------------------------------------------------
// Free signed-in accounts: 3 full reveals per rolling 24 hours, counted per
// Clerk user on the server. Every contact a free account reveals stays
// unlocked for that account permanently. Stored in user_reveals/{userId}:
//   unlocked:    every entry id this account has ever revealed
//   windowStart: when the current 24-hour window began
//   windowIds:   entry ids revealed in the current window (max 3)
// ---------------------------------------------------------------------------

export type RevealQuota = { limit: number; remaining: number; resetsAt: number | null };

export type ContactAccess = {
  signedIn: boolean;
  paid: boolean;
  unlocked: Set<string>;
  quota: RevealQuota | null; // only for free signed-in accounts
};

function quotaFrom(windowStart: number | null, windowIds: string[], now: number): RevealQuota {
  const active = windowStart !== null && now - windowStart < REVEAL_WINDOW_MS;
  const used = active ? windowIds.length : 0;
  return {
    limit: FREE_REVEAL_LIMIT,
    remaining: Math.max(0, FREE_REVEAL_LIMIT - used),
    resetsAt: active && windowStart !== null ? windowStart + REVEAL_WINDOW_MS : null,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function readRevealDoc(data: Record<string, any> | undefined) {
  const unlocked: string[] = Array.isArray(data?.unlocked) ? data!.unlocked : [];
  const windowIds: string[] = Array.isArray(data?.windowIds) ? data!.windowIds : [];
  const windowStart: number | null = data?.windowStart?.toMillis?.() ?? null;
  return { unlocked, windowIds, windowStart };
}

/** Who may see which contacts. Paid (Pro or trial) sees everything. */
export async function getContactAccess(userId: string | null): Promise<ContactAccess> {
  if (!userId) return { signedIn: false, paid: false, unlocked: new Set(), quota: null };
  if (await isPaidUser(userId)) return { signedIn: true, paid: true, unlocked: new Set(), quota: null };
  const snap = await adminDb().collection('user_reveals').doc(userId).get();
  const { unlocked, windowIds, windowStart } = readRevealDoc(snap.data());
  return { signedIn: true, paid: false, unlocked: new Set(unlocked), quota: quotaFrom(windowStart, windowIds, Date.now()) };
}

export function canSeeContact(access: ContactAccess, entryIds: string | string[]): boolean {
  if (access.paid) return true;
  const ids = Array.isArray(entryIds) ? entryIds : [entryIds];
  return ids.some((id) => access.unlocked.has(id));
}

// The same email or LinkedIn profile written slightly differently still matches.
function contactKey(value: string): string {
  const email = cleanEmail(value);
  if (email) return email.toLowerCase();
  return (canonicalizeUrl(asHttpUrl(value)) ?? value).toLowerCase();
}

/** The email and LinkedIn values a free account has already been shown. */
async function revealedValues(access: ContactAccess): Promise<Set<string>> {
  const values = new Set<string>();
  const snaps = await Promise.all([...access.unlocked].map((id) => getDoc(doc(db, 'entry', id))));
  for (const snap of snaps) {
    if (!snap.exists()) continue;
    const { linkedinUrl, emailHref } = chooseLinks(snap.data());
    for (const value of [linkedinUrl, emailHref]) if (value) values.add(contactKey(value));
  }
  return values;
}

/**
 * A contact saved while it was locked was stored with placeholders, and stays
 * that way after the account reveals it or upgrades. Returns the saved
 * documents with the real values filled in for every contact the caller may
 * see now. One founder often has several listings, so a free account that
 * revealed one of them also gets that same email and LinkedIn on the others;
 * a value it hasn't been shown stays locked. Nothing is written back.
 */
export async function unlockSavedContacts<T extends { data: Record<string, unknown> }>(
  userId: string,
  saved: T[]
): Promise<T[]> {
  if (!saved.some((s) => hasLockedField(s.data))) return saved;
  const access = await getContactAccess(userId);
  if (!access.paid && access.unlocked.size === 0) return saved;

  let shown: Promise<Set<string>> | null = null;
  return Promise.all(
    saved.map(async (s) => {
      const { jobId } = s.data;
      // jobId was written by the browser, so check it before using it as a path.
      if (!hasLockedField(s.data) || typeof jobId !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(jobId)) return s;
      const snap = await getDoc(doc(db, 'entry', jobId));
      const entry = snap.exists() ? snap.data() : {};
      const links = chooseLinks(entry);
      if (canSeeContact(access, jobId)) return { ...s, data: fillLockedFields(s.data, entry, links) };
      const values = await (shown ??= revealedValues(access));
      return { ...s, data: fillLockedFields(s.data, entry, links, (v) => values.has(contactKey(v))) };
    })
  );
}

/**
 * Uses one of a free account's 3 daily reveals on an entry, in a transaction
 * so parallel requests can't overspend. Re-revealing an already unlocked
 * entry is free and never counts against the quota.
 */
export async function consumeUserReveal(
  userId: string,
  entryId: string
): Promise<{ allowed: boolean; alreadyUnlocked: boolean; quota: RevealQuota }> {
  const firestore = adminDb();
  const ref = firestore.collection('user_reveals').doc(userId);
  return firestore.runTransaction(async (tx) => {
    const now = Date.now();
    const snap = await tx.get(ref);
    const { unlocked, windowIds, windowStart } = readRevealDoc(snap.data());
    const current = quotaFrom(windowStart, windowIds, now);

    if (unlocked.includes(entryId)) {
      return { allowed: true, alreadyUnlocked: true, quota: current };
    }
    if (current.remaining <= 0) {
      return { allowed: false, alreadyUnlocked: false, quota: current };
    }

    const windowActive = windowStart !== null && now - windowStart < REVEAL_WINDOW_MS;
    const nextStart = windowActive ? windowStart! : now;
    const nextIds = windowActive ? [...windowIds, entryId] : [entryId];
    tx.set(ref, {
      unlocked: [...unlocked, entryId],
      windowStart: Timestamp.fromMillis(nextStart),
      windowIds: nextIds,
    });
    return { allowed: true, alreadyUnlocked: false, quota: quotaFrom(nextStart, nextIds, now) };
  });
}

// Anonymous visitors share one quota per browser cookie AND one per IP
// address. The cookie alone isn't enough: a script can simply not send it
// (or send a fresh one) and get a brand-new quota on every request. The IP
// bucket is what stops that; the cookie bucket keeps one browser on a
// shared IP from using up everyone else's previews.
export function getClientIp(headers: Headers): string | null {
  // Vercel sets these at its edge and overwrites anything the client sent.
  const vercel = headers.get('x-vercel-forwarded-for') ?? headers.get('x-real-ip');
  if (vercel) return vercel.split(',')[0].trim() || null;
  const xff = headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim() || null;
  return null;
}

export function hashForQuota(value: string): string {
  const salt = process.env.REVEAL_QUOTA_SALT ?? 'founderflow-reveal-quota';
  return createHash('sha256').update(`${salt}:${value}`).digest('hex').slice(0, 32);
}

type QuotaState = { ref: DocumentReference; ids: string[]; windowStart: number };

async function readQuota(key: string, now: number): Promise<QuotaState> {
  const ref = doc(db, 'anon_previews', key);
  const snap = await getDoc(ref);
  let ids: string[] = [];
  let windowStart = now;
  if (snap.exists()) {
    const data = snap.data();
    const existingWindowStart = data.windowStart?.toMillis?.() ?? 0;
    if (now - existingWindowStart < ANON_REVEAL_WINDOW_MS) {
      ids = Array.isArray(data.ids) ? data.ids : [];
      windowStart = existingWindowStart;
    }
  }
  return { ref, ids, windowStart };
}

/**
 * Checks (and if allowed, consumes) one of an anonymous visitor's 3 free
 * contact-info reveals per rolling 24h window. Every key passed in (the
 * browser cookie and the hashed IP) must have room; the reveal is then
 * recorded against all of them. Re-revealing an entry already unlocked
 * this window under every key is free.
 */
export async function checkAndConsumeAnonReveal(
  keys: string[],
  entryId: string
): Promise<{ allowed: boolean }> {
  if (keys.length === 0) return { allowed: false };
  const now = Date.now();
  const states = await Promise.all(keys.map((k) => readQuota(k, now)));

  if (states.every((s) => s.ids.includes(entryId))) {
    return { allowed: true };
  }
  if (states.some((s) => !s.ids.includes(entryId) && s.ids.length >= ANON_REVEAL_LIMIT)) {
    return { allowed: false };
  }

  await Promise.all(
    states.map((s) => {
      if (s.ids.includes(entryId)) return Promise.resolve();
      return setDoc(s.ref, { ids: [...s.ids, entryId], windowStart: Timestamp.fromMillis(s.windowStart) });
    })
  );
  return { allowed: true };
}

// The raw alias fields chooseLinks() reads when resolving an entry's
// LinkedIn URL / email. Whichever of these actually produced the resolved
// value gets redacted for a caller who isn't entitled to see it.
const LINKEDIN_SOURCE_KEYS = [
  'linkedinurl', 'linkedin_url', 'linkedin', 'li',
  'company_url', 'companyUrl', 'website', 'site', 'homepage', 'url_website',
  'url', 'roles_url', 'careers', 'jobs_url', 'open_roles_url',
  'apply_url',
];
const EMAIL_SOURCE_KEYS = ['email', 'url'];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function redactContactInfo(raw: Record<string, any>): Record<string, any> {
  const resolved = chooseLinks(raw);
  const sanitized = { ...raw };

  const resolvedLinkedInCanon = resolved.linkedinUrl ? canonicalizeUrl(resolved.linkedinUrl) : null;
  if (resolvedLinkedInCanon) {
    for (const key of LINKEDIN_SOURCE_KEYS) {
      const val = asHttpUrl(sanitized[key]);
      if (val && canonicalizeUrl(val) === resolvedLinkedInCanon) {
        sanitized[key] = LINKEDIN_SENTINEL;
      }
    }
  }

  const resolvedEmail = resolved.emailHref ? resolved.emailHref.replace(/^mailto:/, '').toLowerCase() : null;
  if (resolvedEmail) {
    for (const key of EMAIL_SOURCE_KEYS) {
      const val = cleanEmail(sanitized[key]);
      if (val && val.toLowerCase() === resolvedEmail) {
        sanitized[key] = EMAIL_SENTINEL;
      }
    }
  }

  return sanitized;
}

// Signed-out visitors get a teaser instead of the real contact details: the
// email's domain with the name part masked, and whether a LinkedIn profile
// exists. Enough to show the data is real, useless to harvest.
export function maskEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const email = raw.trim().replace(/^mailto:/i, '');
  const at = email.lastIndexOf('@');
  if (at < 1 || at === email.length - 1) return null;
  const domain = email.slice(at + 1).toLowerCase();
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) return null;
  return `${email[0].toLowerCase()}•••@${domain}`;
}

export function hasLinkedInProfile(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  try {
    const u = new URL(raw.trim());
    const host = u.hostname.toLowerCase();
    return (u.protocol === 'https:' || u.protocol === 'http:') && (host === 'linkedin.com' || host.endsWith('.linkedin.com'));
  } catch {
    return false;
  }
}

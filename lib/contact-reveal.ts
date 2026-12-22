import 'server-only';
import { db, doc, getDoc, setDoc, Timestamp, type DocumentReference } from '@/lib/firebase/server';
import { createHash } from 'crypto';
import { chooseLinks, cleanEmail, asHttpUrl, canonicalizeUrl } from './entry-links';

// Sentinel values swapped in for real email/linkedinurl fields before an
// entry is sent to a caller who isn't entitled to see them. They're
// shaped like real values (valid email / valid linkedin.com URL) so the
// existing chooseLinks() resolution logic still detects "this entry has a
// LinkedIn/email" and renders the paywall chip — it just never resolves to
// the real contact info.
export const EMAIL_SENTINEL = 'contact-locked@founderflow.space';
export const LINKEDIN_SENTINEL = 'https://www.linkedin.com/company/founderflow-locked';

export const ANON_COOKIE_NAME = 'ff_anon_id';
const ANON_REVEAL_LIMIT = 3;
const ANON_REVEAL_WINDOW_MS = 24 * 60 * 60 * 1000;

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

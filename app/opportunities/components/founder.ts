export const STALE_AFTER_DAYS = 30;

export type Founder = {
  id: string;
  company: string | null;
  companyDomain: string | null;
  companyInfo: string | null;
  name: string | null;
  role: string | null;
  lookingForTags: string[];
  restCount: number;
  companyUrl: string | null;
  rolesUrl: string | null;
  apply_url: string | null;
  linkedinUrl: string | null;
  emailHref: string | null;
  published: string;
  daysOld: number | null;
  publishedDate: Date | null;
  isStale: boolean;
  // Signed-out teaser from the reveal endpoint: masked email and whether a
  // LinkedIn profile exists. Never the real values.
  contactPreview?: { email: string | null; hasLinkedIn: boolean } | null;
};

export type FreeReveal = { remaining: number; limit: number; resetsAt: number | null; busy: boolean; onReveal: () => void };

export function formatResetIn(resetsAt: number | null): string {
  if (!resetsAt) return 'soon';
  const ms = resetsAt - Date.now();
  if (ms <= 0) return 'now';
  // Round up to whole minutes first, so this never reads "23 h 60 min".
  const totalMinutes = Math.ceil(ms / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) return `in ${minutes} min`;
  if (minutes === 0) return `in ${hours} h`;
  return `in ${hours} h ${minutes} min`;
}

export function savePayload(f: Founder) {
  return {
    id: f.id,
    company: f.company,
    company_info: f.companyInfo,
    name: f.name,
    role: f.role,
    looking_for: f.lookingForTags.join(', '),
    company_url: f.companyUrl,
    url: f.rolesUrl,
    apply_url: f.apply_url,
    linkedinurl: f.linkedinUrl,
    email: f.emailHref?.replace('mailto:', ''),
    published: f.published,
  };
}

/** The same payload for the outreach window, which wants missing fields left out. */
export function jobData(f: Founder) {
  const payload = savePayload(f);
  return Object.fromEntries(
    Object.entries(payload).filter(([, value]) => value != null)
  ) as { [K in keyof typeof payload]?: NonNullable<(typeof payload)[K]> };
}

export function externalHref(url: string): string {
  return url.startsWith('http') ? url : `https://${url}`;
}

export function domainOf(input?: string | null): string | null {
  if (!input) return null;
  try {
    return new URL(externalHref(input.trim())).hostname.replace(/^www\./i, '').toLowerCase() || null;
  } catch {
    return null;
  }
}

export function initialsOf(f: Pick<Founder, 'name' | 'company'>): string {
  const source = (f.name || f.company || '').trim();
  if (!source) return 'UN';
  const parts = source.split(/\s+/);
  return (parts.length >= 2 ? parts[0][0] + parts[1][0] : parts[0].slice(0, 2)).toUpperCase();
}

export function faviconOf(f: Pick<Founder, 'companyUrl' | 'rolesUrl'>): string | null {
  const domain = domainOf(f.companyUrl || f.rolesUrl);
  return domain ? `https://icons.duckduckgo.com/ip3/${domain}.ico` : null;
}

/** The person to reach, or null when the listing has no name of its own. */
export function contactName(f: Pick<Founder, 'name' | 'company'>): string | null {
  return f.name && f.name !== f.company ? f.name : null;
}

/** "1d", "12d", then "3mo" / "1yr" for older listings. */
export function ageShort(days: number | null): string {
  if (days === null) return '';
  if (days === 0) return 'today';
  if (days <= STALE_AFTER_DAYS) return `${days}d`;
  if (days < 365) return `${Math.max(1, Math.floor(days / 30))}mo`;
  return `${Math.floor(days / 365)}yr`;
}

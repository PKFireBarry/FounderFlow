// Placeholder values the server swaps in for real contact details the caller
// can't see yet. Shared with the browser so the UI can tell a locked contact
// from an unlocked one without ever receiving the real value.
export const EMAIL_SENTINEL = 'contact-locked@founderflow.space';
export const LINKEDIN_SENTINEL = 'https://www.linkedin.com/company/founderflow-locked';

export const FREE_REVEAL_LIMIT = 3;
export const REVEAL_WINDOW_MS = 24 * 60 * 60 * 1000;

export function isLockedContact(linkedinUrl?: string | null, emailHref?: string | null): boolean {
  const email = (emailHref ?? '').replace(/^mailto:/i, '').trim().toLowerCase();
  return email === EMAIL_SENTINEL || (linkedinUrl ?? '').trim() === LINKEDIN_SENTINEL;
}

// A saved contact is a copy of a listing. One saved while the listing was still
// locked holds the placeholders, so swap in the listing's real values, and drop
// the placeholder where the listing no longer has a value. With maySee, only the
// values it accepts are filled in, and every other placeholder stays.
export function fillLockedFields(
  saved: Record<string, unknown>,
  entry: Record<string, unknown>,
  links: { linkedinUrl: string | null; emailHref: string | null },
  maySee?: (value: string) => boolean,
): Record<string, unknown> {
  const filled = { ...saved };
  for (const [key, value] of Object.entries(saved)) {
    if (typeof value !== 'string' || !isLockedContact(value, value)) continue;
    const real =
      key === 'linkedinurl' ? links.linkedinUrl
      : key === 'email' ? links.emailHref?.replace(/^mailto:/i, '')
      : entry[key];
    const usable = typeof real === 'string' && real !== '' && !isLockedContact(real, real);
    if (maySee && !(usable && maySee(real))) continue;
    if (usable) filled[key] = real;
    else delete filled[key];
  }
  return filled;
}

export function hasLockedField(saved: Record<string, unknown>): boolean {
  return Object.values(saved).some((v) => typeof v === 'string' && isLockedContact(v, v));
}

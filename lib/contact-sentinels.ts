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

import 'server-only';
import { timingSafeEqual } from 'crypto';

// Admin access is granted to the Clerk user whose *primary, verified* email
// is listed in ADMIN_EMAIL (comma-separated for more than one admin). The old
// checks read emailAddresses[0], which is not necessarily the primary address
// and was not checked for verification.
const ADMIN_EMAILS = (process.env.ADMIN_EMAIL || 'barry0719@gmail.com')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

type ClerkEmail = { id: string; emailAddress: string; verification?: { status?: string | null } | null };
type ClerkUserLike = { primaryEmailAddressId?: string | null; emailAddresses?: ClerkEmail[] } | null | undefined;

export function getVerifiedPrimaryEmail(user: ClerkUserLike): string | undefined {
  if (!user?.primaryEmailAddressId) return undefined;
  const primary = user.emailAddresses?.find((e) => e.id === user.primaryEmailAddressId);
  if (!primary || primary.verification?.status !== 'verified') return undefined;
  return primary.emailAddress;
}

export function isAdminEmail(email: string | undefined | null): boolean {
  return !!email && ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

// Constant-time comparison for shared secrets such as API keys.
export function safeEqual(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

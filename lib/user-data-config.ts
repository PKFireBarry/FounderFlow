import 'server-only';
import { FieldValue, Timestamp } from '@/lib/firebase/server';

// The only Firestore collections the browser may reach, and only through
// /api/me/*. Every read and write is scoped to the signed-in Clerk user on the
// server; the browser can no longer talk to Firestore directly.
export type OwnedCollection = {
  kind: 'owned';
  ownerField: 'userId' | 'ownerUserId';
  // Extra equality filters the client may pass as ?field=value.
  filters: string[];
  canAdd: boolean;
  canUpdate: boolean;
  canDelete: boolean;
};
export type KeyedCollection = {
  // One document per user, whose id is the Clerk user id.
  kind: 'keyed';
  canWrite: boolean;
  // If set, only these fields are returned to the browser.
  readFields?: string[];
};

export const USER_COLLECTIONS: Record<string, OwnedCollection | KeyedCollection> = {
  saved_jobs: { kind: 'owned', ownerField: 'userId', filters: ['jobId'], canAdd: true, canUpdate: false, canDelete: true },
  outreach_records: { kind: 'owned', ownerField: 'ownerUserId', filters: [], canAdd: false, canUpdate: true, canDelete: true },
  dismissed_notifications: { kind: 'owned', ownerField: 'userId', filters: [], canAdd: true, canUpdate: false, canDelete: false },
  modal_dismissals: { kind: 'owned', ownerField: 'userId', filters: ['modalType'], canAdd: true, canUpdate: false, canDelete: false },
  notification_settings: { kind: 'keyed', canWrite: true },
  // Stripe ids and admin-grant details stay on the server.
  user_subscriptions: { kind: 'keyed', canWrite: false, readFields: ['plan', 'status', 'expiresAt', 'onboardingStatus'] },
};

export const MAX_BODY_BYTES = 200_000;

// The browser encodes Dates and serverTimestamp() as tagged objects (see
// lib/firebase/user-data.ts). Turn them back into Firestore values.
export function decodeClientValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(decodeClientValue);
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (obj.__serverTimestamp === true) return FieldValue.serverTimestamp();
    if (typeof obj.__date === 'string') {
      const d = new Date(obj.__date);
      return Number.isNaN(d.getTime()) ? null : Timestamp.fromDate(d);
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (k.startsWith('__')) continue;
      out[k] = decodeClientValue(v);
    }
    return out;
  }
  return value;
}

export async function readJsonBody(req: Request): Promise<Record<string, unknown> | null> {
  const text = await req.text();
  if (text.length > MAX_BODY_BYTES) return null;
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

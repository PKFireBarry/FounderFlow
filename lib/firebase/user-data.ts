'use client';
// lib/firebase/user-data.ts
//
// Browser-side stand-in for the Firestore web SDK, for the signed-in user's
// own data. Components keep their familiar calls (collection, query, where,
// getDocs, addDoc, updateDoc, ...) but every call goes to /api/me/*, where the
// server checks the Clerk session and scopes it to that user. The browser no
// longer talks to Firestore directly, so the database rules can deny all
// client access.
//
// Only what this app uses is supported: equality filters, and the
// collections listed in lib/user-data-config.ts. Owner filters such as
// where('userId', '==', user.id) are accepted and ignored, because the server
// always applies the caller's own id.
import { Timestamp } from 'firebase/firestore';

export { Timestamp };

export const clientDb = { __userData: true } as const;
type DbMarker = typeof clientDb;

export type CollectionRef = { kind: 'collection'; name: string };
export type DocRef = { kind: 'doc'; name: string; id: string };
type WhereClause = { field: string; op: string; value: unknown };
export type QueryRef = { kind: 'query'; col: CollectionRef; wheres: WhereClause[] };

const OWNER_FIELDS = new Set(['userId', 'ownerUserId']);

export function collection(_db: DbMarker, name: string): CollectionRef {
  return { kind: 'collection', name };
}

export function doc(_db: DbMarker, name: string, id: string): DocRef {
  return { kind: 'doc', name, id };
}

export function where(field: string, op: string, value: unknown): WhereClause {
  return { field, op, value };
}

export function query(col: CollectionRef, ...wheres: WhereClause[]): QueryRef {
  return { kind: 'query', col, wheres };
}

export function serverTimestamp() {
  return { __serverTimestamp: true };
}

// --- encoding --------------------------------------------------------------

function encode(data: unknown): string {
  return JSON.stringify(data, function (this: Record<string, unknown>, key, value) {
    const original = this[key];
    if (original instanceof Date) return { __date: original.toISOString() };
    if (original instanceof Timestamp) return { __date: original.toDate().toISOString() };
    if (value === undefined) return undefined;
    return value;
  });
}

// Firestore timestamps arrive as {_seconds,_nanoseconds} (Admin SDK) or
// {seconds,nanoseconds}; turn them back into Timestamp objects so existing
// code calling .toDate()/.toMillis() keeps working.
export function reviveTimestamps(value: unknown): unknown {
  return revive(value);
}

function revive(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(revive);
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj);
    const s = obj._seconds ?? obj.seconds;
    const ns = obj._nanoseconds ?? obj.nanoseconds;
    if (
      typeof s === 'number' &&
      typeof ns === 'number' &&
      keys.every((k) => ['_seconds', '_nanoseconds', 'seconds', 'nanoseconds', 'type'].includes(k))
    ) {
      return new Timestamp(s, ns);
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) out[k] = revive(v);
    return out;
  }
  return value;
}

async function call(method: string, url: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : encode(body),
    credentials: 'same-origin',
  });
  if (!res.ok) {
    throw new Error(`${method} ${url} failed with ${res.status}`);
  }
  return res.json();
}

// --- snapshots ---------------------------------------------------------------

export interface DocSnapshot {
  id: string;
  ref: DocRef;
  exists(): boolean;
  data(): any; // eslint-disable-line @typescript-eslint/no-explicit-any
}

export interface QuerySnapshot {
  docs: DocSnapshot[];
  size: number;
  empty: boolean;
  forEach(cb: (d: DocSnapshot) => void): void;
}

function makeDoc(name: string, id: string, data: unknown, exists = true): DocSnapshot {
  const revived = revive(data);
  return { id, ref: { kind: 'doc', name, id }, exists: () => exists, data: () => revived };
}

// --- operations --------------------------------------------------------------

export async function getDocs(q: QueryRef | CollectionRef): Promise<QuerySnapshot> {
  const col = q.kind === 'query' ? q.col : q;
  const params = new URLSearchParams();
  for (const w of q.kind === 'query' ? q.wheres : []) {
    if (OWNER_FIELDS.has(w.field)) continue;
    if (w.op !== '==') throw new Error(`Unsupported filter ${w.field} ${w.op}`);
    params.set(w.field, String(w.value));
  }
  const qs = params.toString();
  const json = await call('GET', `/api/me/${encodeURIComponent(col.name)}${qs ? `?${qs}` : ''}`);
  const docs: DocSnapshot[] = (json.docs ?? []).map((d: { id: string; data: unknown }) => makeDoc(col.name, d.id, d.data));
  return { docs, size: docs.length, empty: docs.length === 0, forEach: (cb) => docs.forEach(cb) };
}

export async function getDoc(ref: DocRef): Promise<DocSnapshot> {
  const json = await call('GET', `/api/me/${encodeURIComponent(ref.name)}/${encodeURIComponent(ref.id)}`);
  return makeDoc(ref.name, ref.id, json.data, Boolean(json.exists));
}

export async function addDoc(col: CollectionRef, data: Record<string, unknown>): Promise<DocRef> {
  const json = await call('POST', `/api/me/${encodeURIComponent(col.name)}`, data);
  return { kind: 'doc', name: col.name, id: json.id };
}

export async function updateDoc(ref: DocRef, data: Record<string, unknown>): Promise<void> {
  await call('PATCH', `/api/me/${encodeURIComponent(ref.name)}/${encodeURIComponent(ref.id)}`, data);
}

export async function setDoc(ref: DocRef, data: Record<string, unknown>, options?: { merge?: boolean }): Promise<void> {
  const qs = options?.merge ? '?merge=1' : '';
  await call('PUT', `/api/me/${encodeURIComponent(ref.name)}/${encodeURIComponent(ref.id)}${qs}`, data);
}

export async function deleteDoc(ref: DocRef): Promise<void> {
  await call('DELETE', `/api/me/${encodeURIComponent(ref.name)}/${encodeURIComponent(ref.id)}`);
}

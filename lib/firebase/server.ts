// lib/firebase/server.ts
//
// Server-only Firestore access through the Firebase Admin SDK.
//
// The server used to talk to Firestore with the *browser* SDK and the public
// web config, which only works while the database rules let anyone read and
// write. This module authenticates with a service account instead, so the
// rules can deny all client access (see firestore.rules).
//
// To keep the API routes' diff small, it exports helpers with the same names
// and call shapes as the web SDK (doc, collection, getDoc, setDoc, query,
// where, ...). Server code imports them from here instead of
// 'firebase/firestore'. Only the `fn(db, 'collection', id)` forms used in this
// codebase are supported.
import 'server-only';
import { initializeApp, getApps, getApp, cert, type App } from 'firebase-admin/app';
import {
  getFirestore,
  FieldValue,
  Timestamp,
  type Firestore,
  type DocumentReference,
  type CollectionReference,
  type Query,
  type DocumentData,
  type DocumentSnapshot,
  type QuerySnapshot,
  type WhereFilterOp,
  type OrderByDirection,
  type SetOptions,
  type UpdateData,
} from 'firebase-admin/firestore';

function loadServiceAccount(): { projectId: string; clientEmail: string; privateKey: string } | null {
  // Preferred: the whole service-account JSON in one env var, raw or base64.
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (raw) {
    const text = raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
    const json = JSON.parse(text);
    return {
      projectId: json.project_id,
      clientEmail: json.client_email,
      privateKey: String(json.private_key).replace(/\\n/g, '\n'),
    };
  }
  // Alternative: three separate env vars.
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY;
  const projectId = process.env.FIREBASE_PROJECT_ID ?? process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (clientEmail && privateKey && projectId) {
    return { projectId, clientEmail, privateKey: privateKey.replace(/\\n/g, '\n') };
  }
  return null;
}

function initAdminApp(): App {
  if (getApps().length) return getApp();
  const projectId = process.env.FIREBASE_PROJECT_ID ?? process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;

  // Local testing against the Firestore emulator needs no credentials.
  if (process.env.FIRESTORE_EMULATOR_HOST) {
    return initializeApp({ projectId });
  }

  const sa = loadServiceAccount();
  if (!sa) {
    throw new Error(
      'Firebase Admin credentials missing: set FIREBASE_SERVICE_ACCOUNT (service-account JSON, raw or base64) ' +
        'or FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY.'
    );
  }
  return initializeApp({ credential: cert(sa), projectId: sa.projectId });
}

let _db: Firestore | null = null;
export function adminDb(): Firestore {
  if (!_db) _db = getFirestore(initAdminApp());
  return _db;
}

// Marker passed as the first argument of doc()/collection(), mirroring the web
// SDK's `doc(db, ...)`. Initialisation is lazy, so importing this module never
// needs credentials; the first real read or write does.
export const db = { __adminFirestore: true } as const;
type DbMarker = typeof db;

// ---------------------------------------------------------------------------
// Web-SDK-shaped helpers
// ---------------------------------------------------------------------------

export function collection(_db: DbMarker, path: string, ...segments: string[]): CollectionReference {
  return adminDb().collection([path, ...segments].join('/'));
}

export function doc(_db: DbMarker, path: string, ...segments: string[]): DocumentReference {
  return adminDb().doc([path, ...segments].join('/'));
}

// Snapshot wrapper so callers can keep using `snap.exists()` (a method in the
// web SDK, a property in the Admin SDK).
export interface WebDocSnapshot<T = DocumentData> {
  id: string;
  ref: DocumentReference;
  exists(): boolean;
  data(): T;
  get(field: string): unknown;
  createTime?: Timestamp;
  updateTime?: Timestamp;
}

function wrapDoc(snap: DocumentSnapshot): WebDocSnapshot {
  return {
    id: snap.id,
    ref: snap.ref,
    exists: () => snap.exists,
    data: () => snap.data() as DocumentData,
    get: (field: string) => snap.get(field),
    createTime: snap.createTime,
    updateTime: snap.updateTime,
  };
}

export interface WebQuerySnapshot {
  docs: WebDocSnapshot[];
  empty: boolean;
  size: number;
  forEach(cb: (d: WebDocSnapshot) => void): void;
}

function wrapQuery(snap: QuerySnapshot): WebQuerySnapshot {
  const docs = snap.docs.map(wrapDoc);
  return { docs, empty: snap.empty, size: snap.size, forEach: (cb) => docs.forEach(cb) };
}

export async function getDoc(ref: DocumentReference): Promise<WebDocSnapshot> {
  return wrapDoc(await ref.get());
}

export async function getDocs(q: Query): Promise<WebQuerySnapshot> {
  return wrapQuery(await q.get());
}

export async function setDoc(ref: DocumentReference, data: DocumentData, options?: SetOptions): Promise<void> {
  if (options) await ref.set(data, options);
  else await ref.set(data);
}

export async function updateDoc(ref: DocumentReference, data: UpdateData<DocumentData>): Promise<void> {
  await ref.update(data);
}

export async function deleteDoc(ref: DocumentReference): Promise<void> {
  await ref.delete();
}

export async function addDoc(col: CollectionReference, data: DocumentData): Promise<DocumentReference> {
  return col.add(data);
}

type Constraint = (q: Query) => Query;

export function where(field: string, op: WhereFilterOp, value: unknown): Constraint {
  return (q) => q.where(field, op, value);
}

export function orderBy(field: string, direction?: OrderByDirection): Constraint {
  return (q) => q.orderBy(field, direction);
}

export function limit(n: number): Constraint {
  return (q) => q.limit(n);
}

export function query(base: Query, ...constraints: Constraint[]): Query {
  return constraints.reduce((q, c) => c(q), base);
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function writeBatch(_db?: DbMarker) {
  return adminDb().batch();
}

export function serverTimestamp() {
  return FieldValue.serverTimestamp();
}

export { Timestamp, FieldValue };
export type { DocumentReference, CollectionReference, Query, DocumentData };

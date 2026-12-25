// Stand-in for firebase-admin/firestore, backed by the demo's own records.
// Listings are fixed and shared by everyone; all else is the visitor's.
import { connection } from 'next/server';
import '../no-network';
import { LISTINGS } from '../listings';
import { DAY } from '../persona';
import { allDocs, getPersona, putDoc, randomId, type Stored } from '../store';
import { Timestamp } from './timestamp';

export { Timestamp };

const LISTING_COLLECTION = 'entry';

class Special {
  op: 'now' | 'delete';
  constructor(op: 'now' | 'delete') {
    this.op = op;
  }
}
export const FieldValue = {
  serverTimestamp: () => new Special('now'),
  delete: () => new Special('delete'),
};

// Stored form is plain JSON; dates travel as { __ts: demo time in ms }.
function toStored(value: unknown, shift: number): unknown {
  if (value instanceof Special) return { __ts: Date.now() + shift };
  if (value instanceof Timestamp) return { __ts: value.toMillis() + shift };
  if (value instanceof Date) return { __ts: value.getTime() + shift };
  if (Array.isArray(value)) return value.map((v) => toStored(v, shift));
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => {
        // The real database refuses undefined, so the demo does too.
        if (v === undefined) throw new Error(`Cannot use "undefined" as a Firestore value (found in field "${k}").`);
        return [k, toStored(v, shift)];
      })
    );
  }
  return value;
}
function fromStored(value: unknown, shift: number): unknown {
  if (Array.isArray(value)) return value.map((v) => fromStored(v, shift));
  if (value && typeof value === 'object') {
    const ts = (value as { __ts?: unknown }).__ts;
    if (typeof ts === 'number') return Timestamp.fromMillis(ts - shift);
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fromStored(v, shift)]));
  }
  return value;
}

const shiftNow = async () => (await getPersona()).days * DAY;

async function rowsOf(name: string): Promise<{ rows: [string, Stored][]; shift: number }> {
  if (name === LISTING_COLLECTION) {
    // Listing ages count from today, so a page showing them is never prebuilt.
    await connection();
    return { rows: LISTINGS.map(({ id, daysOld: _daysOld, ...data }) => [id, data]), shift: 0 };
  }
  const prefix = `${name}/`;
  const rows = [...(await allDocs())]
    .filter(([path]) => path.startsWith(prefix))
    .map(([path, data]): [string, Stored] => [path.slice(prefix.length), data]);
  return { rows, shift: await shiftNow() };
}

function snapshot(name: string, id: string, data: Stored | undefined, shift: number) {
  const value = data && (fromStored(data, shift) as Stored);
  const made = value?.published instanceof Timestamp ? value.published : undefined;
  return {
    id,
    ref: new DocumentReference(name, id),
    exists: value !== undefined,
    data: () => value,
    get: (field: string) => value?.[field],
    createTime: made,
    updateTime: made,
  };
}
export type DocumentSnapshot = ReturnType<typeof snapshot>;

export class DocumentReference {
  private name: string;
  id: string;
  constructor(name: string, id: string) {
    this.name = name;
    this.id = id;
  }
  get path() {
    return `${this.name}/${this.id}`;
  }
  async get() {
    const { rows, shift } = await rowsOf(this.name);
    return snapshot(this.name, this.id, rows.find(([id]) => id === this.id)?.[1], shift);
  }
  private async save(data: Stored | null) {
    if (this.name === LISTING_COLLECTION) throw new Error('Demo listings cannot be changed');
    await putDoc(this.path, data);
  }
  async set(data: Stored, options?: { merge?: boolean }) {
    const next = toStored(data, await shiftNow()) as Stored;
    const before = options?.merge ? (await allDocs()).get(this.path) : undefined;
    await this.save({ ...before, ...next });
  }
  async update(data: Stored) {
    const before = (await allDocs()).get(this.path);
    if (!before) throw new Error(`5 NOT_FOUND: No document to update: ${this.path}`);
    const next = { ...before, ...(toStored(data, await shiftNow()) as Stored) };
    for (const [k, v] of Object.entries(data)) if (v instanceof Special && v.op === 'delete') delete next[k];
    await this.save(next);
  }
  async delete() {
    await this.save(null);
  }
}

type Filter = [field: string, op: string, value: unknown];

export class Query {
  protected name: string;
  private filters: Filter[];
  private order?: [field: string, direction: string];
  private max?: number;
  constructor(name: string, filters: Filter[] = [], order?: [field: string, direction: string], max?: number) {
    this.name = name;
    this.filters = filters;
    this.order = order;
    this.max = max;
  }
  where(field: string, op: string, value: unknown) {
    if (op !== '==') throw new Error(`The demo database does not support ${op}`);
    return new Query(this.name, [...this.filters, [field, op, value]], this.order, this.max);
  }
  orderBy(field: string, direction = 'asc') {
    return new Query(this.name, this.filters, [field, direction], this.max);
  }
  limit(max: number) {
    return new Query(this.name, this.filters, this.order, max);
  }
  async get() {
    const { rows, shift } = await rowsOf(this.name);
    let found = rows.filter(([, data]) => this.filters.every(([field, , value]) => data[field] === value));
    if (this.order) {
      const [field, direction] = this.order;
      // Like the real one: text sorts above every date.
      const rank = (data: Stored): [number, number | string] => {
        const v = data[field] as { __ts?: number } | string | undefined;
        return typeof v === 'string' ? [1, v] : [0, v?.__ts ?? 0];
      };
      found = found
        .filter(([, data]) => data[field] !== undefined)
        .sort(([, a], [, b]) => {
          const [ka, va] = rank(a);
          const [kb, vb] = rank(b);
          const sign = ka !== kb ? ka - kb : va > vb ? 1 : va < vb ? -1 : 0;
          return direction === 'desc' ? -sign : sign;
        });
    }
    if (this.max !== undefined) found = found.slice(0, this.max);
    const docs = found.map(([id, data]) => snapshot(this.name, id, data, shift));
    return { docs, size: docs.length, empty: docs.length === 0, forEach: (fn: (d: DocumentSnapshot) => void) => docs.forEach(fn) };
  }
  count() {
    return { get: async () => { const { size } = await this.get(); return { data: () => ({ count: size }) }; } };
  }
}
export type QuerySnapshot = Awaited<ReturnType<Query['get']>>;

export class CollectionReference extends Query {
  doc(id = randomId()) {
    return new DocumentReference(this.name, id);
  }
  async add(data: Stored) {
    const ref = this.doc();
    await ref.set(data);
    return ref;
  }
}

type SetOptions = { merge?: boolean };

class Batch {
  private steps: (() => Promise<void>)[] = [];
  set(ref: DocumentReference, data: Stored, options?: SetOptions) {
    this.steps.push(() => ref.set(data, options));
    return this;
  }
  update(ref: DocumentReference, data: Stored) {
    this.steps.push(() => ref.update(data));
    return this;
  }
  delete(ref: DocumentReference) {
    this.steps.push(() => ref.delete());
    return this;
  }
  async commit() {
    for (const step of this.steps) await step();
  }
}

const firestore = {
  collection: (name: string) => new CollectionReference(name),
  doc: (path: string) => {
    const [name, id] = path.split('/');
    return new DocumentReference(name, id);
  },
  batch: () => new Batch(),
  async runTransaction<T>(work: (tx: { get: (ref: DocumentReference) => Promise<DocumentSnapshot> } & Pick<Batch, 'set' | 'update' | 'delete'>) => Promise<T>) {
    const batch = new Batch();
    const result = await work({
      get: (ref) => ref.get(),
      set: batch.set.bind(batch),
      update: batch.update.bind(batch),
      delete: batch.delete.bind(batch),
    });
    await batch.commit();
    return result;
  },
};
export type Firestore = typeof firestore;
export const getFirestore = (_app?: unknown) => firestore;

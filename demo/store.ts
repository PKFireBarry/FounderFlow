// The demo database: made-up starting records plus whatever the visitor has
// changed, which is kept in their own cookies (one record per cookie).
import { readCookies, writeCookie } from '@demo/jar';
import { pack, unpack } from './codec';
import { listing } from './listings';
import { formatPersona, newPersona, parsePersona, PERSONA_COOKIE, type Persona } from './persona';
import { seed } from './seed';

// A second lock behind the one in next.config.ts.
if (process.env.VERCEL_ENV === 'production') throw new Error('The demo must never run in production');

export type Stored = Record<string, unknown>;

const PREFIX = 'dd';
const CHUNK = 3500;
// Browsers send every cookie with every request, and the host refuses requests
// much larger than this, so the demo stops saving before that.
export const MOST = 14000;

function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

const sizeOf = (cookies: Record<string, string>, skip?: string) =>
  Object.entries(cookies).reduce(
    (sum, [name, value]) => (name.startsWith(PREFIX) && !(skip && name.startsWith(skip)) ? sum + name.length + value.length : sum),
    0
  );

// A saved contact is mostly a copy of a listing, so only what differs is kept.
function slim(data: Stored): Stored {
  const like = typeof data.jobId === 'string' ? listing(data.jobId) : undefined;
  if (!like) return data;
  const differs = Object.entries(data).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(like[k]));
  return { ...Object.fromEntries(differs), __without: Object.keys(like).filter((k) => !(k in data)) };
}
function whole({ __without: without, ...data }: Stored): Stored {
  if (!Array.isArray(without)) return data;
  const like = Object.entries(listing(String(data.jobId)) ?? {}).filter(([k]) => !without.includes(k));
  return { ...Object.fromEntries(like), ...data };
}

function changes(cookies: Record<string, string>): Map<string, Stored | null> {
  const found = new Map<string, Stored | null>();
  for (const [name, value] of Object.entries(cookies)) {
    if (!name.startsWith(PREFIX) || !name.endsWith('_0')) continue;
    try {
      const dot = value.indexOf('.');
      const count = Number(value.slice(0, dot));
      let packed = value.slice(dot + 1);
      for (let i = 1; i < count; i++) packed += cookies[name.slice(0, -1) + i];
      const [path, data] = JSON.parse(unpack(packed));
      found.set(path, data && whole(data));
    } catch {
      // A half-written record is skipped.
    }
  }
  return found;
}

export async function getPersona(): Promise<Persona> {
  return parsePersona((await readCookies())[PERSONA_COOKIE]);
}

export async function setPersona(persona: Persona) {
  await writeCookie(PERSONA_COOKIE, formatPersona(persona));
}

/** Every record as it stands now, keyed by path. Listings are not here: they never change. */
export async function allDocs(): Promise<Map<string, Stored>> {
  const cookies = await readCookies();
  const docs = new Map(Object.entries(seed(parsePersona(cookies[PERSONA_COOKIE]))));
  for (const [path, data] of changes(cookies)) {
    if (data === null) docs.delete(path);
    else docs.set(path, data);
  }
  return docs;
}

async function saveCookies(path: string, value: string | null) {
  const name = `${PREFIX}${hash(path)}_`;
  const cookies = await readCookies();
  if (value !== null && sizeOf(cookies, name) + value.length > MOST) {
    throw new Error('The demo is full. Open the Demo button and choose "Start the demo over".');
  }
  const count = value === null ? 0 : Math.ceil(value.length / CHUNK);
  for (let i = 0; i < count; i++) {
    const part = value!.slice(i * CHUNK, (i + 1) * CHUNK);
    await writeCookie(name + i, i === 0 ? `${count}.${part}` : part);
  }
  for (const old of Object.keys(cookies).filter((n) => n.startsWith(name))) {
    if (Number(old.slice(name.length)) >= count) await writeCookie(old, null);
  }
}

/** Saves one record; null removes it. */
export async function putDoc(path: string, data: Stored | null) {
  // A real resume would fill the demo's small storage by itself.
  if (data && typeof data.resumeText === 'string') data = { ...data, resumeText: data.resumeText.slice(0, 3000) };
  await saveCookies(path, pack(JSON.stringify([path, data && slim(data)])));
}

/** Forgets one person's changes. */
export async function resetPerson(userId: string) {
  for (const [path, data] of changes(await readCookies())) {
    if (path.includes(userId) || data?.userId === userId || data?.ownerUserId === userId) await saveCookies(path, null);
  }
}

/** Forgets every change and begins again. */
export async function resetAll() {
  for (const name of Object.keys(await readCookies())) if (name.startsWith(PREFIX)) await writeCookie(name, null);
  await setPersona(newPersona());
}

/** How full the demo's storage is, 0 to 1. */
export const fullness = async () => sizeOf(await readCookies()) / MOST;

export const randomId = () => {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  return Array.from({ length: 12 }, () => letters[Math.floor(Math.random() * letters.length)]).join('');
};

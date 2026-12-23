import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { db, collection, query, where, getDocs, addDoc } from '@/lib/firebase/server';
import { USER_COLLECTIONS, decodeClientValue, readJsonBody } from '@/lib/user-data-config';
import { unlockSavedContacts } from '@/lib/contact-reveal';

type Ctx = { params: Promise<{ collection: string }> };

// GET /api/me/:collection?field=value  -> the signed-in user's documents
export async function GET(req: NextRequest, { params }: Ctx) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const { collection: name } = await params;
  const cfg = USER_COLLECTIONS[name];
  if (!cfg || cfg.kind !== 'owned') return NextResponse.json({ error: 'not_found' }, { status: 404 });

  const constraints = [where(cfg.ownerField, '==', userId)];
  for (const field of cfg.filters) {
    const v = req.nextUrl.searchParams.get(field);
    if (v !== null) constraints.push(where(field, '==', v));
  }
  const snap = await getDocs(query(collection(db, name), ...constraints));
  let docs = snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }));
  if (name === 'saved_jobs') {
    try {
      docs = await unlockSavedContacts(userId, docs);
    } catch (error) {
      // The list still loads; locked contacts just stay locked this time.
      console.error('[saved_jobs] could not unlock saved contacts', { userId, error });
    }
  }
  return NextResponse.json({ docs });
}

// POST /api/me/:collection  -> add a document owned by the signed-in user
export async function POST(req: NextRequest, { params }: Ctx) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const { collection: name } = await params;
  const cfg = USER_COLLECTIONS[name];
  if (!cfg || cfg.kind !== 'owned' || !cfg.canAdd) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  const body = await readJsonBody(req);
  if (!body) return NextResponse.json({ error: 'bad_request' }, { status: 400 });

  const data = decodeClientValue(body) as Record<string, unknown>;
  delete data.id;
  data[cfg.ownerField] = userId; // always the caller, whatever the client sent
  const ref = await addDoc(collection(db, name), data);
  return NextResponse.json({ id: ref.id });
}

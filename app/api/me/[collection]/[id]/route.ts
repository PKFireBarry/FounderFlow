import { NextRequest, NextResponse } from 'next/server';
import { auth, currentUser } from '@clerk/nextjs/server';
import { blockedOnPreview, isPreviewDeployment, isTestAccount } from '@/lib/preview';
import { db, doc, getDoc, setDoc, updateDoc, deleteDoc } from '@/lib/firebase/server';
import { USER_COLLECTIONS, decodeClientValue, readJsonBody } from '@/lib/user-data-config';

type Ctx = { params: Promise<{ collection: string; id: string }> };
const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

async function resolve(ctx: Ctx) {
  const { userId } = await auth();
  if (!userId) return { error: NextResponse.json({ error: 'unauthorized' }, { status: 401 }) };
  const { collection: name, id } = await ctx.params;
  const cfg = USER_COLLECTIONS[name];
  if (!cfg || !ID_RE.test(id)) return { error: NextResponse.json({ error: 'not_found' }, { status: 404 }) };
  if (cfg.kind === 'keyed' && id !== userId) {
    return { error: NextResponse.json({ error: 'forbidden' }, { status: 403 }) };
  }
  return { userId, name, id, cfg, ref: doc(db, name, id) };
}

// Loads an owned document and checks it belongs to the caller. A document
// owned by someone else is reported as missing.
async function loadOwned(r: Exclude<Awaited<ReturnType<typeof resolve>>, { error: NextResponse }>) {
  const snap = await getDoc(r.ref);
  if (!snap.exists()) return null;
  if (r.cfg.kind === 'owned' && snap.data()[r.cfg.ownerField] !== r.userId) return null;
  return snap;
}

// GET /api/me/:collection/:id
export async function GET(_req: NextRequest, ctx: Ctx) {
  const r = await resolve(ctx);
  if ('error' in r) return r.error;
  const snap = await loadOwned(r);
  if (!snap) return NextResponse.json({ exists: false, id: r.id, data: null });
  let data = snap.data();
  if (r.cfg.kind === 'keyed' && r.cfg.readFields) {
    const allowed = r.cfg.readFields;
    data = Object.fromEntries(Object.entries(data).filter(([k]) => allowed.includes(k)));
  }
  return NextResponse.json({ exists: true, id: r.id, data });
}

// PUT /api/me/:collection/:id  -> setDoc (keyed, per-user documents only)
export async function PUT(req: NextRequest, ctx: Ctx) {
  const r = await resolve(ctx);
  if ('error' in r) return r.error;
  if (r.cfg.kind !== 'keyed' || !r.cfg.canWrite) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const body = await readJsonBody(req);
  if (!body) return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  const merge = req.nextUrl.searchParams.get('merge') === '1';
  const data = decodeClientValue(body) as Record<string, unknown>;
  await setDoc(r.ref, data, merge ? { merge: true } : undefined);
  return NextResponse.json({ ok: true });
}

// PATCH /api/me/:collection/:id  -> updateDoc on a document the caller owns
export async function PATCH(req: NextRequest, ctx: Ctx) {
  const r = await resolve(ctx);
  if ('error' in r) return r.error;
  if (r.cfg.kind !== 'owned' || !r.cfg.canUpdate) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const body = await readJsonBody(req);
  if (!body) return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  if (!(await loadOwned(r))) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const data = decodeClientValue(body) as Record<string, unknown>;
  delete data[r.cfg.ownerField];
  delete data.id;
  if (Object.keys(data).length === 0) return NextResponse.json({ ok: true });
  await updateDoc(r.ref, data);
  return NextResponse.json({ ok: true });
}

// DELETE /api/me/:collection/:id
export async function DELETE(_req: NextRequest, ctx: Ctx) {
  const r = await resolve(ctx);
  if ('error' in r) return r.error;
  // On a preview only the test account may delete, so real saved data stays.
  if (isPreviewDeployment() && !isTestAccount(await currentUser())) {
    return blockedOnPreview('Deleting saved data')!;
  }
  if (r.cfg.kind !== 'owned' || !r.cfg.canDelete) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  if (!(await loadOwned(r))) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  await deleteDoc(r.ref);
  return NextResponse.json({ ok: true });
}

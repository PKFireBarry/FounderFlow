import { NextRequest, NextResponse } from 'next/server';
import { db, collection, getDocs, query, orderBy, limit, adminDb } from '@/lib/firebase/server';
import { redactContactInfo } from '@/lib/contact-reveal';

// Public homepage feed: the newest entries with contact details redacted
// (same sentinels as GET /api/opportunities for signed-out visitors), plus the
// total entry count. Replaces the homepage's direct Firestore reads.
export async function GET(req: NextRequest) {
  try {
    const requested = Number(req.nextUrl.searchParams.get('limit') ?? '30');
    const n = Number.isFinite(requested) ? Math.min(Math.max(Math.trunc(requested), 1), 30) : 30;

    const [snap, countSnap] = await Promise.all([
      getDocs(query(collection(db, 'entry'), orderBy('published', 'desc'), limit(n))),
      adminDb().collection('entry').count().get(),
    ]);

    const entries = snap.docs.map((d) => redactContactInfo({ id: d.id, ...d.data() }));
    return NextResponse.json(
      { entries, totalCount: countSnap.data().count },
      { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } }
    );
  } catch (error) {
    console.error('❌ Error fetching latest founders:', error);
    return NextResponse.json({ error: 'Failed to load entries' }, { status: 500 });
  }
}

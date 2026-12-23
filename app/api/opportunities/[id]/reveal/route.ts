import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase/server';
import {
  isPaidUser,
  checkAndConsumeAnonReveal,
  getClientIp,
  hashForQuota,
  maskEmail,
  hasLinkedInProfile,
  ANON_COOKIE_NAME,
} from '@/lib/contact-reveal';

// Firestore document ids are 20-char alphanumerics; reject anything else
// before it reaches the database.
const ENTRY_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

// Reveals the real email/linkedinurl for a single entry, if the caller is
// entitled to it:
//   - paid subscribers: always
//   - signed-in, unpaid: never (403 upgrade_required), matching the paywall
//   - anonymous: 3 free *previews* per rolling 24h, counted against BOTH the
//     ff_anon_id cookie (issued by GET /api/opportunities) and the caller's
//     IP. A preview is the email's domain with the name masked and whether a
//     LinkedIn profile exists; the real values never leave the server for a
//     signed-out caller. A request with no cookie is refused.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ENTRY_ID_RE.test(id)) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }

  try {
    const { userId } = await auth();
    const ip = getClientIp(req.headers);
    const ipHash = ip ? hashForQuota(ip) : null;

    if (userId) {
      const paid = await isPaidUser(userId);
      if (!paid) {
        return NextResponse.json({ error: 'upgrade_required' }, { status: 403 });
      }
    } else {
      const anonId = req.cookies.get(ANON_COOKIE_NAME)?.value;
      if (!anonId || !ipHash) {
        console.warn('[reveal] refused anonymous reveal without cookie or IP', { entryId: id, ipHash });
        return NextResponse.json({ error: 'sign_in_required' }, { status: 401 });
      }

      const { allowed } = await checkAndConsumeAnonReveal(
        [`cookie_${hashForQuota(anonId)}`, `ip_${ipHash}`],
        id
      );
      if (!allowed) {
        console.warn('[reveal] anonymous quota exceeded', { entryId: id, ipHash });
        return NextResponse.json({ error: 'quota_exceeded' }, { status: 403 });
      }
    }

    const entryDoc = await getDoc(doc(db, 'entry', id));
    if (!entryDoc.exists()) {
      return NextResponse.json({ error: 'not_found' }, { status: 404 });
    }

    // One log line per successful reveal so bulk harvesting shows up in the
    // Vercel logs (search for "[reveal] ok").
    console.info('[reveal] ok', { entryId: id, userId: userId ?? null, ipHash });

    const data = entryDoc.data();
    if (!userId) {
      return NextResponse.json({
        partial: true,
        email: maskEmail(data.email),
        hasLinkedIn: hasLinkedInProfile(data.linkedinurl),
      });
    }
    return NextResponse.json({ email: data.email ?? null, linkedinurl: data.linkedinurl ?? null, url: data.url ?? null });
  } catch (error) {
    console.error('❌ Error revealing contact info:', error);
    return NextResponse.json({ error: 'internal_error' }, { status: 500 });
  }
}

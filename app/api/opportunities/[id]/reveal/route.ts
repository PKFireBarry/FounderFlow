import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { db, doc, getDoc, adminDb } from '@/lib/firebase/server';
import { chooseLinks } from '@/lib/entry-links';
import { fillLockedFields, hasLockedField } from '@/lib/contact-sentinels';
import {
  checkAndConsumeAnonReveal,
  consumeUserReveal,
  isPaidUser,
  getClientIp,
  hashForQuota,
  maskEmail,
  hasLinkedInProfile,
  ANON_COOKIE_NAME,
  type RevealQuota,
} from '@/lib/contact-reveal';

// Firestore document ids are 20-char alphanumerics; reject anything else
// before it reaches the database.
const ENTRY_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

// A free account's saved copy of a contact (saved while it was still locked,
// so it holds placeholders) gets the real details once they reveal it. Only the
// placeholders are replaced; the rest of the copy is left as it was saved.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function unlockSavedCopies(userId: string, entryId: string, data: Record<string, any>) {
  try {
    const snap = await adminDb()
      .collection('saved_jobs')
      .where('userId', '==', userId)
      .where('jobId', '==', entryId)
      .get();
    await Promise.all(
      snap.docs.filter((d) => hasLockedField(d.data())).map((d) => {
        const saved = d.data();
        const filled = fillLockedFields(saved, data, chooseLinks(data));
        const changed = Object.keys(saved).filter((key) => filled[key] !== saved[key]);
        return d.ref.update(Object.fromEntries(changed.map((key) => [key, filled[key] ?? null])));
      })
    );
  } catch (error) {
    console.error('[reveal] could not update saved copy', { entryId, error });
  }
}

// Reveals the real email/linkedinurl for a single entry, if the caller is
// entitled to it:
//   - paid (Pro or trial): always
//   - free signed-in account: 3 full reveals per rolling 24 hours, counted
//     per account on the server. Each revealed contact stays unlocked for
//     that account permanently, and re-revealing it is free.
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

    let anonId: string | undefined;
    if (!userId) {
      anonId = req.cookies.get(ANON_COOKIE_NAME)?.value;
      if (!anonId || !ipHash) {
        console.warn('[reveal] refused anonymous reveal without cookie or IP', { entryId: id, ipHash });
        return NextResponse.json({ error: 'sign_in_required' }, { status: 401 });
      }
    }

    // Look the entry up first so a bad id never uses up a reveal.
    const entryDoc = await getDoc(doc(db, 'entry', id));
    if (!entryDoc.exists()) {
      return NextResponse.json({ error: 'not_found' }, { status: 404 });
    }
    const data = entryDoc.data();
    // Some listings keep the LinkedIn link or email in another field, so answer
    // with the same resolved values the cards look for.
    const links = chooseLinks(data);
    const email = links.emailHref?.replace(/^mailto:/i, '') ?? null;

    let quota: RevealQuota | null = null;
    if (userId) {
      if (!(await isPaidUser(userId))) {
        const result = await consumeUserReveal(userId, id);
        if (!result.allowed) {
          console.warn('[reveal] free account quota exceeded', { entryId: id, userId });
          return NextResponse.json({ error: 'quota_exceeded', quota: result.quota }, { status: 403 });
        }
        quota = result.quota;
      }
    } else {
      const { allowed } = await checkAndConsumeAnonReveal(
        [`cookie_${hashForQuota(anonId!)}`, `ip_${ipHash}`],
        id
      );
      if (!allowed) {
        console.warn('[reveal] anonymous quota exceeded', { entryId: id, ipHash });
        return NextResponse.json({ error: 'quota_exceeded' }, { status: 403 });
      }
    }

    // One log line per successful reveal so bulk harvesting shows up in the
    // Vercel logs (search for "[reveal] ok").
    console.info('[reveal] ok', { entryId: id, userId: userId ?? null, ipHash, free: quota !== null });

    if (!userId) {
      return NextResponse.json({
        partial: true,
        email: maskEmail(email),
        hasLinkedIn: hasLinkedInProfile(links.linkedinUrl),
      });
    }

    if (quota) {
      await unlockSavedCopies(userId, id, data);
    }
    return NextResponse.json({
      email,
      linkedinurl: links.linkedinUrl,
      url: data.url ?? null,
      ...(quota ? { quota } : {}),
    });
  } catch (error) {
    console.error('❌ Error revealing contact info:', error);
    return NextResponse.json({ error: 'internal_error' }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { db, collection, getDocs, query, orderBy } from '@/lib/firebase/server';
import { randomUUID } from 'crypto';
import { ANON_COOKIE_NAME, redactContactInfo, getContactAccess, canSeeContact } from '@/lib/contact-reveal';

export async function GET(req: NextRequest) {
  try {
    const { userId } = await auth();
    // Paid (Pro or trial) accounts see every contact. Free accounts see the
    // contacts they've revealed; everyone else gets placeholders. Company
    // sites and apply links are never redacted.
    const access = await getContactAccess(userId ?? null);

    const entryQuery = query(collection(db, 'entry'), orderBy('published', 'desc'));
    const snap = await getDocs(entryQuery);

    const entries = snap.docs.map((d) => {
      const createdMs = d.createTime ? d.createTime.toMillis() : undefined;
      const updatedMs = d.updateTime ? d.updateTime.toMillis() : undefined;

      const raw = { id: d.id, __createdAtMillis: createdMs, __updatedAtMillis: updatedMs, ...d.data() };
      return canSeeContact(access, d.id) ? raw : redactContactInfo(raw);
    });

    const res = NextResponse.json({ entries, ...(access.quota ? { revealQuota: access.quota } : {}) });
    // The body depends on who is asking; never let a shared cache keep it.
    res.headers.set('Cache-Control', 'private, no-store');

    // Ensure anonymous visitors have a stable id for the reveal-quota
    // endpoint before they've clicked anything.
    if (!userId && !req.cookies.get(ANON_COOKIE_NAME)) {
      res.cookies.set(ANON_COOKIE_NAME, randomUUID(), {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        maxAge: 60 * 60 * 24 * 365,
        path: '/',
      });
    }

    return res;
  } catch (error) {
    console.error('❌ Error fetching opportunities:', error);
    return NextResponse.json({ error: 'Failed to load entries' }, { status: 500 });
  }
}

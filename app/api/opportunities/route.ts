import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { db, collection, getDocs, query, orderBy } from '@/lib/firebase/server';
import { randomUUID } from 'crypto';
import { ANON_COOKIE_NAME, redactContactInfo } from '@/lib/contact-reveal';

export async function GET(req: NextRequest) {
  try {
    const { userId } = await auth();
    // Any signed-in account sees full contacts; only signed-out visitors get
    // the redacted list. (Paid plans unlock the AI tools, not the directory.)
    const canSeeContacts = !!userId;

    const entryQuery = query(collection(db, 'entry'), orderBy('published', 'desc'));
    const snap = await getDocs(entryQuery);

    const entries = snap.docs.map((d) => {
      const createdMs = d.createTime ? d.createTime.toMillis() : undefined;
      const updatedMs = d.updateTime ? d.updateTime.toMillis() : undefined;

      const raw = { id: d.id, __createdAtMillis: createdMs, __updatedAtMillis: updatedMs, ...d.data() };
      return canSeeContacts ? raw : redactContactInfo(raw);
    });

    const res = NextResponse.json({ entries });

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

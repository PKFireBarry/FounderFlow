import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { db, collection, getDocs, query, orderBy } from '@/lib/firebase/server';
import { randomUUID } from 'crypto';
import { ANON_COOKIE_NAME, redactContactInfo, getContactAccess, canSeeContact } from '@/lib/contact-reveal';

// Reading every listing from Firestore on each visit is what made the directory
// slow to appear. Keep the raw rows for a few minutes per server instance;
// redaction still happens on every request, for the person asking.
type Row = { id: string; [key: string]: unknown };
const ROWS_TTL_MS = 5 * 60 * 1000;
let rowsMemo: { rows: Row[]; fetchedAt: number } | null = null;
let rowsInflight: Promise<Row[]> | null = null;

const toMs = (value: unknown): number => {
  const t = value as { toMillis?: () => number } | string | undefined;
  if (typeof t === 'string') return Date.parse(t) || 0;
  return t?.toMillis?.() ?? 0;
};

async function readRows(): Promise<Row[]> {
  const snap = await getDocs(query(collection(db, 'entry'), orderBy('published', 'desc')));
  const rows: Row[] = snap.docs.map((d) => {
    const createdMs = d.createTime ? d.createTime.toMillis() : undefined;
    const updatedMs = d.updateTime ? d.updateTime.toMillis() : undefined;
    return { id: d.id, __createdAtMillis: createdMs, __updatedAtMillis: updatedMs, ...d.data() };
  });
  // Newest first by real date: `published` holds both timestamps and strings.
  const when = (r: Row) => toMs(r.published) || Number(r.__createdAtMillis ?? 0);
  return rows.sort((a, b) => when(b) - when(a));
}

async function getRows(): Promise<Row[]> {
  if (rowsMemo && Date.now() - rowsMemo.fetchedAt <= ROWS_TTL_MS) return rowsMemo.rows;
  rowsInflight ??= readRows()
    .then((rows) => {
      rowsMemo = { rows, fetchedAt: Date.now() };
      return rows;
    })
    .finally(() => {
      rowsInflight = null;
    });
  return rowsInflight;
}

export async function GET(req: NextRequest) {
  try {
    const { userId } = await auth();
    // Paid (Pro or trial) accounts see every contact. Free accounts see the
    // contacts they've revealed; everyone else gets placeholders. Company
    // sites and apply links are never redacted.
    const access = await getContactAccess(userId ?? null);

    // ?first=N sends only the newest N, so the page can show something at once.
    const first = Math.min(Math.max(Math.trunc(Number(req.nextUrl.searchParams.get('first'))) || 0, 0), 200);
    const rows = await getRows();

    const entries = (first ? rows.slice(0, first) : rows).map((raw) =>
      canSeeContact(access, raw.id) ? raw : redactContactInfo(raw)
    );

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

import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { getNewestHiringEntries } from '@/lib/companies';
import { getContactAccess, canSeeContact, EMAIL_SENTINEL, LINKEDIN_SENTINEL } from '@/lib/contact-reveal';

// The three cards in the homepage hero. Paid accounts get real email and
// LinkedIn values, free accounts get them for contacts they've revealed, and
// everyone else gets the same placeholders the directory uses.
export async function GET() {
  try {
    const { userId } = await auth();
    const access = await getContactAccess(userId ?? null);
    const entries = (await getNewestHiringEntries()).map((entry) => {
      const published = new Date(entry.published).toLocaleDateString('en-US', {
        year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC',
      });
      if (canSeeContact(access, entry.id)) return { ...entry, published };
      const hide = (value: string) => (/linkedin\.com|lnkd\.in|mailto:|@/i.test(value) ? '' : value);
      const has = (value: string) => !!value && !/^(n\/?a|unknown|none)$/i.test(value.trim());
      return {
        ...entry,
        published,
        email: has(entry.email) ? EMAIL_SENTINEL : '',
        linkedinurl: has(entry.linkedinurl) ? LINKEDIN_SENTINEL : '',
        company_url: hide(entry.company_url),
        url: hide(entry.url),
        apply_url: hide(entry.apply_url),
      };
    });
    return NextResponse.json({ entries }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('Failed to load newest hiring entries:', error);
    return NextResponse.json({ error: 'Failed to load entries' }, { status: 500 });
  }
}

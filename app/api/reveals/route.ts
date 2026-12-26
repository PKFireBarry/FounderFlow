import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { getContactAccess } from '@/lib/contact-reveal';

// GET /api/reveals -> how many of today's free reveals the signed-in account has
// left. null for Pro and trial accounts, which don't need any. Reading this
// spends nothing: only POST /api/opportunities/:id/reveal does.
export async function GET() {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    const { quota } = await getContactAccess(userId);
    return NextResponse.json({ quota }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('[reveals] could not read the allowance', error);
    return NextResponse.json({ error: 'internal_error' }, { status: 500 });
  }
}

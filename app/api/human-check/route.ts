import { NextResponse, type NextRequest } from 'next/server';
import { BOT_GUARD, PASS_COOKIE } from '@/lib/bot-guard/config';
import { getGuardSecret } from '@/lib/bot-guard/crypto';
import { getClientIp } from '@/lib/bot-guard';
import { createPass, verifyChallenge } from '@/lib/bot-guard/tokens';
import { SlidingWindowCounter } from '@/lib/bot-guard/windows';

// Checks the answer from the human check page and, if it's right, sets the
// pass cookie so the visitor can keep browsing.

const failedChecks = new SlidingWindowCounter([BOT_GUARD.failedCheckLimit], BOT_GUARD.maxTrackedKeys);

export async function POST(req: NextRequest) {
  const secret = await getGuardSecret();
  const ip = getClientIp(req);
  if (!secret || !ip) return NextResponse.json({ ok: true });

  if (failedChecks.check(ip)) {
    return NextResponse.json({ error: 'Too many tries' }, { status: 429, headers: { 'Retry-After': '600' } });
  }

  let body: { challenge?: unknown; solution?: unknown };
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const result = await verifyChallenge(secret, String(body.challenge ?? ''), String(body.solution ?? ''), ip);
  if (!result.ok) {
    failedChecks.hit(ip);
    console.warn(`[bot-guard] check-failed reason=${result.reason} ip=${ip}`);
    return NextResponse.json({ error: 'Check failed' }, { status: 400 });
  }

  const pass = await createPass(secret, req.headers.get('user-agent') ?? '');
  const response = NextResponse.json({ ok: true });
  response.cookies.set(PASS_COOKIE, pass, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: Math.floor(BOT_GUARD.passTtlMs / 1000),
  });
  return response;
}

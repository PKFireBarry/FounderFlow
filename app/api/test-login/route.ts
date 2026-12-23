import { NextRequest, NextResponse } from 'next/server';
import { clerkClient } from '@clerk/nextjs/server';
import { isAdminEmail, safeEqual } from '@/lib/admin-auth';
import { db, doc, getDoc, setDoc, deleteDoc } from '@/lib/firebase/server';
import { TEST_ACCOUNT_EMAIL, TEST_ACCOUNT_EXTERNAL_ID, isTestAccount, testLoginSecret } from '@/lib/preview';
import { getClientIp } from '@/lib/bot-guard';
import { SlidingWindowCounter } from '@/lib/bot-guard/windows';

export const dynamic = 'force-dynamic';

const DAY_MS = 24 * 60 * 60 * 1000;

// The secret may be short, so wrong guesses are capped: per address, and in
// total. Counted in memory, so per server instance.
const failedPerIp = new SlidingWindowCounter([{ windowMs: 10 * 60_000, max: 5 }], 10_000);
const failedTotal = new SlidingWindowCounter([{ windowMs: 60 * 60_000, max: 50 }], 1);

// Made-up resume so icebreaker generation can be tried straight away.
const SAMPLE_RESUME =
  'Preview Tester. Full-stack developer (made-up test profile). Three years building web apps with ' +
  'TypeScript, React and Node. Shipped a scheduling tool used by 40 small teams and cut its page ' +
  'load time in half. Looking to join an early-stage startup.';

async function findOrCreateTestUser() {
  const client = await clerkClient();
  const found = await client.users.getUserList({ externalId: [TEST_ACCOUNT_EXTERNAL_ID] });
  const user =
    found.data[0] ??
    (await client.users.createUser({
      externalId: TEST_ACCOUNT_EXTERNAL_ID,
      emailAddress: [TEST_ACCOUNT_EMAIL],
      firstName: 'Preview',
      lastName: 'Tester',
      skipPasswordRequirement: true,
      privateMetadata: { testAccount: true },
    }));

  // Never hand out a sign-in for a real person or an admin.
  if (!isTestAccount(user) || user.emailAddresses.some((e) => isAdminEmail(e.emailAddress))) {
    throw new Error('The test account is not safe to sign in to. Check it in the Clerk dashboard.');
  }
  return { client, user };
}

// Puts the test account back in a known state. Only ever touches documents
// keyed by the test account's own id.
async function seedTestData(userId: string, plan: 'free' | 'pro') {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + (plan === 'pro' ? 7 : -1) * DAY_MS);

  await setDoc(doc(db, 'user_subscriptions', userId), {
    status: 'trialing',
    plan: 'trial',
    expiresAt,
    updatedAt: now,
    stripeCustomerId: null,
    stripeSubscriptionId: null,
    onboardingStatus: 'dismissed',
    testAccount: true,
  });

  // Gives the free plan its three contact reveals again.
  await deleteDoc(doc(db, 'user_reveals', userId));

  const profileRef = doc(db, 'user_profiles', userId);
  const profile = await getDoc(profileRef);
  if (!profile.exists() || String(profile.data().resumeText ?? '').length < 50) {
    await setDoc(
      profileRef,
      { userId, resumeText: SAMPLE_RESUME, goals: 'Trying out FounderFlow.', updatedAt: now, testAccount: true },
      { merge: true }
    );
  }
}

// POST /api/test-login  { key, plan }  -> a one-time Clerk sign-in ticket for
// the test account. Exists only on preview deployments with TEST_LOGIN_SECRET
// set; everywhere else it answers 404.
export async function POST(req: NextRequest) {
  const secret = testLoginSecret();
  if (!secret) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  const body = await req.json().catch(() => null);
  const key = typeof body?.key === 'string' ? body.key.trim() : null;
  const ip = getClientIp(req) ?? 'unknown';
  if (failedPerIp.check(ip) || failedTotal.check('all')) {
    return NextResponse.json({ error: 'Too many wrong tries. Wait a while.' }, { status: 429 });
  }
  if (!safeEqual(key, secret)) {
    failedPerIp.hit(ip);
    failedTotal.hit('all');
    return NextResponse.json({ error: 'Wrong secret.' }, { status: 401 });
  }
  const plan = body?.plan === 'pro' ? 'pro' : 'free';

  try {
    const { client, user } = await findOrCreateTestUser();
    await seedTestData(user.id, plan);
    const ticket = await client.signInTokens.createSignInToken({ userId: user.id, expiresInSeconds: 60 });
    return NextResponse.json({ ticket: ticket.token }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[test-login] failed', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: `Test login failed: ${message}` }, { status: 500 });
  }
}

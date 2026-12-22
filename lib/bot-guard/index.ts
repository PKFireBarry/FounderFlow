import { NextResponse, type NextRequest } from 'next/server';
import { BOT_GUARD, EXEMPT_PATHS, PASS_COOKIE } from './config';
import { getGuardSecret } from './crypto';
import { classifyUserAgent, verifyCrawler } from './crawlers';
import { renderChallengePage } from './challenge-page';
import { createChallenge, verifyPass } from './tokens';
import { SlidingWindowCounter } from './windows';

const hardCounter = new SlidingWindowCounter([BOT_GUARD.hardPageLimit], BOT_GUARD.maxTrackedKeys);
const anonymousCounter = new SlidingWindowCounter(BOT_GUARD.anonymousPageLimits, BOT_GUARD.maxTrackedKeys);
const anonymousFetchCounter = new SlidingWindowCounter(BOT_GUARD.anonymousFetchLimits, BOT_GUARD.maxTrackedKeys);
const subnetCounter = new SlidingWindowCounter(BOT_GUARD.subnetPageLimits, BOT_GUARD.maxTrackedKeys);
const verifiedCounter = new SlidingWindowCounter(BOT_GUARD.verifiedPageLimits, BOT_GUARD.maxTrackedKeys);
const aiSearchCounter = new SlidingWindowCounter(
  [{ windowMs: 60 * 60_000, max: BOT_GUARD.aiSearchBotHourlyLimit }],
  1_000,
);
const apiCounter = new SlidingWindowCounter(BOT_GUARD.apiLimits, BOT_GUARD.maxTrackedKeys);

// Log each visitor's block at most once a minute so logs stay small.
const lastLogged = new Map<string, number>();
function logBlock(action: string, reason: string, ip: string, req: NextRequest) {
  const key = `${action}|${ip}`;
  const now = Date.now();
  if ((lastLogged.get(key) ?? 0) > now - 60_000) return;
  if (lastLogged.size > 10_000) lastLogged.clear();
  lastLogged.set(key, now);
  const ua = (req.headers.get('user-agent') ?? '').slice(0, 120);
  console.warn(`[bot-guard] ${action} reason=${reason} ip=${ip} path=${req.nextUrl.pathname} ua="${ua}"`);
}

export function getClientIp(req: NextRequest): string | null {
  const real = req.headers.get('x-real-ip');
  if (real) return real.trim();
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return null;
}

export function subnetOf(ip: string): string {
  if (ip.includes(':')) {
    const groups = ip.split(':');
    return `${groups.slice(0, 4).join(':')}::/64`;
  }
  const octets = ip.split('.');
  return octets.length === 4 ? `${octets[0]}.${octets[1]}.${octets[2]}.0/24` : ip;
}

// Next.js removes its own router headers before the proxy runs, so the
// browser's Sec-Fetch-Dest header is how a full page load ("document") is
// told apart from the in-app fetches Next makes for client-side navigation
// and link prefetching ("empty"). Clients that send no such header (curl,
// most scrapers) are treated as full page loads.
function isInAppFetch(req: NextRequest): boolean {
  const dest = req.headers.get('sec-fetch-dest');
  return dest !== null && dest !== 'document' && dest !== 'iframe';
}

function tooManyRequests(retryAfterSeconds: number, json: boolean): Response {
  const headers = {
    'Retry-After': String(retryAfterSeconds),
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex',
  };
  if (json) {
    return NextResponse.json({ error: 'Too many requests. Please slow down.' }, { status: 429, headers });
  }
  return new NextResponse('Too many requests. Please slow down and try again in a minute.', {
    status: 429,
    headers: { ...headers, 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

async function challengeResponse(secret: string, ip: string, req: NextRequest): Promise<Response> {
  // In-app fetches get a bare 429; Next.js then falls back to a full page
  // load, which shows the check.
  if (isInAppFetch(req)) return new NextResponse(null, { status: 429, headers: { 'Cache-Control': 'no-store' } });
  const challenge = await createChallenge(secret, ip);
  return new NextResponse(renderChallengePage(challenge), {
    status: 429,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
      'Retry-After': '60',
    },
  });
}

type GuardOptions = { signedInUserId?: string | null };

/**
 * Returns a response that stops the request (human check, 429 or 403), or
 * null to let it through. Never throws: any unexpected error lets the
 * request through so a guard bug can't take the site down.
 */
export async function botGuard(req: NextRequest, options: GuardOptions = {}): Promise<Response | null> {
  try {
    return await runGuard(req, options);
  } catch (error) {
    console.error('[bot-guard] error, letting request through', error);
    return null;
  }
}

async function runGuard(req: NextRequest, { signedInUserId }: GuardOptions): Promise<Response | null> {
  if (process.env.BOT_GUARD_DISABLED === '1') return null;

  const path = req.nextUrl.pathname;
  if (EXEMPT_PATHS.some(p => path === p || path.startsWith(`${p}/`))) return null;

  const secret = await getGuardSecret();
  if (!secret) return null;
  const ip = getClientIp(req);
  if (!ip) return null;

  const isApi = path === '/api' || path.startsWith('/api/') || path.startsWith('/trpc');
  const isPageLoad = !isApi && (req.method === 'GET' || req.method === 'HEAD');
  const inAppFetch = isInAppFetch(req);
  const weight = inAppFetch ? BOT_GUARD.fetchWeight : 1;
  const userAgent = req.headers.get('user-agent') ?? '';

  // 1. Crawlers that say who they are.
  const crawler = classifyUserAgent(userAgent);
  if (crawler.kind === 'search-claim') {
    const verification = await verifyCrawler(ip, crawler);
    if (verification === 'verified') return null;
    // Claims to be Google or Bing but provably isn't: a scraper in disguise.
    // ('unknown' falls through to the normal limits below.)
    if (verification === 'fake' && isPageLoad) {
      logBlock('challenge', `fake-${crawler.name}`, ip, req);
      return challengeResponse(secret, ip, req);
    }
  } else if (crawler.kind === 'ai-training') {
    // AI training crawlers get nothing. robots.txt is exempt above, so they
    // can still read that they're not welcome.
    logBlock('deny', `ai-training-${crawler.name}`, ip, req);
    return new NextResponse('Crawling this site for AI training is not allowed. See /robots.txt.', {
      status: 403,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  } else if (crawler.kind === 'ai-search') {
    // Allowed, but on a budget per bot. Anyone can claim to be one of these,
    // which is fine: the claim earns no extra access, and the per-address
    // limits below still apply.
    if (aiSearchCounter.hit(crawler.name, weight)) {
      logBlock('deny', `ai-search-budget-${crawler.name}`, ip, req);
      return tooManyRequests(3600, isApi);
    }
  }

  // 2. Hard ceiling for everyone, signed in or not.
  if (hardCounter.hit(ip, weight)) {
    logBlock('deny', 'hard-limit', ip, req);
    return tooManyRequests(60, isApi);
  }

  // Signed-in members have an account, so only the hard ceiling applies.
  if (signedInUserId) return null;

  // 3. Public API routes: JSON 429 past the limit, never a check page.
  if (isApi) {
    if (apiCounter.hit(ip)) {
      logBlock('deny', 'api-limit', ip, req);
      return tooManyRequests(60, true);
    }
    return null;
  }

  if (!isPageLoad) return null;

  // 4. Visitors who already passed the check: count per pass.
  const passId = await verifyPass(secret, req.cookies.get(PASS_COOKIE)?.value, userAgent);
  if (passId) {
    if (verifiedCounter.hit(passId, weight)) {
      logBlock('deny', 'verified-limit', ip, req);
      return tooManyRequests(60, false);
    }
    return null;
  }

  // 5. Everyone else: speed and volume per address and per network block.
  const overAddress = inAppFetch ? anonymousFetchCounter.hit(ip) : anonymousCounter.hit(ip);
  const overSubnet = subnetCounter.hit(subnetOf(ip), weight);
  if (overAddress || overSubnet) {
    logBlock('challenge', overAddress ? `ip-${overAddress.max}/${overAddress.windowMs / 1000}s` : 'subnet', ip, req);
    return challengeResponse(secret, ip, req);
  }
  return null;
}

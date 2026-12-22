import { promises as dns } from 'node:dns';
import { AI_SEARCH_BOTS, AI_TRAINING_CRAWLERS } from './config';

// Search engines we let through without limits, but only after proving the
// request really comes from them: a reverse DNS lookup of the IP must end in
// one of their domains, and that hostname must resolve back to the same IP.
// Anyone can put "Googlebot" in a user agent, so the user agent alone is
// never trusted.
// Google and Bing also publish their crawler address ranges, which are
// checked first because a web request is more dependable than DNS.
const GOOGLE_RANGES = 'https://developers.google.com/static/search/apis/ipranges/googlebot.json';
const BING_RANGES = 'https://www.bing.com/toolbox/bingbot.json';

const SEARCH_ENGINES: Array<{ name: string; uaToken: string; domains: string[]; rangesUrl?: string }> = [
  { name: 'googlebot', uaToken: 'googlebot', domains: ['.googlebot.com', '.google.com'], rangesUrl: GOOGLE_RANGES },
  { name: 'google-inspection', uaToken: 'google-inspectiontool', domains: ['.googlebot.com', '.google.com'], rangesUrl: GOOGLE_RANGES },
  { name: 'bingbot', uaToken: 'bingbot', domains: ['.search.msn.com'], rangesUrl: BING_RANGES },
  { name: 'duckduckbot', uaToken: 'duckduckbot', domains: ['.duckduckgo.com'] },
  { name: 'applebot', uaToken: 'applebot', domains: ['.applebot.apple.com'] },
];

// Link preview fetchers make one request per shared link, so they're allowed.
const LINK_PREVIEW_TOKENS = ['facebookexternalhit', 'linkedinbot', 'twitterbot', 'slackbot', 'discordbot', 'whatsapp'];

export type CrawlerKind =
  | { kind: 'search-claim'; name: string; domains: string[]; rangesUrl?: string }
  | { kind: 'link-preview' }
  | { kind: 'ai-training'; name: string }
  | { kind: 'ai-search'; name: string }
  | { kind: 'none' };

export function classifyUserAgent(userAgent: string): CrawlerKind {
  const ua = userAgent.toLowerCase();
  for (const engine of SEARCH_ENGINES) {
    if (ua.includes(engine.uaToken)) {
      return { kind: 'search-claim', name: engine.name, domains: engine.domains, rangesUrl: engine.rangesUrl };
    }
  }
  if (LINK_PREVIEW_TOKENS.some(token => ua.includes(token))) return { kind: 'link-preview' };
  const training = AI_TRAINING_CRAWLERS.find(token => ua.includes(token));
  if (training) return { kind: 'ai-training', name: training };
  const search = AI_SEARCH_BOTS.find(token => ua.includes(token));
  if (search) return { kind: 'ai-search', name: search };
  return { kind: 'none' };
}

// ---- Address range lists -------------------------------------------------

type Range = { v6: boolean; base: bigint; bits: number };

function ipToBigInt(ip: string): { v6: boolean; value: bigint } | null {
  if (ip.includes(':')) {
    const [head, tail = ''] = ip.split('::');
    const headParts = head ? head.split(':') : [];
    const tailParts = ip.includes('::') ? (tail ? tail.split(':') : []) : [];
    const parts = ip.includes('::')
      ? [...headParts, ...Array(8 - headParts.length - tailParts.length).fill('0'), ...tailParts]
      : headParts;
    if (parts.length !== 8) return null;
    let value = BigInt(0);
    for (const part of parts) value = (value << BigInt(16)) + BigInt(parseInt(part || '0', 16));
    return { v6: true, value };
  }
  const octets = ip.split('.').map(Number);
  if (octets.length !== 4 || octets.some(o => !Number.isInteger(o) || o < 0 || o > 255)) return null;
  return { v6: false, value: octets.reduce((acc, o) => (acc << BigInt(8)) + BigInt(o), BigInt(0)) };
}

export function parseRanges(json: unknown): Range[] {
  const prefixes = (json as { prefixes?: Array<{ ipv4Prefix?: string; ipv6Prefix?: string }> })?.prefixes ?? [];
  const ranges: Range[] = [];
  for (const prefix of prefixes) {
    const cidr = prefix.ipv4Prefix ?? prefix.ipv6Prefix;
    if (!cidr) continue;
    const [addr, bitsRaw] = cidr.split('/');
    const parsed = ipToBigInt(addr);
    if (!parsed) continue;
    ranges.push({ v6: parsed.v6, base: parsed.value, bits: Number(bitsRaw) });
  }
  return ranges;
}

export function ipInRanges(ip: string, ranges: Range[]): boolean {
  const parsed = ipToBigInt(ip);
  if (!parsed) return false;
  const width = parsed.v6 ? 128 : 32;
  for (const range of ranges) {
    if (range.v6 !== parsed.v6) continue;
    const shift = BigInt(width - range.bits);
    if (parsed.value >> shift === range.base >> shift) return true;
  }
  return false;
}

const rangeCache = new Map<string, { ranges: Range[] | null; expires: number }>();

async function getRanges(url: string, now: number): Promise<Range[] | null> {
  const cached = rangeCache.get(url);
  if (cached && cached.expires > now) return cached.ranges;
  let ranges: Range[] | null = null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
    if (res.ok) ranges = parseRanges(await res.json());
  } catch {
    ranges = null;
  }
  // Keep a good list for a day; retry a failed fetch after five minutes.
  rangeCache.set(url, { ranges, expires: now + (ranges ? 24 * 60 : 5) * 60_000 });
  return ranges;
}

// ---- Reverse DNS ----------------------------------------------------------

export type Verification = 'verified' | 'fake' | 'unknown';

type CacheEntry = { result: Verification; expires: number };
const verifyCache = new Map<string, CacheEntry>();
const VERIFY_TTL_MS = 6 * 60 * 60_000;
const DNS_TIMEOUT_MS = 1500;

function withTimeout<T>(promise: Promise<T>): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error('dns timeout')), DNS_TIMEOUT_MS)),
  ]);
}

async function reverseDnsCheck(ip: string, domains: string[]): Promise<Verification> {
  let hostnames: string[];
  try {
    hostnames = await withTimeout(dns.reverse(ip));
  } catch {
    // A missing record looks the same as resolver trouble, so we can't tell.
    // Never punish a real search engine because DNS had a bad moment.
    return 'unknown';
  }
  for (const hostname of hostnames) {
    const host = hostname.toLowerCase().replace(/\.$/, '');
    if (!domains.some(domain => host.endsWith(domain))) continue;
    try {
      const forward = await withTimeout(ip.includes(':') ? dns.resolve6(host) : dns.resolve4(host));
      if (forward.includes(ip)) return 'verified';
    } catch {
      return 'unknown';
    }
  }
  return 'fake';
}

/**
 * Confirms a visitor that claims to be a search engine really is one.
 * 'unknown' means neither the published list nor DNS could answer, and the
 * caller should neither trust nor punish the visitor.
 */
export async function verifyCrawler(
  ip: string,
  claim: { domains: string[]; rangesUrl?: string },
  now = Date.now(),
): Promise<Verification> {
  const cacheKey = `${ip}|${claim.domains.join(',')}`;
  const cached = verifyCache.get(cacheKey);
  if (cached && cached.expires > now) return cached.result;

  let result: Verification = 'unknown';
  if (claim.rangesUrl) {
    const ranges = await getRanges(claim.rangesUrl, now);
    if (ranges && ipInRanges(ip, ranges)) result = 'verified';
  }
  if (result !== 'verified') {
    const dnsResult = await reverseDnsCheck(ip, claim.domains);
    result = dnsResult;
  }

  if (verifyCache.size > 10_000) verifyCache.clear();
  // Don't cache "unknown" for long, so a passing DNS hiccup clears quickly.
  verifyCache.set(cacheKey, { result, expires: now + (result === 'unknown' ? 5 * 60_000 : VERIFY_TTL_MS) });
  return result;
}

// Bot guard settings. All limits count requests per visitor inside a sliding
// time window. A "page" is a full HTML page load. In-app fetches (Next.js
// client-side navigation and link prefetching) have their own, looser
// limits because the browser fires them automatically while a person scrolls.

export const BOT_GUARD = {
  // Visitors who have NOT passed the human check yet, counted per IP address.
  // Going over any of these shows the human check page.
  anonymousPageLimits: [
    { windowMs: 10_000, max: 20 }, // 20 pages in 10 seconds
    { windowMs: 60_000, max: 45 }, // 45 pages in a minute
    { windowMs: 60 * 60_000, max: 300 }, // 300 pages in an hour
  ],

  // In-app fetches from visitors who haven't passed the check, per IP.
  // Going over returns a bare 429; the next click then becomes a full page
  // load, which is held to the stricter limits above.
  anonymousFetchLimits: [
    { windowMs: 10_000, max: 120 },
    { windowMs: 60_000, max: 400 },
    { windowMs: 60 * 60_000, max: 3000 },
  ],

  // Same idea, but for a whole network block (/24 for IPv4, /64 for IPv6),
  // to catch scrapers that rotate through neighbouring addresses.
  subnetPageLimits: [{ windowMs: 60 * 60_000, max: 1500 }],

  // Visitors who passed the check, counted per pass (cookie). Going over
  // these gets a hard 429 "slow down", which stops one solved check being
  // shared across a fleet of bots.
  verifiedPageLimits: [
    { windowMs: 60_000, max: 200 },
    { windowMs: 60 * 60_000, max: 3000 },
  ],

  // Anyone, per IP: past this rate the request is refused outright with a
  // 429 and a Retry-After, no check offered.
  hardPageLimit: { windowMs: 60_000, max: 150 },

  // Public API routes, per IP. Going over returns a JSON 429.
  apiLimits: [
    { windowMs: 60_000, max: 60 },
    { windowMs: 60 * 60_000, max: 600 },
  ],

  // Failed answers to the human check, per IP.
  failedCheckLimit: { windowMs: 10 * 60_000, max: 10 },

  // How much an in-app fetch counts toward the shared limits (network block,
  // passed-check visitors and the hard ceiling) compared with a page load.
  fetchWeight: 0.25,

  // How long a passed check lasts.
  passTtlMs: 24 * 60 * 60_000,
  // How long a visitor has to solve a check once it's shown.
  challengeTtlMs: 10 * 60_000,
  // Proof-of-work difficulty in leading zero bits. 16 bits is about 65k
  // hashes, roughly one to three seconds in a phone browser.
  powDifficulty: 16,

  // What to do with AI crawlers that identify themselves honestly
  // (Meta, OpenAI, Anthropic, Perplexity and similar).
  // 'limit': treat them like any visitor (they hit the human check once
  //          they go fast, and can't pass it).
  // 'block': refuse them with a 403 on every page.
  // 'allow': let them through without limits.
  aiCrawlerPolicy: 'limit' as 'limit' | 'block' | 'allow',

  // Upper bound on tracked visitors per server instance, so memory stays small.
  maxTrackedKeys: 50_000,
} as const;

export const PASS_COOKIE = 'ff_human';

// Paths the guard never counts or blocks.
export const EXEMPT_PATHS = [
  '/robots.txt',
  '/sitemap.xml',
  '/opengraph-image',
  '/favicon.ico',
  '/favicon.png',
  '/api/human-check',
  '/api/stripe/webhooks',
];

export const AI_CRAWLER_TOKENS = [
  'meta-externalagent',
  'meta-webindexer',
  'gptbot',
  'oai-searchbot',
  'chatgpt-user',
  'claudebot',
  'claude-searchbot',
  'perplexitybot',
  'amazonbot',
  'bytespider',
  'ccbot',
  'shapbot',
  'exabot',
  'exasearchbot',
];

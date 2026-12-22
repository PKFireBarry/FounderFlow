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

  // AI search bots and user-triggered AI fetchers (listed below) are let in
  // on public pages, still under the per-address limits, plus this budget
  // per bot per hour. Past it they get a 429 with Retry-After, which these
  // crawlers treat as "come back later".
  aiSearchBotHourlyLimit: 600,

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

// Lower-case user-agent tokens, checked against each vendor's own crawler
// documentation on 2026-12-22.
//
// AI training crawlers: refused with a 403 on every page, and told to stay
// away in public/robots.txt.
export const AI_TRAINING_CRAWLERS = [
  'gptbot', // OpenAI, model training
  'claudebot', // Anthropic, model training
  'meta-externalagent', // Meta, AI model training
  'amazonbot', // Amazon, may be used for AI model training
  'ccbot', // Common Crawl, dataset widely used for model training
  'bytespider', // ByteDance
];

// AI search bots and user-triggered fetchers: these are what get the site
// cited and linked in AI answers, so they're allowed on public pages. They
// get no special pass: the normal speed limits and the hourly budget above
// still apply, and paid data stays behind sign-in for them like anyone.
export const AI_SEARCH_BOTS = [
  'oai-searchbot', // OpenAI, ChatGPT search
  'chatgpt-user', // OpenAI, fetch for a user's question
  'claude-searchbot', // Anthropic, search
  'claude-user', // Anthropic, fetch for a user's question
  'perplexitybot', // Perplexity, search index
  'perplexity-user', // Perplexity, fetch for a user's question
  'meta-webindexer', // Meta, Meta AI search
  'meta-externalfetcher', // Meta, fetch for a user's request
  'amzn-searchbot', // Amazon, Alexa search
  'amzn-user', // Amazon, fetch for a user's question
  'shapbot', // Parallel, search index
  'shap-user', // Parallel, fetch for a user
  'duckassistbot', // DuckDuckGo, AI answers
];

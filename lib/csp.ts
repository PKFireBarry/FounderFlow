// Content-Security-Policy with a fresh nonce per request.
//
// Inline scripts only run if they carry this request's nonce. Next.js adds
// the nonce to its own scripts (it reads it from the request's CSP header set
// in middleware.ts), and ClerkProvider passes it to Clerk's script.
// 'strict-dynamic' lets those trusted scripts load the rest (Clerk, PostHog);
// the host list is only a fallback for browsers without 'strict-dynamic'.
// There is deliberately no 'unsafe-inline' in script-src.
const SCRIPT_HOSTS = [
  'https://*.clerk.accounts.dev',
  'https://clerk.founderflow.space',
  // Clerk's bot check on sign-up (Cloudflare Turnstile and Clerk Protect).
  'https://challenges.cloudflare.com',
  'https://*.protect.clerk.com',
  'https://js.stripe.com',
  'https://us.i.posthog.com',
  'https://us-assets.i.posthog.com',
];

export function buildCsp(nonce: string, isDev = process.env.NODE_ENV !== 'production'): string {
  return [
    "default-src 'self'",
    ["script-src 'self'", `'nonce-${nonce}'`, "'strict-dynamic'", ...SCRIPT_HOSTS, ...(isDev ? ["'unsafe-eval'"] : [])].join(' '),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https: blob:",
    "font-src 'self' data:",
    // The browser no longer talks to Firestore (all reads go through /api), so
    // the Firebase hosts are gone from connect-src.
    "connect-src 'self' https://us.i.posthog.com https://us-assets.i.posthog.com https://api.stripe.com https://clerk.founderflow.space https://*.clerk.accounts.dev https://*.protect.clerk.com:*",
    "frame-src https://js.stripe.com https://clerk.founderflow.space https://*.clerk.accounts.dev https://challenges.cloudflare.com https://*.protect.clerk.com",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ].join('; ');
}

export function generateNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

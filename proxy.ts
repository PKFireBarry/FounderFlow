import { NextResponse } from 'next/server';
import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { buildCsp, generateNonce } from '@/lib/csp';
import { botGuard } from './lib/bot-guard';

const isProtectedRoute = createRouteMatcher([
  '/dashboard(.*)',
  '/admin(.*)',
  '/billing(.*)',
  '/outreach(.*)',
]);

const isApiRoute = createRouteMatcher(['/api(.*)', '/trpc(.*)']);

export default clerkMiddleware(async (auth, req) => {
  // Speed and volume check before anything else. Returns the human check
  // page, a 429 or a 403 when a visitor looks like a scraper.
  const { userId } = await auth();
  const blocked = await botGuard(req, { signedInUserId: userId });
  if (blocked) return blocked;

  if (isProtectedRoute(req)) {
    await auth.protect();
  }

  // JSON API responses get a fixed policy from next.config.ts instead.
  if (isApiRoute(req)) return;

  const nonce = generateNonce();
  const csp = buildCsp(nonce);

  // Next.js reads the nonce from the request's CSP header and adds it to the
  // scripts it renders; ClerkProvider reads x-nonce.
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);

  const res = NextResponse.next({ request: { headers: requestHeaders } });
  res.headers.set('Content-Security-Policy', csp);
  return res;
});

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    // Always run for API routes
    '/(api|trpc)(.*)',
  ],
};

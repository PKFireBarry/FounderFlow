import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { botGuard } from './lib/bot-guard';

const isProtectedRoute = createRouteMatcher([
  '/dashboard(.*)',
  '/admin(.*)',
  '/billing(.*)',
  '/outreach(.*)',
]);

export default clerkMiddleware(async (auth, req) => {
  // Speed and volume check before anything else. Returns the human check
  // page, a 429 or a 403 when a visitor looks like a scraper.
  const { userId } = await auth();
  const blocked = await botGuard(req, { signedInUserId: userId });
  if (blocked) return blocked;

  if (isProtectedRoute(req)) {
    await auth.protect();
  }
});

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    // Always run for API routes
    '/(api|trpc)(.*)',
  ],
};

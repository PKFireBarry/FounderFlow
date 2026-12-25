// Stand-in for @clerk/nextjs/server.
import { NextResponse, type NextRequest } from 'next/server';
import '../no-network';
import { parsePersona, PERSONA_COOKIE, userFor } from '../persona';

// A third lock: even if a demo build were pointed at the live address, it
// would refuse to serve.
const LIVE_HOSTS = ['founderflow.space', 'www.founderflow.space'];

export async function currentUser() {
  const { getPersona } = await import('../store');
  return userFor(await getPersona());
}

export async function auth() {
  return { userId: (await currentUser())?.id ?? null };
}

export function createRouteMatcher(patterns: string[]) {
  const tests = patterns.map((p) => new RegExp(`^${p}$`));
  return (req: NextRequest) => tests.some((t) => t.test(req.nextUrl.pathname));
}

class SendTo {
  url: URL;
  constructor(url: URL) {
    this.url = url;
  }
}

type Auth = (() => Promise<{ userId: string | null }>) & { protect: () => Promise<void> };

export function clerkMiddleware(handler: (auth: Auth, req: NextRequest) => Promise<Response | undefined | void>) {
  return async (req: NextRequest) => {
    const host = (req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? '').toLowerCase().split(':')[0];
    if (LIVE_HOSTS.includes(host)) return new NextResponse('This is a demo build and cannot run here.', { status: 503 });

    const userId = userFor(parsePersona(req.cookies.get(PERSONA_COOKIE)?.value))?.id ?? null;
    const auth: Auth = Object.assign(async () => ({ userId }), {
      protect: async () => {
        if (userId) return;
        // Clerk sends a signed-out visitor to its own sign-in page and back.
        const url = new URL('/demo/sign-in', req.url);
        url.searchParams.set('to', req.nextUrl.pathname + req.nextUrl.search);
        throw new SendTo(url);
      },
    });
    try {
      return (await handler(auth, req)) ?? NextResponse.next();
    } catch (error) {
      if (error instanceof SendTo) return NextResponse.redirect(error.url);
      throw error;
    }
  };
}

/** No accounts exist to look up or create here. */
export const clerkClient = async () => {
  throw new Error('The demo has no Clerk accounts');
};

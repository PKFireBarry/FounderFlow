// The demo's server may not talk to anything outside. The AI writer's address
// is answered here with a made-up message; every other request is refused.
import { getPersona } from './store';

export const WRITER_URL = 'https://writer.demo.invalid/';

// next.config.ts already builds these out of the demo. This also removes them
// from the running server, so no code path can read a real key.
const REAL_KEYS = [
  'CLERK_SECRET_KEY', 'FIREBASE_SERVICE_ACCOUNT', 'FIREBASE_PRIVATE_KEY', 'FIREBASE_CLIENT_EMAIL', 'GEMINI_API_KEY',
  'N8N_WEBHOOK_URL', 'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'TEST_LOGIN_SECRET', 'TRIAL_API_KEY',
];
for (const name of REAL_KEYS) delete process.env[name];

async function write(prompt: string): Promise<Response> {
  if ((await getPersona()).writer === 'down') return new Response('The demo AI writer is switched off', { status: 502 });
  await new Promise((done) => setTimeout(done, 1200));
  const field = (label: string) => prompt.match(new RegExp(`^${label}: (.+)$`, 'm'))?.[1]?.trim();
  const first = (field('Person') ?? 'there').split(' ')[0];
  const company = field('Company') ?? 'your company';
  const wants = field('What they are looking for')?.split(',')[0];
  const email = field('MESSAGE TYPE') === 'email';
  const ask = /collaboration outreach/.test(prompt)
    ? 'I have an idea for something we could build together.'
    : /networking message/.test(prompt)
      ? "I'd like to follow along with what you're building."
      : wants
        ? `I saw you're looking for a ${wants}, and I've spent four years doing close to that.`
        : "I'd like to help build it.";
  const message = email
    ? `Subject: A quick note about ${company}\n\nHi ${first},\n\n${ask} At my last job I built a booking tool used by 40 small clinics.\n\nCould we talk for 15 minutes this week?\n\nThanks\n\n(Written by the demo, not by the real AI)`
    : `Hi ${first}, ${ask} Open to a quick chat? (Written by the demo, not by the real AI)`;
  // The real server answers with JSON inside JSON, so this does too.
  return Response.json({ message: JSON.stringify({ message }) });
}

const guarded = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (url === WRITER_URL) return write(String(JSON.parse(String(init?.body ?? '{}')).prompt ?? ''));
  console.info('[demo] refused an outside request to', URL.canParse(url) ? new URL(url).host : 'an unknown address');
  return new Response('The demo does not talk to outside services', { status: 503 });
};

const MARK = Symbol.for('founderflow.demo.fetch');
type Marked = typeof fetch & { [MARK]?: boolean };

if (typeof window === 'undefined' && !(globalThis.fetch as Marked)[MARK]) {
  globalThis.fetch = Object.assign(guarded, { [MARK]: true }) as typeof fetch;
}

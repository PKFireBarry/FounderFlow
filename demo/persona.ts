// Who the visitor is pretending to be, kept in one cookie.
export type Who = 'visitor' | 'new' | 'free' | 'pro';

export interface Persona {
  who: Who;
  /** When this demo began (real time, ms). Starting records are dated from here. */
  start: number;
  /** Days skipped ahead so far. */
  days: number;
  /** When the made-up new account signed up (demo time, ms). */
  joined: number;
  /** The made-up AI writer: working, or failing like a server that is down. */
  writer: 'up' | 'down';
}

export const DAY = 86_400_000;
export const PERSONA_COOKIE = 'demo_who';

export const USERS = {
  new: { id: 'demo_new', firstName: 'Nova', lastName: 'Demo', email: 'nova@demo.example' },
  free: { id: 'demo_free', firstName: 'Frankie', lastName: 'Demo', email: 'frankie@demo.example' },
  pro: { id: 'demo_pro', firstName: 'Paige', lastName: 'Demo', email: 'paige@demo.example' },
} as const;

export const HOME: Record<Who, string> = {
  visitor: '/',
  new: '/opportunities?welcome=1',
  free: '/dashboard',
  pro: '/dashboard',
};

/** The demo's clock: real time plus the days skipped. */
export const demoNow = (persona: Persona) => Date.now() + persona.days * DAY;

export function newPersona(who: Who = 'visitor'): Persona {
  const now = Date.now();
  return { who, start: now, days: 0, joined: now, writer: 'up' };
}

export function parsePersona(value: string | undefined): Persona {
  const [who, start, days, joined, writer] = (value ?? '').split('.');
  if (!['visitor', 'new', 'free', 'pro'].includes(who)) return newPersona();
  const began = parseInt(start, 36) || Date.now();
  return {
    who: who as Who,
    start: began,
    days: Math.min(Math.max(Number(days) || 0, 0), 3650),
    joined: parseInt(joined, 36) || began,
    writer: writer === 'down' ? 'down' : 'up',
  };
}

export const formatPersona = (p: Persona) =>
  [p.who, p.start.toString(36), p.days, p.joined.toString(36), p.writer].join('.');

/** The signed-in person in the shape the app reads from Clerk, or null. */
export function userFor(persona: Persona) {
  if (persona.who === 'visitor') return null;
  const base = USERS[persona.who];
  const email = { id: `email_${base.id}`, emailAddress: base.email, verification: { status: 'verified' } };
  const createdAt =
    persona.who === 'new' ? persona.joined - persona.days * DAY : persona.start - (60 + persona.days) * DAY;
  return {
    id: base.id,
    firstName: base.firstName,
    lastName: base.lastName,
    fullName: `${base.firstName} ${base.lastName}`,
    imageUrl: '/icon-64.png',
    createdAt: new Date(createdAt),
    externalId: null,
    publicMetadata: {},
    privateMetadata: {},
    primaryEmailAddressId: email.id,
    primaryEmailAddress: email,
    emailAddresses: [email],
  };
}

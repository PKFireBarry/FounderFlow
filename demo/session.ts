// Browser side: becoming someone else, and moving the demo's clock.
import { demoNow, HOME, USERS, type Persona, type Who } from './persona';
import { fullness, getPersona, resetAll, resetPerson, setPersona } from './store';

/** Things the app remembers in the browser that belong to the previous person. */
function forgetBrowserCaches() {
  for (const key of Object.keys(localStorage)) if (key.startsWith('ff_cache_')) localStorage.removeItem(key);
  sessionStorage.removeItem('ff_opps_state');
}

export async function become(who: Who, to?: string) {
  const persona = await getPersona();
  // A new sign-up is always a brand-new account.
  if (who === 'new') await resetPerson(USERS.new.id);
  await setPersona({ ...persona, who, ...(who === 'new' && { joined: demoNow(persona) }) });
  forgetBrowserCaches();
  // A full load, so nothing remembered about the previous person survives.
  window.location.assign(to ?? HOME[who]);
}

/** Sends the app the event Stripe would send. */
export async function stripeEvent(type: string, object: Record<string, unknown>) {
  const response = await fetch('/api/stripe/webhooks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'stripe-signature': 'demo' },
    body: JSON.stringify({ type, data: { object } }),
  });
  if (!response.ok) throw new Error(`The app answered ${response.status} to ${type}`);
}

export async function skipAhead(days: number) {
  const persona = await getPersona();
  await setPersona({ ...persona, days: persona.days + days });

  // The directory counts signed-out previews in the browser too.
  try {
    const seen = JSON.parse(localStorage.getItem('ff_anon_views') ?? 'null');
    if (seen?.timestamp) localStorage.setItem('ff_anon_views', JSON.stringify({ ...seen, timestamp: seen.timestamp - days * 86_400_000 }));
  } catch {
    // Nothing to move.
  }

  // A paying account renews every month, which Stripe tells the app about.
  if (persona.who !== 'visitor') {
    const saved = await fetch(`/api/me/user_subscriptions/${USERS[persona.who].id}`).then((r) => r.json());
    const ends = saved?.data?.expiresAt?._seconds * 1000;
    if (saved?.data?.status === 'active' && ends < Date.now()) await renew(persona);
  }
  window.location.reload();
}

async function renew(persona: Persona) {
  // Billed monthly from a fixed day, as the made-up plan in fakes/stripe.ts is.
  const began = demoNow(persona) - 12 * 86_400_000;
  await stripeEvent('customer.subscription.updated', {
    id: `sub_demo_${began.toString(36)}`,
    customer: `cus_demo_demo_${persona.who}`,
    status: 'active',
    billing_cycle_anchor: Math.floor((Date.now() - 12 * 86_400_000) / 1000),
    items: { data: [{ price: { id: 'price_demo', recurring: { interval: 'month', interval_count: 1 } } }] },
  });
}

export async function setWriter(writer: Persona['writer']) {
  await setPersona({ ...(await getPersona()), writer });
}

export async function startOver() {
  await resetAll();
  localStorage.clear();
  sessionStorage.clear();
  window.location.assign('/');
}

export { fullness };

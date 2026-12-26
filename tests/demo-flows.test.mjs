// Walks the real API routes through sign-up, reveals, outreach, reminders and
// billing, against the demo's made-up data. No browser and no build.
// Run with: node --test tests/demo-flows.test.mjs   (Node 22.18 or newer, nothing to install)
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const url = (file) => pathToFileURL(join(root, file)).href;
const inline = (code) => `data:text/javascript,${encodeURIComponent(code)}`;

// The visitor's browser: its cookies, and the headers of the request in hand.
const browser = (globalThis.__browser = { cookies: {}, headers: new Headers() });

// Just enough of Next.js for the routes to run.
const NEXT = {
  'server-only': inline(''),
  'next/headers': inline(`
    const b = globalThis.__browser;
    export const headers = async () => b.headers;
    export const cookies = async () => ({
      getAll: () => Object.entries(b.cookies).map(([name, value]) => ({ name, value })),
      set: (name, value) => { b.cookies[name] = value; },
      delete: (name) => { delete b.cookies[name]; },
    });`),
  'next/server': inline(`
    const b = globalThis.__browser;
    export const connection = async () => {};
    export class NextRequest extends Request {
      get nextUrl() { return new URL(this.url); }
      get cookies() { return { get: (name) => (name in b.cookies ? { name, value: b.cookies[name] } : undefined) }; }
    }
    export class NextResponse extends Response {
      static json(data, init) { return new NextResponse(JSON.stringify(data), { ...init, headers: { 'Content-Type': 'application/json', ...init?.headers } }); }
      cookies = { set: (name, value) => { b.cookies[name] = value; } };
    }`),
};

Object.assign(process.env, { DEMO_MODE: '1' });
const config = (await import('../next.config.ts?flows')).default;
delete process.env.DEMO_MODE;

const swaps = Object.fromEntries(
  Object.entries(config.turbopack.resolveAlias).map(([name, to]) => [name, url(typeof to === 'string' ? to : to.default)])
);
registerHooks({
  resolve(name, context, next) {
    const swap = NEXT[name] ?? swaps[name];
    if (swap) return { url: swap, shortCircuit: true };
    const base = name.startsWith('@/') ? join(root, name.slice(2)) : name.startsWith('.') && context.parentURL?.startsWith('file:') ? fileURLToPath(new URL(name, context.parentURL)) : null;
    const file = base && [`${base}.ts`, join(base, 'index.ts')].find(existsSync);
    return file ? { url: pathToFileURL(file).href, shortCircuit: true } : next(name, context);
  },
});

const { NextRequest } = await import(NEXT['next/server']);
const { newPersona, USERS, DAY } = await import('../demo/persona.ts');
const { getPersona, setPersona } = await import('../demo/store.ts');
const { LISTINGS } = await import('../demo/listings.ts');
await import('../demo/no-network.ts');
Object.assign(process.env, config.env); // the build writes these into the code
const guarded = globalThis.fetch;

const ROUTES = [
  ['/api/me/:collection/:id', 'app/api/me/[collection]/[id]/route.ts'],
  ['/api/me/:collection', 'app/api/me/[collection]/route.ts'],
  ['/api/opportunities/:id/reveal', 'app/api/opportunities/[id]/reveal/route.ts'],
  ['/api/reveals', 'app/api/reveals/route.ts'],
  ['/api/opportunities', 'app/api/opportunities/route.ts'],
  ['/api/companies/:slug/save-all', 'app/api/companies/[slug]/save-all/route.ts'],
  ['/api/generate-outreach', 'app/api/generate-outreach/route.ts'],
  ['/api/save-outreach', 'app/api/save-outreach/route.ts'],
  ['/api/newest-hiring', 'app/api/newest-hiring/route.ts'],
  ['/api/link-preview', 'app/api/link-preview/route.ts'],
  ['/api/onboarding/status', 'app/api/onboarding/status/route.ts'],
  ['/api/trial/auto-activate', 'app/api/trial/auto-activate/route.ts'],
  ['/api/trial/claim', 'app/api/trial/claim/route.ts'],
  ['/api/trial/validate', 'app/api/trial/validate/route.ts'],
  ['/api/stripe/webhooks', 'app/api/stripe/webhooks/route.ts'],
  ['/api/stripe/create-checkout-session', 'app/api/stripe/create-checkout-session/route.ts'],
  ['/api/stripe/create-portal-session', 'app/api/stripe/create-portal-session/route.ts'],
  ['/api/stripe/refresh-subscription', 'app/api/stripe/refresh-subscription/route.ts'],
];

// What the browser's fetch does: finds the route, and keeps the cookies.
async function send(path, init = {}) {
  if (!path.startsWith('/')) return guarded(path, init);
  const full = new URL(path, 'https://preview.example');
  for (const [pattern, file] of ROUTES) {
    const names = [...pattern.matchAll(/:(\w+)/g)].map((m) => m[1]);
    const found = full.pathname.match(new RegExp(`^${pattern.replace(/:\w+/g, '([^/]+)')}$`));
    if (!found) continue;
    const { credentials: _credentials, ...rest } = init;
    browser.headers = new Headers({ 'x-forwarded-for': '203.0.113.9', ...rest.headers });
    const request = new NextRequest(full, { ...rest, headers: browser.headers });
    const params = Promise.resolve(Object.fromEntries(names.map((n, i) => [n, found[i + 1]])));
    return (await import(url(file)))[rest.method ?? 'GET'](request, { params });
  }
  throw new Error(`No route for ${path}`);
}
globalThis.fetch = send;
const quiet = () => {};
Object.assign(console, { log: quiet, info: quiet, warn: quiet, error: quiet });

const { clientDb, collection, doc, getDoc, getDocs, updateDoc, setDoc, addDoc, deleteDoc, query, where, serverTimestamp } = await import('../lib/firebase/user-data.ts');
const { createFollowupStore } = await import('../lib/followups.ts');
const { isLockedContact } = await import('../lib/contact-sentinels.ts');

const post = async (path, body, headers) => {
  const res = await send(path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body ?? {}) });
  return { status: res.status, ...(await res.json()) };
};
const mine = async (name) => (await getDocs(query(collection(clientDb, name), where('userId', '==', 'me')))).docs;
const plan = async () => (await getDoc(doc(clientDb, 'user_subscriptions', USERS[(await getPersona()).who].id))).data();
const directory = async () => (await (await send('/api/opportunities')).json()).entries;
const isOpen = (row) => !isLockedContact(row.linkedinurl, row.email);

const as = async (who) => {
  browser.cookies = {};
  await setPersona(newPersona(who));
};
const skip = async (days) => setPersona({ ...(await getPersona()), days: (await getPersona()).days + days });
const stripe = (type, object) => post('/api/stripe/webhooks', { type, data: { object } }, { 'stripe-signature': 'demo' });

const reminders = async () => {
  const userId = USERS[(await getPersona()).who].id;
  const store = createFollowupStore({
    db: {
      loadSettings: async () => { const s = await getDoc(doc(clientDb, 'notification_settings', userId)); return s.exists() ? s.data() : null; },
      saveSettings: (fields) => setDoc(doc(clientDb, 'notification_settings', userId), fields, { merge: true }),
      loadRecords: async () => (await mine('outreach_records')).map((d) => ({ ...d.data(), id: d.id })),
      updateRecord: (id, fields) => updateDoc(doc(clientDb, 'outreach_records', id), fields),
      timestamp: () => serverTimestamp(),
    },
  });
  await store.refresh();
  return { store, due: () => store.getState().notifications.map((n) => `${n.type}:${n.company}`).sort() };
};

test('signed out: every contact is locked, and three previews a day show no real details', async () => {
  await as('visitor');
  const rows = await directory();
  assert.equal(rows.length, LISTINGS.length);
  const text = JSON.stringify(rows);
  for (const { email, linkedinurl } of LISTINGS) for (const v of [email, linkedinurl]) if (v !== 'N/A') assert.ok(!text.includes(v), v);

  for (const id of ['demoListing001', 'demoListing002', 'demoListing003']) {
    const shown = await post(`/api/opportunities/${id}/reveal`);
    assert.equal(shown.partial, true);
    assert.ok(!shown.email || shown.email.includes('•••'));
  }
  assert.equal((await post('/api/opportunities/demoListing004/reveal')).status, 403);
  await skip(1);
  assert.equal((await post('/api/opportunities/demoListing004/reveal')).status, 200);
});

test('signed out: members-only data is refused', async () => {
  await as('visitor');
  assert.equal((await send('/api/me/saved_jobs')).status, 401);
  assert.equal((await post('/api/generate-outreach')).status, 401);
});

test('a new sign-up gets a 7-day trial once, which then ends', async () => {
  await as('new');
  assert.equal(await plan(), null);
  assert.equal((await post('/api/trial/auto-activate')).success, true);
  assert.equal((await plan()).status, 'trialing');
  assert.equal((await plan()).onboardingStatus, 'pending');
  await post('/api/onboarding/status', { status: 'completed' });
  assert.equal((await plan()).onboardingStatus, 'completed');
  assert.ok((await directory()).every(isOpen), 'the trial opens every contact');

  await skip(8);
  assert.ok((await plan()).expiresAt.toMillis() < Date.now());
  assert.ok(!(await directory()).every(isOpen), 'contacts lock again after the trial');
  await post('/api/trial/auto-activate');
  assert.ok((await plan()).expiresAt.toMillis() < Date.now(), 'no second trial');
  assert.equal((await post('/api/generate-outreach')).status, 402);
});

test('free: three reveals a day, kept for good, and they come back the next day', async () => {
  await as('free');
  for (const n of ['001', '002', '003']) {
    const shown = await post(`/api/opportunities/demoListing${n}/reveal`);
    const real = LISTINGS.find((l) => l.id === `demoListing${n}`);
    assert.equal(shown.linkedinurl, real.linkedinurl === 'N/A' ? null : real.linkedinurl);
    assert.equal(shown.email, real.email === 'N/A' ? null : real.email);
  }
  assert.equal((await post('/api/opportunities/demoListing005/reveal')).status, 403);
  assert.equal((await post('/api/opportunities/demoListing001/reveal')).status, 200, 'an open one stays free');
  await skip(1);
  assert.equal((await post('/api/opportunities/demoListing005/reveal')).status, 200);
  const open = (await directory()).filter((r) => ['demoListing001', 'demoListing005'].includes(r.id));
  assert.ok(open.every(isOpen));
});

test('free dashboard: revealed contacts open, the founder\'s other listings too, the rest stay locked', async () => {
  await as('free');
  const saved = async () => Object.fromEntries((await mine('saved_jobs')).map((d) => [d.data().jobId, d.data()]));
  const locked = (await directory()).find((r) => r.id === 'demoListing101'); // same founder as 001
  const { id, ...copy } = locked;
  await addDoc(collection(clientDb, 'saved_jobs'), { userId: 'x', jobId: id, savedAt: new Date(), ...copy });

  let now = await saved();
  assert.equal(isOpen(now.demoListing004), true, 'revealed earlier');
  assert.equal(isOpen(now.demoListing001), false);
  assert.equal(isOpen(now.demoListing101), false);
  assert.equal(isOpen(now.demoListing007), false);

  await post('/api/opportunities/demoListing001/reveal');
  now = await saved();
  const real = LISTINGS.find((l) => l.id === 'demoListing001');
  for (const job of ['demoListing001', 'demoListing101']) {
    assert.equal(now[job].email, real.email, job);
    assert.equal(now[job].linkedinurl, real.linkedinurl, job);
  }
  assert.equal(isOpen(now.demoListing007), false, 'never revealed');
});

const allowance = async () => (await (await send('/api/reveals')).json()).quota;

test('free dashboard: a saved contact can be revealed there, within the same three a day', async () => {
  await as('free');
  const saved = async (job) => (await mine('saved_jobs')).map((d) => d.data()).find((d) => d.jobId === job);
  assert.deepEqual(await allowance(), { limit: 3, remaining: 3, resetsAt: null });
  assert.equal((await allowance()).remaining, 3, 'looking spends nothing');

  assert.equal(isOpen(await saved('demoListing007')), false);
  assert.equal((await post('/api/opportunities/demoListing007/reveal')).status, 200);
  assert.equal(isOpen(await saved('demoListing007')), true);
  assert.equal((await allowance()).remaining, 2);

  await post('/api/opportunities/demoListing002/reveal'); // the directory shares the allowance
  await post('/api/opportunities/demoListing003/reveal');
  assert.equal((await allowance()).remaining, 0);
  assert.equal((await post('/api/opportunities/demoListing001/reveal')).status, 403);
  assert.equal(isOpen(await saved('demoListing001')), false, 'over the limit, it stays locked');
  assert.ok((await allowance()).resetsAt > Date.now());
  await skip(1);
  assert.equal((await allowance()).remaining, 3);
});

test('a saved listing that has left the directory uses no reveal', async () => {
  await as('free');
  assert.equal((await post('/api/opportunities/goneListing/reveal')).status, 404);
  assert.equal((await allowance()).remaining, 3);
});

test('the reveal allowance: refused signed out, and none needed on Pro', async () => {
  await as('visitor');
  assert.equal((await send('/api/reveals')).status, 401);
  await as('pro');
  assert.equal(await allowance(), null);
});

test('free: outreach is refused, and a trial link gives Pro', async () => {
  await as('free');
  assert.equal((await post('/api/generate-outreach')).status, 402);
  assert.equal((await post('/api/trial/claim', { token: 'demo-trial-link' })).success, true);
  assert.ok((await directory()).every(isOpen));
  assert.equal((await post('/api/trial/claim', { token: 'demo-trial-link' })).status, 409, 'one use only');
});

test('a trial link replaces the automatic trial, but is not spent on someone with Pro', async () => {
  await as('new');
  await post('/api/trial/auto-activate');
  await post('/api/onboarding/status', { status: 'completed' });
  assert.equal((await post('/api/trial/claim', { token: 'demo-trial-link' })).success, true);
  const days = ((await plan()).expiresAt.toMillis() - Date.now()) / 86_400_000;
  assert.ok(days > 29 && days <= 30, `${days} days`);
  assert.equal((await plan()).onboardingStatus, 'completed', 'the tour stays finished');

  await as('pro');
  const refused = await post('/api/trial/claim', { token: 'demo-trial-link' });
  assert.equal(refused.code, 'already_active');
  assert.equal((await (await send('/api/trial/validate?token=demo-trial-link')).json()).valid, true, 'the link is still good');
});

test('Pro: write a message, save it to the board, and see the writer fail cleanly', async () => {
  await as('pro');
  const jobData = (await directory()).find((r) => r.id === 'demoListing005');
  const ask = { jobData, outreachType: 'job', messageType: 'linkedin', saveToDatabase: false };
  const { message } = await post('/api/generate-outreach', ask);
  assert.match(message, /^Hi Yara/);
  const before = (await mine('outreach_records')).length;
  assert.equal((await post('/api/save-outreach', { ...ask, generatedMessage: message })).success, true);
  const records = await mine('outreach_records');
  assert.equal(records.length, before + 1);
  const made = records.find((r) => r.data().company === 'Larkspindle');
  await updateDoc(made.ref, { stage: 'connected', updatedAt: new Date() });
  assert.equal((await getDoc(made.ref)).data().stage, 'connected');
  await deleteDoc(made.ref);
  assert.equal((await mine('outreach_records')).length, before);

  await setPersona({ ...(await getPersona()), writer: 'down' });
  assert.equal((await post('/api/generate-outreach', ask)).status, 500);
});

test('reminders: due ones show, answers stick, and time brings them back', async () => {
  await as('pro');
  const { store, due } = await reminders();
  assert.deepEqual(due(), ['ghosted_check:Copperkite Energy', 'reminder:Mossfern Health', 'reminder:Tarnwick Robotics']);
  assert.equal(store.getState().popupOpen, true);
  await store.closePopup();

  const id = (company) => store.getState().notifications.find((n) => n.company === company).id;
  await store.answer(id('Mossfern Health'), 'responded');
  await store.answer(id('Tarnwick Robotics'), 'no_response');
  await store.answer(id('Copperkite Energy'), 'ghosted');
  assert.deepEqual(due(), []);

  const again = await reminders(); // a reload
  assert.deepEqual(again.due(), []);
  assert.equal(again.store.getState().popupOpen, false);
  const stages = (await mine('outreach_records')).filter((d) => d.data().company === 'Copperkite Energy').map((d) => d.data().stage);
  assert.deepEqual(stages, ['ghosted', 'ghosted'], 'both messages to one founder move together');

  await skip(3);
  assert.deepEqual((await reminders()).due(), ['reminder:Tarnwick Robotics', 'reminder:Windlass Freight']);
  await skip(4);
  assert.ok((await reminders()).due().includes('reminder:Quillhaven'));
});

test('reminders are off until they are switched on', async () => {
  await as('free');
  const { store, due } = await reminders();
  assert.deepEqual(due(), []);
  await store.updateSettings({ enabled: true });
  assert.equal((await reminders()).store.getState().settings.enabled, true);
});

const goPro = async () => {
  const { url: page } = await post('/api/stripe/create-checkout-session', { priceId: 'price_demo', successUrl: 'https://preview.example/billing?success=true' });
  const query = new URL(page, 'https://preview.example').searchParams;
  assert.equal(query.get('ok'), '/billing?success=true');
  const customer = query.get('customer');
  await stripe('checkout.session.completed', { customer, subscription: `sub_demo_${Date.now().toString(36)}`, metadata: { clerk_user_id: customer.replace('cus_demo_', '') } });
  return customer;
};

test('paying turns Pro on, and the tour stays finished', async () => {
  await as('free');
  await goPro();
  assert.equal((await plan()).status, 'active');
  assert.equal((await plan()).onboardingStatus, 'completed');
  assert.ok((await directory()).every(isOpen));
  assert.equal((await post('/api/stripe/refresh-subscription')).success, true);
  assert.equal((await plan()).onboardingStatus, 'completed');
});

test('ending Pro goes back to free, with no new trial', async () => {
  await as('free');
  const customer = await goPro();
  assert.match((await post('/api/stripe/create-portal-session')).url, /^\/demo\/billing-portal/);
  await stripe('customer.subscription.deleted', { id: 'sub_demo', customer });
  assert.equal((await plan()).status, 'canceled');
  await post('/api/trial/auto-activate');
  assert.equal((await plan()).status, 'canceled', 'no second trial');
  assert.ok(!(await directory()).every(isOpen));
  assert.equal((await post('/api/generate-outreach')).status, 402);
});

test('no request leaves the demo', async () => {
  assert.equal((await send('https://api.stripe.com/v1/customers')).status, 503);
  assert.equal((await (await send('/api/link-preview?url=https://www.linkedin.com/in/someone')).json()).image, null);
  assert.equal((await import(swaps['@/lib/preview'])).testLoginSecret(), null, 'the preview test login is off');
  for (const name of ['STRIPE_SECRET_KEY', 'N8N_WEBHOOK_URL']) assert.ok(!/^sk_|https:\/\/(?!writer\.demo)/.test(process.env[name] ?? ''));
});

// The demo must be impossible to switch on for the live site, and must replace
// every outside service when it is on.
// Run with: node --test tests/demo.test.mjs   (Node 22.18 or newer, nothing to install)
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(join(root, file), 'utf8');
const walk = (dir) =>
  readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
const code = (files) => files.filter((f) => /\.tsx?$/.test(f));

const VARS = ['VERCEL_ENV', 'VERCEL_GIT_COMMIT_REF', 'DEMO_MODE'];
let load = 0;
async function configFor(env) {
  for (const name of VARS) delete process.env[name];
  Object.assign(process.env, env);
  try {
    return (await import(`../next.config.ts?${load++}`)).default;
  } finally {
    for (const name of VARS) delete process.env[name];
  }
}
const preview = { VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'preview/directory' };

test('the live site and other branches never get the demo', async () => {
  for (const env of [
    {},
    { VERCEL_ENV: 'production' },
    { VERCEL_ENV: 'production', DEMO_MODE: '1' },
    { VERCEL_ENV: 'production', VERCEL_GIT_COMMIT_REF: 'main', DEMO_MODE: '1' },
    { VERCEL_ENV: 'production', VERCEL_GIT_COMMIT_REF: 'preview/directory' },
    { VERCEL_ENV: 'production', VERCEL_GIT_COMMIT_REF: 'preview/directory', DEMO_MODE: '1' },
    { VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'main', DEMO_MODE: '1' },
    { VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'some-other-branch' },
  ]) {
    const config = await configFor(env);
    assert.deepEqual(config.turbopack, {}, JSON.stringify(env));
    assert.equal(config.env, undefined, JSON.stringify(env));
    assert.equal(config.pageExtensions, undefined, JSON.stringify(env));
  }
});

test('only the preview of its own branch gets the demo', async () => {
  const config = await configFor(preview);
  assert.equal(config.env.NEXT_PUBLIC_DEMO, '1');
  assert.ok(config.turbopack.resolveAlias['firebase-admin/firestore']);
});

test('every outside service the app uses is replaced', async () => {
  const fakes = (await configFor(preview)).turbopack.resolveAlias;
  const outside = /^(@clerk|firebase|stripe|@stripe|posthog|@google|@vercel|next\/cache|nodemailer|openai|@anthropic)/;
  const used = new Set();
  for (const file of [...code([...walk('app'), ...walk('lib')]), 'proxy.ts']) {
    const text = read(file).replace(/^import type .*$/gm, '');
    for (const [, name] of text.matchAll(/(?:from|import|import\(|require\()\s*['"]([^'"]+)['"]/g)) if (outside.test(name)) used.add(name);
  }
  assert.ok(used.size >= 7, 'the search found the services');
  for (const name of used) assert.ok(fakes[name], `no demo fake for ${name}`);
  for (const target of Object.values(fakes).flatMap((t) => (typeof t === 'string' ? [t] : Object.values(t)))) {
    assert.ok(existsSync(join(root, target)), `missing ${target}`);
  }
});

test('every secret the app reads is replaced in the demo', async () => {
  const { env } = await configFor(preview);
  // Not secrets: the first two groups come from the host, the last ones only change wording or limits.
  const harmless = new Set([
    'NODE_ENV', 'VERCEL_ENV', 'BOT_GUARD_DISABLED', 'FIRESTORE_EMULATOR_HOST', 'REVEAL_QUOTA_SALT',
    'NEXT_PUBLIC_SITE_URL', 'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
  ]);
  for (const file of [...code([...walk('app'), ...walk('lib')]), 'proxy.ts']) {
    for (const [, name] of read(file).matchAll(/process\.env\.([A-Z0-9_]+)/g)) {
      assert.ok(name in env || harmless.has(name), `${file} reads ${name}, which the demo does not replace`);
    }
  }
});

test('the demo itself reaches for no real service', () => {
  for (const file of code(walk('demo'))) {
    for (const [, name] of read(file).matchAll(/^(?:import|export) .*from ['"]([^'"]+)['"]/gm)) {
      assert.ok(!/^(@clerk|firebase|stripe|posthog|next\/cache)/.test(name), `${file} imports ${name}`);
    }
  }
});

test('demo pages are invisible to a normal build', () => {
  for (const file of code(walk('app/demo'))) assert.match(file, /\.demo\.tsx$/);
  assert.ok(existsSync(join(root, 'instrumentation.demo.ts')));
  assert.ok(!existsSync(join(root, 'instrumentation.ts')));
});

test('the app itself never refers to the demo', () => {
  for (const file of [...code([...walk('app'), ...walk('lib')]), 'proxy.ts']) {
    if (file.startsWith(join('app', 'demo'))) continue;
    assert.ok(!/NEXT_PUBLIC_DEMO|@\/demo\/|@demo\//.test(read(file)), file);
  }
});

test('a demo build refuses the live address and production', () => {
  assert.match(read('demo/fakes/clerk-server.ts'), /'founderflow\.space', 'www\.founderflow\.space'/);
  assert.match(read('demo/store.ts'), /VERCEL_ENV === 'production'\) throw/);
});

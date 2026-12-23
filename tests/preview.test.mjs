// Run with: node --test tests/preview.test.mjs   (Node 22.18 or newer, nothing to install)
import test from 'node:test';
import assert from 'node:assert/strict';
import { blockedOnPreview, isTestAccount, testLoginSecret } from '../lib/preview.ts';

const SECRET = 'x'.repeat(32);

test('the test login works only on a preview with a secret of 6 or more', () => {
  assert.equal(testLoginSecret({ VERCEL_ENV: 'preview', TEST_LOGIN_SECRET: SECRET }), SECRET);
  for (const VERCEL_ENV of ['production', 'development', '', undefined]) {
    assert.equal(testLoginSecret({ VERCEL_ENV, TEST_LOGIN_SECRET: SECRET }), null);
  }
  assert.equal(testLoginSecret({ VERCEL_ENV: 'preview' }), null);
  assert.equal(testLoginSecret({ VERCEL_ENV: 'preview', TEST_LOGIN_SECRET: '12345' }), null);
  assert.equal(testLoginSecret({ VERCEL_ENV: 'preview', TEST_LOGIN_SECRET: '123456' }), '123456');
});

test('actions are blocked on previews and left alone elsewhere', async () => {
  const res = blockedOnPreview('Clear All', { VERCEL_ENV: 'preview' });
  assert.equal(res.status, 403);
  assert.match((await res.json()).error, /Clear All is switched off/);
  assert.equal(blockedOnPreview('Clear All', { VERCEL_ENV: 'production' }), null);
  assert.equal(blockedOnPreview('Clear All', {}), null);
});

test('only the server-tagged account counts as the test account', () => {
  assert.equal(isTestAccount({ externalId: 'founderflow-preview-test', privateMetadata: { testAccount: true } }), true);
  assert.equal(isTestAccount({ externalId: 'founderflow-preview-test', privateMetadata: {} }), false);
  assert.equal(isTestAccount({ externalId: null, privateMetadata: { testAccount: true } }), false);
  assert.equal(isTestAccount(null), false);
});

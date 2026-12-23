// Run with: node --test tests/saved-contacts.test.mjs   (Node 22.18 or newer, nothing to install)
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillLockedFields, hasLockedField, EMAIL_SENTINEL, LINKEDIN_SENTINEL } from '../lib/contact-sentinels.ts';
import { chooseLinks } from '../lib/entry-links.ts';

const entry = { linkedinurl: 'https://www.linkedin.com/in/someone', email: 'someone@example.com' };
const fill = (saved, from) => fillLockedFields(saved, from, chooseLinks(from));

test('a contact saved while locked gets the real LinkedIn and email', () => {
  const saved = { company: 'Acme', linkedinurl: LINKEDIN_SENTINEL, email: EMAIL_SENTINEL };
  assert.deepEqual(fill(saved, entry), { company: 'Acme', ...entry });
  assert.equal(saved.linkedinurl, LINKEDIN_SENTINEL);
});

test('placeholders in other fields are replaced from the same field', () => {
  const from = { company_url: 'https://www.linkedin.com/company/acme' };
  assert.deepEqual(fill({ company_url: LINKEDIN_SENTINEL }, from), from);
});

test('a placeholder with nothing behind it is removed, not shown', () => {
  const filled = fill({ company: 'Acme', linkedinurl: LINKEDIN_SENTINEL, email: EMAIL_SENTINEL }, {});
  assert.deepEqual(filled, { company: 'Acme' });
});

test('contacts that are not locked are left alone', () => {
  assert.equal(hasLockedField(entry), false);
  assert.equal(hasLockedField({ email: EMAIL_SENTINEL }), true);
  assert.deepEqual(fill(entry, { linkedinurl: 'https://www.linkedin.com/in/other' }), entry);
});

// Run with: node --test tests/outreach-board.test.mjs   (Node 22.18 or newer, nothing to install)
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({
  resolve: (name, context, next) => next(name === './followups' ? './followups.ts' : name, context),
});
const { groupIntoCards, columnsFor, EMAIL_STAGES, LINKEDIN_STAGES } = await import('../lib/outreach-board.ts');

const day = (n) => new Date(Date.UTC(2026, 0, n));
const msg = (id, channel, stage, sentOn, over = {}) => ({ id, channel, stage, name: 'Ada Test', company: 'Acme', createdAt: day(sentOn), ...over });
const on = (channel, cards) => cards.filter((c) => c.channel === channel);

test('a LinkedIn message leaves the founder\'s email card on the Email board', () => {
  const cards = groupIntoCards([msg('mail', 'email', 'in_talks', 1), msg('li', 'linkedin', 'sent', 5)]);
  assert.deepEqual(on('email', cards).map((c) => [c.id, c.stage]), [['mail', 'in_talks']]);
  assert.deepEqual(on('linkedin', cards).map((c) => [c.id, c.stage]), [['li', 'sent']]);
});

test('moving or deleting a card only reaches the messages on its own channel', () => {
  const cards = groupIntoCards([msg('m1', 'email', 'sent', 1), msg('li', 'linkedin', 'sent', 2), msg('m2', 'email', 'sent', 3)]);
  const [mail] = on('email', cards);
  assert.equal(mail.id, 'm2', 'the newest email is the one shown');
  assert.equal(mail.outreachCount, 2);
  assert.deepEqual(mail.outreachHistory.map((m) => m.id), ['m2', 'm1']);
  assert.deepEqual(on('linkedin', cards)[0].outreachHistory.map((m) => m.id), ['li']);
});

test('different founders and companies never share a card', () => {
  const cards = groupIntoCards([
    msg('a', 'email', 'sent', 1),
    msg('b', 'email', 'sent', 1, { name: 'Bo Test' }),
    msg('c', 'email', 'sent', 1, { company: 'Other' }),
    msg('d', 'email', 'sent', 1, { name: 'x-y', company: 'z' }),
    msg('e', 'email', 'sent', 1, { name: 'x', company: 'y-z' }),
  ]);
  assert.equal(cards.length, 5);
});

test('every card has a column, even in a stage only the other board has', () => {
  assert.deepEqual(columnsFor('email', []), EMAIL_STAGES);
  assert.deepEqual(columnsFor('linkedin', []), LINKEDIN_STAGES);
  const cards = groupIntoCards([msg('mail', 'email', 'connected', 1), msg('li', 'linkedin', 'interviewing', 2), msg('g', 'email', 'ghosted', 1, { company: 'Other' })]);
  assert.deepEqual(columnsFor('email', cards), [...EMAIL_STAGES, 'connected', 'ghosted']);
  assert.deepEqual(columnsFor('linkedin', cards), [...LINKEDIN_STAGES, 'interviewing']);
});

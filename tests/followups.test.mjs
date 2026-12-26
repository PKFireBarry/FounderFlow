// Run with: node --test tests/followups.test.mjs   (Node 22.18 or newer, nothing to install)
// Uses made-up contacts and an in-memory stand-in for the database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFollowupStore, dueReminders, openOutreachChannel, DEFAULT_SETTINGS } from '../lib/followups.ts';

const DAY = 24 * 60 * 60 * 1000;
const START = Date.UTC(2026, 0, 1, 12);
const ON = { ...DEFAULT_SETTINGS, enabled: true };

// One database and clock shared by any number of tabs or devices.
function world({ settings = ON, records = [] } = {}) {
  const w = {
    time: START,
    settings: settings && { ...settings },
    records: new Map(records.map((r) => [r.id, { ...r }])),
    writes: 0,
    recordReads: 0,
    failWrites: false,
    later: (days) => (w.time += days * DAY),
    db: {
      loadSettings: async () => (w.settings ? { ...w.settings } : null),
      saveSettings: async (fields) => {
        if (w.failWrites) throw new Error('offline');
        w.settings = { ...w.settings, ...fields };
      },
      loadRecords: async () => {
        w.recordReads++;
        return [...w.records.values()].map((r) => ({ ...r }));
      },
      updateRecord: async (id, fields) => {
        if (w.failWrites) throw new Error('offline');
        if (!w.records.has(id)) throw new Error('not found');
        w.writes++;
        Object.assign(w.records.get(id), fields);
      },
      timestamp: () => new Date(w.time),
    },
    // Opening the page fresh: a reload, another tab or another device.
    async open() {
      const store = createFollowupStore({ db: w.db, now: () => w.time });
      await store.refresh();
      return store;
    },
    // What dragging a card on the board writes.
    move(company, stage) {
      for (const r of w.records.values()) if (r.company === company) Object.assign(r, { stage, updatedAt: new Date(w.time) });
    },
  };
  return w;
}

const sent = (id, over = {}) => {
  const at = new Date(START);
  return { id, founderName: 'Ada Test', company: 'Acme', messageType: 'email', stage: 'sent', createdAt: at, updatedAt: at, last_interaction_date: at, ...over };
};
const names = (store) => store.getState().notifications.map((n) => n.company);

test('nothing is asked before the wait is over, then it is asked once', async () => {
  const w = world({ records: [sent('a')] });
  w.later(6.9);
  assert.deepEqual(names(await w.open()), []);
  w.later(0.2);
  const s = await w.open();
  assert.deepEqual(names(s), ['Acme']);
  assert.equal(s.getState().notifications[0].type, 'reminder');
});

test('"No response yet" holds after a reload and returns only after the next wait', async () => {
  const w = world({ records: [sent('a')] });
  w.later(8);
  const s = await w.open();
  await s.answer(s.getState().notifications[0].id, 'no_response');
  assert.deepEqual(names(s), []);
  await s.refresh(); // the five-minute check
  assert.deepEqual(names(s), []);
  assert.deepEqual(names(await w.open()), []);
  w.later(6.9);
  assert.deepEqual(names(await w.open()), []);
  w.later(0.2);
  assert.deepEqual(names(await w.open()), ['Acme']);
});

test('"Yes, they responded" moves every message to that person and is never asked again', async () => {
  const w = world({ records: [sent('a'), sent('b', { createdAt: new Date(START + DAY) }), sent('c', { createdAt: new Date(START + 2 * DAY) })] });
  w.later(10);
  const s = await w.open();
  assert.equal(s.getState().notifications.length, 1, 'three messages, one reminder');
  await s.answer(s.getState().notifications[0].id, 'responded');
  assert.deepEqual([...w.records.values()].map((r) => r.stage), ['responded', 'responded', 'responded']);
  w.later(100);
  assert.deepEqual(names(await w.open()), []);
});

test('a card moved on the board stops being asked about, for every stage', async () => {
  for (const stage of ['responded', 'in_talks', 'interviewing', 'rejected', 'connected', 'ghosted']) {
    const w = world({ records: [sent('a'), sent('b')] });
    w.later(8);
    const s = await w.open();
    assert.equal(names(s).length, 1);
    w.move('Acme', stage);
    await s.refresh();
    assert.deepEqual(names(s), [], stage);
  }
});

// The board has one card per channel, so a founder can be at different stages on each.
const both = (emailStage) => world({ records: [
  sent('mail', { stage: emailStage }),
  sent('li', { messageType: 'linkedin', createdAt: new Date(START + DAY), updatedAt: new Date(START + DAY), last_interaction_date: new Date(START + DAY) }),
] });

test('answering about LinkedIn does not pull an email card back from a later stage', async () => {
  const w = both('interviewing');
  w.later(6);
  const s = await w.open();
  assert.equal(s.getState().notifications[0].messageType, 'linkedin');
  await s.answer(s.getState().notifications[0].id, 'responded');
  assert.equal(w.records.get('li').stage, 'responded');
  assert.equal(w.records.get('mail').stage, 'interviewing');
  w.later(30);
  assert.deepEqual(names(await w.open()), []);
});

test('a reply noted on the email card also stops the LinkedIn reminder', async () => {
  const w = both('sent');
  w.later(6);
  const s = await w.open();
  assert.equal(names(s).length, 1);
  Object.assign(w.records.get('mail'), { stage: 'responded', updatedAt: new Date(w.time) });
  await s.refresh();
  assert.deepEqual(names(s), []);

  // Writing again after that reply is a new wait.
  w.later(1);
  const at = new Date(w.time);
  w.records.set('li2', sent('li2', { messageType: 'linkedin', createdAt: at, updatedAt: at, last_interaction_date: at }));
  w.later(3.1);
  assert.deepEqual(names(await w.open()), ['Acme']);
});

test('a card moved back to Sent gets a full new wait', async () => {
  const w = world({ records: [sent('a')] });
  w.later(20);
  w.move('Acme', 'responded');
  w.later(1);
  w.move('Acme', 'sent');
  assert.deepEqual(names(await w.open()), []);
  w.later(7.1);
  assert.deepEqual(names(await w.open()), ['Acme']);
});

test('a new message to the same person restarts the wait', async () => {
  const w = world({ records: [sent('a')] });
  w.later(8);
  w.records.set('b', sent('b', { createdAt: new Date(w.time), updatedAt: new Date(w.time), last_interaction_date: new Date(w.time) }));
  assert.deepEqual(names(await w.open()), []);
  w.later(7.1);
  assert.equal((await w.open()).getState().notifications[0].daysWaiting, 7);
});

test('answered in one tab while another still shows it', async () => {
  const w = world({ records: [sent('a')] });
  w.later(8);
  const one = await w.open();
  const two = await w.open();
  const id = one.getState().notifications[0].id;
  await one.answer(id, 'no_response');
  const first = w.records.get('a').reminder_answered_at;
  w.later(1);
  await two.answer(id, 'dismissed'); // stale: must not push the next reminder back
  assert.equal(w.records.get('a').reminder_answered_at, first);
  assert.deepEqual(names(two), []);
});

test('a stale tab cannot undo a card that already moved on', async () => {
  const w = world({ records: [sent('a')] });
  w.later(40);
  const one = await w.open();
  const two = await w.open();
  const id = one.getState().notifications[0].id;
  w.move('Acme', 'interviewing');
  await two.answer(id, 'ghosted');
  assert.equal(w.records.get('a').stage, 'interviewing');
  assert.deepEqual(names(two), []);
});

test('a real answer still counts from a tab where the reminder was only put off elsewhere', async () => {
  const w = world({ records: [sent('a')] });
  w.later(8);
  const one = await w.open();
  const two = await w.open();
  const id = one.getState().notifications[0].id;
  await one.answer(id, 'dismissed');
  await two.answer(id, 'responded');
  assert.equal(w.records.get('a').stage, 'responded');
});

test('closing a reminder puts it off, it does not silence it for good', async () => {
  const w = world({ records: [sent('a')] });
  w.later(8);
  const s = await w.open();
  await s.answer(s.getState().notifications[0].id, 'dismissed');
  assert.deepEqual(names(await w.open()), []);
  w.later(7);
  assert.deepEqual(names(await w.open()), ['Acme']);
});

test('two due at once: answering one leaves the other', async () => {
  const w = world({ records: [sent('a'), sent('b', { company: 'Beta', messageType: 'linkedin' })] });
  w.later(8);
  const s = await w.open();
  assert.deepEqual(names(s), ['Beta', 'Acme'], 'longest overdue first');
  await s.answer(s.getState().notifications[1].id, 'responded');
  assert.deepEqual(names(s), ['Beta']);
  assert.equal(w.records.get('b').stage, 'sent');
});

test('two answered at the same moment both hold', async () => {
  const w = world({ records: [sent('a'), sent('b', { company: 'Beta' })] });
  w.later(8);
  const s = await w.open();
  await Promise.all(s.getState().notifications.map((n) => s.answer(n.id, 'no_response')));
  assert.deepEqual(names(s), []);
  assert.deepEqual(s.getState().saving, []);
  assert.deepEqual(names(await w.open()), []);
});

test('Clear all puts off every reminder', async () => {
  const w = world({ records: [sent('a'), sent('b', { company: 'Beta' }), sent('c', { company: 'Gamma' })] });
  w.later(8);
  const s = await w.open();
  await s.dismissAll();
  assert.deepEqual(names(await w.open()), []);
});

test('a double click saves once', async () => {
  const w = world({ records: [sent('a')] });
  w.later(8);
  const s = await w.open();
  const id = s.getState().notifications[0].id;
  await Promise.all([s.answer(id, 'no_response'), s.answer(id, 'no_response')]);
  assert.equal(w.writes, 1);
});

test('a slow background check cannot bring back an answered reminder', async () => {
  const w = world({ records: [sent('a')] });
  w.later(8);
  const s = await w.open();
  const id = s.getState().notifications[0].id;
  let release;
  const real = w.db.loadRecords;
  w.db.loadRecords = async () => {
    const old = await real();
    await new Promise((r) => (release = r));
    return old;
  };
  const slow = s.refresh();
  await new Promise((r) => setTimeout(r, 5));
  w.db.loadRecords = real;
  await s.answer(id, 'no_response');
  release();
  await slow;
  assert.deepEqual(names(s), []);
});

test('ghosted check: keep waiting is a long wait, archive ends it', async () => {
  const w = world({ records: [sent('a')] });
  w.later(28);
  let s = await w.open();
  assert.equal(s.getState().notifications[0].type, 'ghosted_check');
  await s.answer(s.getState().notifications[0].id, 'keep_waiting');
  w.later(27);
  assert.deepEqual(names(await w.open()), []);
  w.later(1);
  s = await w.open();
  await s.answer(s.getState().notifications[0].id, 'ghosted');
  assert.equal(w.records.get('a').stage, 'ghosted');
  w.later(100);
  assert.deepEqual(names(await w.open()), []);
});

test('weekly "no response" answers still lead to the ghosted check', async () => {
  const w = world({ records: [sent('a')] });
  const types = [];
  for (let day = 0; day < 40; day++) {
    w.later(1);
    const s = await w.open();
    const n = s.getState().notifications[0];
    if (!n) continue;
    types.push(`${day + 1}:${n.type}`);
    await s.answer(n.id, n.type === 'reminder' ? 'no_response' : 'keep_waiting');
  }
  assert.deepEqual(types, ['7:reminder', '14:reminder', '21:reminder', '28:ghosted_check']);
});

test('"I followed up" restarts both waits', async () => {
  const w = world({ records: [sent('a')] });
  w.later(27);
  const s = await w.open();
  await s.answer(s.getState().notifications[0].id, 'followed_up');
  assert.equal(w.records.get('a').stage, 'sent');
  w.later(6);
  assert.deepEqual(names(await w.open()), []);
  w.later(1);
  const n = (await w.open()).getState().notifications[0];
  assert.equal(n.type, 'reminder');
  assert.equal(n.daysWaiting, 7);
});

test('switched off: nothing is read or asked, and it clears an open tab', async () => {
  const w = world({ records: [sent('a')] });
  w.later(8);
  const one = await w.open();
  const two = await w.open();
  assert.equal(two.getState().popupOpen, true);
  await one.updateSettings({ enabled: false });
  assert.deepEqual(names(one), []);
  const reads = w.recordReads;
  await two.refresh();
  assert.deepEqual(names(two), []);
  assert.equal(two.getState().popupOpen, false);
  assert.deepEqual(names(await w.open()), []);
  assert.equal(w.recordReads, reads);
});

test('off is the default, with no saved settings', async () => {
  const w = world({ settings: null, records: [sent('a')] });
  w.later(100);
  const s = await w.open();
  assert.deepEqual(names(s), []);
  assert.equal(s.getState().loading, false);
});

test('switching off and on keeps earlier answers', async () => {
  const w = world({ records: [sent('a')] });
  w.later(8);
  const s = await w.open();
  await s.answer(s.getState().notifications[0].id, 'no_response');
  await s.updateSettings({ enabled: false });
  await s.updateSettings({ enabled: true });
  assert.deepEqual(names(s), []);
});

test('a failed save keeps the reminder and says so', async () => {
  const w = world({ records: [sent('a')] });
  w.later(8);
  const s = await w.open();
  const id = s.getState().notifications[0].id;
  const log = console.error;
  console.error = () => {};
  w.failWrites = true;
  await s.answer(id, 'no_response');
  await assert.rejects(s.updateSettings({ enabled: false }));
  console.error = log;
  assert.deepEqual(names(s), ['Acme']);
  assert.ok(s.getState().error);
  assert.equal(s.getState().settings.enabled, true);
  w.failWrites = false;
  await s.answer(id, 'no_response');
  assert.deepEqual(names(s), []);
  assert.equal(s.getState().error, null);
});

test('the pop-up shows once per newly due reminder, not on every visit', async () => {
  const w = world({ records: [sent('a'), sent('b', { company: 'Beta', createdAt: new Date(START + 2 * DAY), updatedAt: null, last_interaction_date: null })] });
  w.later(8);
  const s = await w.open();
  assert.equal(s.getState().popupOpen, true);
  await s.closePopup();
  assert.equal((await w.open()).getState().popupOpen, false);
  assert.deepEqual(names(await w.open()), ['Acme'], 'still in the bell');
  w.later(2);
  assert.equal((await w.open()).getState().popupOpen, true, 'Beta came due');
  assert.equal(w.settings.enabled, true, 'closing it leaves the settings alone');
});

test('a background check does not reset unsaved settings edits', async () => {
  const w = world({ records: [] });
  const s = await w.open();
  const before = s.getState().settings;
  await s.refresh();
  assert.equal(s.getState().settings, before);
});

test('a deleted conversation goes away, and missing dates or names are safe', async () => {
  const w = world({ records: [sent('a'), { id: 'x', stage: 'sent' }] });
  w.later(8);
  const s = await w.open();
  assert.deepEqual(names(s), ['Acme']);
  const id = s.getState().notifications[0].id;
  w.records.delete('a');
  await s.answer(id, 'responded');
  assert.deepEqual(names(s), []);
  const noName = dueReminders([sent('n', { founderName: '', company: '' })], ON, START + 8 * DAY);
  assert.match(noName[0].message, /this contact/);
});

test('changes are announced to other tabs', async () => {
  let heard = 0;
  const channel = openOutreachChannel(() => heard++);
  const otherTab = openOutreachChannel(() => {});
  otherTab.announce();
  await new Promise((r) => setTimeout(r, 50));
  channel.close();
  otherTab.close();
  assert.equal(heard, 1);
});

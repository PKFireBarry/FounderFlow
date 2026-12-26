// Follow-up reminders for the outreach board.
//
// Everything that decides whether to ask "did they respond?" lives here, with no
// React or Firestore imports, so it can be tested on its own (see
// tests/followups.test.mjs, run with `node --test tests/followups.test.mjs`).
//
// How it works:
// - One reminder per conversation, not per message. A conversation is every
//   outreach record for the same founder and company, by email and on LinkedIn.
//   Its stage is the newest record's stage.
// - Only conversations still in "sent" are asked about. The outreach board has a
//   separate card for each channel, so a reply noted on the other channel's card
//   since the last message counts too.
// - Every answer is saved on the outreach records themselves, so it holds after
//   a reload and in other tabs and on other devices.
// - "No response yet" (or closing a reminder) starts a new wait. It is asked
//   again only once that wait is over.

export interface FollowupSettings {
  emailReminderFrequency: number; // days
  linkedinReminderFrequency: number; // days
  emailGhostedThreshold: number; // days
  linkedinGhostedThreshold: number; // days
  enabled: boolean;
}

export const DEFAULT_SETTINGS: FollowupSettings = {
  emailReminderFrequency: 7, // weekly
  linkedinReminderFrequency: 3, // every 3 days
  emailGhostedThreshold: 28, // 4 weeks
  linkedinGhostedThreshold: 14, // 2 weeks
  enabled: false, // Disabled by default - users must opt-in
};

export interface FollowupRecord {
  id: string;
  founderName?: string;
  company?: string;
  messageType?: string;
  stage?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  last_interaction_date?: unknown;
  reminder_answered_at?: unknown;
}

export type FollowupAnswer =
  | 'responded' // they replied
  | 'ghosted' // give up on it
  | 'followed_up' // I just wrote to them again
  | 'no_response' // nothing yet
  | 'keep_waiting' // not ghosted, still waiting
  | 'dismissed'; // closed without answering

export interface Reminder {
  id: string; // the conversation's key
  type: 'reminder' | 'ghosted_check';
  title: string;
  message: string;
  founderName: string;
  company: string;
  messageType: 'email' | 'linkedin';
  daysWaiting: number;
  dueAt: Date;
  actions: { id: FollowupAnswer; label: string; primary: boolean }[];
}

const DAY = 24 * 60 * 60 * 1000;

// Accepts Firestore Timestamps, Dates, ISO strings and numbers. Returns null for
// anything that isn't a real date.
export function toMillis(value: unknown): number | null {
  if (value == null) return null;
  const v = value as { toMillis?: () => number; toDate?: () => Date };
  const ms =
    typeof v.toMillis === 'function' ? v.toMillis()
    : typeof v.toDate === 'function' ? v.toDate().getTime()
    : new Date(value as string | number | Date).getTime();
  return Number.isFinite(ms) ? ms : null;
}

function latest(values: unknown[]): number | null {
  const times = values.map(toMillis).filter((t): t is number => t !== null);
  return times.length ? Math.max(...times) : null;
}

export function conversationKey(record: FollowupRecord): string {
  return `${record.founderName ?? ''}-${record.company ?? ''}`;
}

// Groups records into conversations, newest record first in each.
export function groupConversations(records: FollowupRecord[]): Map<string, FollowupRecord[]> {
  const groups = new Map<string, FollowupRecord[]>();
  for (const record of records) {
    const key = conversationKey(record);
    const group = groups.get(key);
    if (group) group.push(record);
    else groups.set(key, [record]);
  }
  for (const group of groups.values()) {
    group.sort((a, b) => (toMillis(b.createdAt) ?? 0) - (toMillis(a.createdAt) ?? 0));
  }
  return groups;
}

const REPLIED = ['responded', 'in_talks', 'interviewing', 'connected', 'rejected'];

// They answered the last message on another channel: its card was moved to a
// stage that means a reply after that message was sent.
function repliedElsewhere(records: FollowupRecord[]): boolean {
  const [newest, ...older] = records;
  const sentAt = latest([newest.createdAt, newest.last_interaction_date]) ?? 0;
  return older.some(
    (r) => r.messageType !== newest.messageType && REPLIED.includes(r.stage ?? '') && (toMillis(r.updatedAt) ?? 0) > sentAt
  );
}

// The reminder that is due now for one conversation, or null.
export function reminderFor(
  key: string,
  records: FollowupRecord[],
  settings: FollowupSettings,
  now: number
): Reminder | null {
  const newest = records[0];
  if (!newest || newest.stage !== 'sent' || repliedElsewhere(records)) return null;

  // When the current wait began: the last message, follow-up or card move.
  const waitingSince = latest(
    records.flatMap((r) => [r.createdAt, r.last_interaction_date, r.updatedAt])
  );
  if (waitingSince === null) return null;

  const messageType = newest.messageType === 'linkedin' ? 'linkedin' : 'email';
  const every =
    DAY * (messageType === 'email' ? settings.emailReminderFrequency : settings.linkedinReminderFrequency);
  const ghostedAfter =
    DAY * (messageType === 'email' ? settings.emailGhostedThreshold : settings.linkedinGhostedThreshold);

  const answeredAt = latest(records.map((r) => r.reminder_answered_at));
  let dueAt: number;
  if (answeredAt === null || answeredAt < waitingSince) {
    dueAt = waitingSince + Math.min(every, ghostedAfter);
  } else if (answeredAt - waitingSince >= ghostedAfter) {
    // Already asked whether they were ghosted, and they chose to keep waiting.
    dueAt = answeredAt + Math.max(every, ghostedAfter);
  } else {
    dueAt = answeredAt + every;
  }
  if (now < dueAt) return null;

  const founderName = newest.founderName ?? '';
  const company = newest.company ?? '';
  const who = founderName && company ? `${founderName} at ${company}` : founderName || company || 'this contact';
  const daysWaiting = Math.floor((now - waitingSince) / DAY);
  const since = `It's been ${daysWaiting} day${daysWaiting === 1 ? '' : 's'} since you last reached out to ${who}.`;
  const base = { id: key, founderName, company, messageType, daysWaiting, dueAt: new Date(dueAt) } as const;

  if (now - waitingSince >= ghostedAfter) {
    return {
      ...base,
      type: 'ghosted_check',
      title: 'No response received',
      message: `${since} Were you ghosted?`,
      actions: [
        { id: 'ghosted', label: 'Yes, archive it', primary: true },
        { id: 'followed_up', label: 'I followed up', primary: false },
        { id: 'keep_waiting', label: 'No, keep waiting', primary: false },
      ],
    };
  }
  return {
    ...base,
    type: 'reminder',
    title: `Follow up on ${messageType === 'email' ? 'email' : 'LinkedIn'} outreach`,
    message: `${since} Did they respond? If not, now is a good time to follow up.`,
    actions: [
      { id: 'responded', label: 'Yes, they responded', primary: true },
      { id: 'followed_up', label: 'I followed up', primary: false },
      { id: 'no_response', label: 'No response yet', primary: false },
    ],
  };
}

// Every reminder due now, longest overdue first.
export function dueReminders(records: FollowupRecord[], settings: FollowupSettings, now: number): Reminder[] {
  if (!settings.enabled) return [];
  const due: Reminder[] = [];
  for (const [key, group] of groupConversations(records)) {
    const reminder = reminderFor(key, group, settings, now);
    if (reminder) due.push(reminder);
  }
  return due.sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime());
}

// What an answer writes to a record of the conversation.
export function fieldsForAnswer(answer: FollowupAnswer, timestamp: unknown): Record<string, unknown> {
  const saved = { reminder_answer: answer, reminder_answered_at: timestamp };
  if (answer === 'responded' || answer === 'ghosted') {
    return { ...saved, stage: answer, updatedAt: timestamp, last_interaction_date: timestamp };
  }
  if (answer === 'followed_up') return { ...saved, last_interaction_date: timestamp };
  return saved;
}

function readSettings(saved: Record<string, unknown> | null): FollowupSettings {
  const settings = { ...DEFAULT_SETTINGS };
  if (!saved) return settings;
  if (typeof saved.enabled === 'boolean') settings.enabled = saved.enabled;
  for (const key of [
    'emailReminderFrequency',
    'linkedinReminderFrequency',
    'emailGhostedThreshold',
    'linkedinGhostedThreshold',
  ] as const) {
    const days = saved[key];
    if (typeof days === 'number' && days > 0) settings[key] = days;
  }
  return settings;
}

function sameSettings(a: FollowupSettings, b: FollowupSettings): boolean {
  return (Object.keys(a) as (keyof FollowupSettings)[]).every((key) => a[key] === b[key]);
}

// The database calls the store needs, for one signed-in user.
export interface FollowupDb {
  loadSettings(): Promise<Record<string, unknown> | null>;
  saveSettings(fields: Record<string, unknown>): Promise<void>; // merges
  loadRecords(): Promise<FollowupRecord[]>;
  updateRecord(id: string, fields: Record<string, unknown>): Promise<void>;
  timestamp(): unknown;
}

export interface FollowupState {
  settings: FollowupSettings;
  loading: boolean; // true until the settings have been read once
  notifications: Reminder[];
  saving: string[]; // conversations with an answer being saved
  error: string | null;
  popupOpen: boolean;
}

export const INITIAL_STATE: FollowupState = {
  settings: DEFAULT_SETTINGS,
  loading: true,
  notifications: [],
  saving: [],
  error: null,
  popupOpen: false,
};

export type FollowupStore = ReturnType<typeof createFollowupStore>;

// One of these exists per signed-in user and page; the bell, the pop-up and the
// settings form all read from it.
export function createFollowupStore({
  db,
  now = Date.now,
  onSaved = () => {},
}: {
  db: FollowupDb;
  now?: () => number;
  onSaved?: () => void; // tells other tabs and the board that something changed
}) {
  let state = INITIAL_STATE;
  const listeners = new Set<() => void>();
  // Bumped by every read and write, so a slow read that started before an answer
  // was saved can't bring the answered reminder back.
  let version = 0;
  let popupChecked = false;

  const set = (patch: Partial<FollowupState>) => {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  };

  const show = (records: FollowupRecord[], settings: FollowupSettings) => {
    const notifications = dueReminders(records, settings, now());
    set({ notifications, popupOpen: state.popupOpen && notifications.length > 0 });
  };

  async function refresh(): Promise<void> {
    const mine = ++version;
    try {
      const saved = await db.loadSettings();
      if (mine !== version) return;
      const loaded = readSettings(saved);
      // Keep the same object when nothing changed, so unsaved edits in the
      // settings form aren't reset by a background refresh.
      const settings = sameSettings(loaded, state.settings) ? state.settings : loaded;
      set({ settings, loading: false });
      if (!settings.enabled) {
        popupChecked = false;
        set({ notifications: [], popupOpen: false });
        return;
      }

      const records = await db.loadRecords();
      if (mine !== version) return;
      show(records, settings);

      // The pop-up opens on arrival, and only for reminders that came due since
      // it was last closed. After that the bell keeps the count.
      if (!popupChecked) {
        popupChecked = true;
        const seenAt = toMillis(saved?.popupSeenAt) ?? 0;
        if (state.notifications.some((n) => n.dueAt.getTime() > seenAt)) set({ popupOpen: true });
      }
    } catch (error) {
      console.error('Error loading follow-up reminders:', error);
      if (mine === version) set({ loading: false });
    }
  }

  async function answerAll(ids: string[], answer: FollowupAnswer): Promise<void> {
    const wanted = ids.filter((id) => !state.saving.includes(id));
    if (wanted.length === 0) return;
    set({ saving: [...state.saving, ...wanted], error: null });
    version++;
    try {
      // Look again first: it may have been answered or moved somewhere else.
      const groups = groupConversations(await db.loadRecords());
      const time = now();
      const writes: Promise<void>[] = [];
      for (const id of wanted) {
        const group = groups.get(id);
        if (!group || group[0].stage !== 'sent' || repliedElsewhere(group)) continue;
        const onlyWaits = answer === 'no_response' || answer === 'keep_waiting' || answer === 'dismissed';
        if (onlyWaits && !reminderFor(id, group, state.settings, time)) continue;
        const fields = fieldsForAnswer(answer, db.timestamp());
        const { reminder_answer, reminder_answered_at } = fields;
        // Every message in the conversation, except that a card on the other
        // channel that is already past "sent" stays in the stage it has reached.
        writes.push(...group.map((record) => {
          const keepsStage = 'stage' in fields && record.messageType !== group[0].messageType && record.stage !== 'sent';
          return db.updateRecord(record.id, keepsStage ? { reminder_answer, reminder_answered_at } : fields);
        }));
      }
      const results = await Promise.allSettled(writes);
      const failed = results.find((r) => r.status === 'rejected');
      if (failed) throw (failed as PromiseRejectedResult).reason;
      set({ notifications: state.notifications.filter((n) => !wanted.includes(n.id)) });
      if (writes.length) onSaved();
    } catch (error) {
      console.error('Error saving follow-up answer:', error);
      set({ error: "That didn't save. Please try again." });
    } finally {
      set({ saving: state.saving.filter((id) => !wanted.includes(id)) });
    }
    await refresh();
  }

  async function updateSettings(patch: Partial<FollowupSettings>): Promise<void> {
    const settings = readSettings({ ...state.settings, ...patch });
    await db.saveSettings({ ...settings, updatedAt: db.timestamp() });
    set({ settings });
    onSaved();
    await refresh();
  }

  async function closePopup(): Promise<void> {
    set({ popupOpen: false });
    try {
      await db.saveSettings({ popupSeenAt: db.timestamp() });
    } catch (error) {
      console.error('Error saving pop-up state:', error);
    }
  }

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    refresh,
    answer: (id: string, answer: FollowupAnswer) => answerAll([id], answer),
    dismissAll: () => answerAll(state.notifications.map((n) => n.id), 'dismissed'),
    updateSettings,
    closePopup,
  };
}

// --- keeping tabs and the outreach board in step -----------------------------

// Fired on window by anything that changes outreach records on this page.
export const OUTREACH_CHANGED = 'outreach:changed';

// Carries the news to other tabs, and to the outreach board on this page.
export function openOutreachChannel(onChange: () => void): { announce: () => void; close: () => void } {
  if (typeof BroadcastChannel === 'undefined') return { announce: () => {}, close: () => {} };
  const channel = new BroadcastChannel('founderflow-outreach');
  channel.onmessage = onChange;
  return { announce: () => channel.postMessage('changed'), close: () => channel.close() };
}

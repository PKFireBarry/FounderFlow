// How the outreach board turns messages into cards. No React or Firestore
// imports, so it can be tested on its own (see tests/outreach-board.test.mjs).

import { toMillis } from './followups';

export const EMAIL_STAGES = ['sent', 'responded', 'in_talks', 'interviewing', 'rejected'];
export const LINKEDIN_STAGES = ['sent', 'responded', 'connected', 'ghosted'];
const ALL_STAGES = ['sent', 'responded', 'in_talks', 'interviewing', 'connected', 'rejected', 'ghosted'];

export interface BoardMessage {
  id: string;
  channel: string; // 'email' or 'linkedin'
  stage: string;
  name?: string;
  company?: string;
  createdAt?: unknown;
}

export type BoardCard<T extends BoardMessage> = T & { outreachHistory: T[]; outreachCount: number };

/**
 * One card per founder and channel, showing the newest message, with every
 * message behind it as its history. Email and LinkedIn are separate boards with
 * their own stages, so writing on one never touches the card on the other.
 */
export function groupIntoCards<T extends BoardMessage>(messages: T[]): BoardCard<T>[] {
  const groups = new Map<string, T[]>();
  for (const message of messages) {
    const key = JSON.stringify([message.channel, message.name ?? '', message.company ?? '']);
    const group = groups.get(key);
    if (group) group.push(message);
    else groups.set(key, [message]);
  }
  return [...groups.values()].map((group) => {
    group.sort((a, b) => (toMillis(b.createdAt) ?? 0) - (toMillis(a.createdAt) ?? 0));
    return { ...group[0], outreachHistory: group, outreachCount: group.length };
  });
}

/**
 * The columns a board shows: its usual ones, plus any other stage one of its
 * cards is in. A reminder can mark an email ghosted, and moving a card used to
 * move the founder's messages on the other board too, so a card can hold a stage
 * its own board doesn't have. Without a column it would be on no board at all.
 */
export function columnsFor(channel: string, cards: BoardMessage[]): string[] {
  const usual = channel === 'email' ? EMAIL_STAGES : LINKEDIN_STAGES;
  const extra = ALL_STAGES.filter((stage) => !usual.includes(stage) && cards.some((c) => c.channel === channel && c.stage === stage));
  return [...usual, ...extra];
}

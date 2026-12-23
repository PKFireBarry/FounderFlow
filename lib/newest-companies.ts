// Picks the newest real job posts for the homepage cards. No imports, so it can
// run anywhere.

export interface HiringEntry {
  company: string;
  looking_for: string;
  published: string; // "YYYY-MM-DD", another parseable date string, or ""
}

const PLACEHOLDER = /stealth|^\s*(n\s*\/?\s*a|unknown.*|none|null|undefined|tbd|anonymous|confidential|-*)\s*$/i;

export function pickNewestHiring<T extends HiringEntry>(entries: T[], count: number, now = Date.now()): T[] {
  const dated = entries
    .map((entry) => ({ entry, time: Date.parse(entry.published) }))
    .filter(({ entry, time }) =>
      Number.isFinite(time) &&
      time <= now + 2 * 86400000 && // ignore typo dates in the future
      !PLACEHOLDER.test(entry.company ?? '') &&
      !PLACEHOLDER.test(entry.looking_for ?? '')
    )
    // Stable sort: posts from the same day keep the order they arrived in.
    .sort((a, b) => b.time - a.time);

  const seen = new Set<string>();
  const picked: T[] = [];
  for (const { entry } of dated) {
    const key = entry.company.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push(entry);
    if (picked.length === count) break;
  }
  return picked;
}

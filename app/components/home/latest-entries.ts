import { reviveTimestamps } from '@/lib/firebase/user-data';

// Newest directory entries (contact details redacted) and the total count,
// from the server. The homepage used to read Firestore directly.
export async function fetchLatestEntries(n: number) {
  const res = await fetch(`/api/public/latest-founders?limit=${n}`);
  if (!res.ok) throw new Error(`latest-founders failed: ${res.status}`);
  const json = await res.json();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const entries = reviveTimestamps(json.entries ?? []) as any[];
  return {
    totalCount: Number(json.totalCount ?? 0),
    docs: entries.map((e) => ({ id: e.id as string, data: () => e })),
  };
}

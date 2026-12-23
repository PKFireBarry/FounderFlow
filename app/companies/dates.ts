// Listing dates are handled as whole days since 1970 (UTC), so "is this role
// recent?" is one subtraction. 0 means the listing has no usable date.

export const HIRING_NOW_DAYS = 30;
const DAY_MS = 86_400_000;

export const todayDay = () => Math.floor(Date.now() / DAY_MS);

export function dayOf(published: string): number {
  const time = Date.parse(published);
  if (!Number.isFinite(time) || time <= 0) return 0;
  const day = Math.floor(time / DAY_MS);
  return day > todayDay() + 2 ? 0 : day; // typo dates in the future
}

export const isoDay = (day: number) => (day ? new Date(day * DAY_MS).toISOString().slice(0, 10) : '');

export const isRecent = (day: number, today: number) => day > 0 && today - day <= HIRING_NOW_DAYS;

export function formatDay(day: number): string {
  return new Date(day * DAY_MS).toLocaleDateString('en-US', {
    year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC',
  });
}

export function ageText(day: number, today: number): string {
  const days = Math.max(0, today - day);
  if (days === 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days <= HIRING_NOW_DAYS) return `${days} days ago`;
  if (days < 365) {
    const months = Math.max(1, Math.floor(days / 30.4));
    return `${months} month${months === 1 ? '' : 's'} ago`;
  }
  const years = Math.floor(days / 182.5) / 2;
  return years === 1 ? '1 year ago' : `${years} years ago`;
}

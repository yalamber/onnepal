/**
 * "The week in numbers": how the figures the site keeps day by day moved
 * over seven days. Pure, and tested. It says only what the stored days
 * show: a change is from the figure seven days before the latest (or the
 * nearest one before that, up to ten days back), each with its date; with
 * less history than that there is no change to report, never a change over
 * fewer days dressed as a week's.
 */
export interface DayPoint { day: string; value: number }

const DAY_MS = 86_400_000;
const at = (day: string) => { const [y, m, d] = day.split('-').map(Number); return Date.UTC(y, m - 1, d); };

/** A calendar day moved by whole days. */
export function addDays(day: string, n: number): string {
  return new Date(at(day) + n * DAY_MS).toISOString().slice(0, 10);
}

/** "5 December". */
export function dayWords(day: string): string {
  return new Date(at(day)).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const usable = (p: DayPoint | null | undefined): p is DayPoint => !!p && /^\d{4}-\d{2}-\d{2}$/.test(p.day) && typeof p.value === 'number' && Number.isFinite(p.value);

export interface WeekChange { latest: DayPoint; earlier: DayPoint; change: number; pct: number | null }

/**
 * The latest figure (today's, or up to two days old: markets close) against
 * the one seven days before it, or the nearest earlier one up to ten days
 * before. Null when either is missing.
 */
export function weekChange(points: readonly DayPoint[], today: string): WeekChange | null {
  const sorted = points.filter(usable).filter((p) => p.day <= today).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  const latest = sorted.at(-1);
  if (!latest || latest.day < addDays(today, -2)) return null;
  const [from, to] = [addDays(latest.day, -10), addDays(latest.day, -7)];
  const earlier = sorted.filter((p) => p.day >= from && p.day <= to).at(-1);
  if (!earlier) return null;
  const change = round2(latest.value - earlier.value);
  return { latest, earlier, change, pct: earlier.value === 0 ? null : round2((change / Math.abs(earlier.value)) * 100) };
}

/** The mean of the figures from one day to another, both included; null with fewer than five days of them. */
export function meanOver(points: readonly DayPoint[], from: string, to: string): { mean: number; days: number } | null {
  const inside = points.filter(usable).filter((p) => p.day >= from && p.day <= to);
  if (inside.length < 5) return null;
  return { mean: round2(inside.reduce((sum, p) => sum + p.value, 0) / inside.length), days: inside.length };
}

/** "5 Dec". */
export function dayShort(day: string): string {
  return new Date(at(day)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/** For a narrow place: "down 0.6% since 5 Dec", "up 2.9% since 4 Dec", "unchanged since 5 Dec". Null when there is no percentage to give. */
export function shortChange(c: WeekChange | null): string | null {
  if (!c || c.pct == null) return null;
  const since = `since ${dayShort(c.earlier.day)}`;
  if (Math.abs(c.pct) < 0.05) return `unchanged ${since}`;
  return `${c.pct > 0 ? 'up' : 'down'} ${Math.abs(c.pct).toFixed(1)}% ${since}`;
}

/** "down रू 2.03 (1.4%)", "up रू 7,300 (2.9%)", "unchanged". `amount` writes a positive figure in its unit. */
export function changeWords(c: Pick<WeekChange, 'change' | 'pct'>, amount: (n: number) => string): string {
  if (Math.abs(c.change) < 0.005) return 'unchanged';
  const share = c.pct == null ? '' : ` (${Math.abs(c.pct).toFixed(1)}%)`;
  return `${c.change > 0 ? 'up' : 'down'} ${amount(Math.abs(c.change))}${share}`;
}

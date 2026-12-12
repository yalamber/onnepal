/**
 * A year of sunrise, sunset and moon phases for a town in Nepal: for the
 * /sun page. Pure, built on the tested formulas in sun-moon.ts; days are
 * Nepal's calendar days and times Nepal's clock.
 */
import { nextPhase, sunTimes } from './sun-moon';

export const SUN_YEARS = { first: 2020, last: 2035 } as const;

export interface SunRow { date: string; sunrise: number | null; sunset: number | null; daylightMinutes: number | null }

const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** The 1st and the 15th of every month. */
export function sunYear(year: number, lat: number, lon: number): SunRow[] {
  const out: SunRow[] = [];
  for (let m = 1; m <= 12; m++) for (const d of [1, 15]) {
    const date = iso(year, m, d);
    out.push({ date, ...pick(sunTimes(date, lat, lon)) });
  }
  return out;
}

const pick = (t: ReturnType<typeof sunTimes>) => ({ sunrise: t.sunrise, sunset: t.sunset, daylightMinutes: t.daylightMinutes });

/** The longest and shortest days of the year, and the earliest sunrise and latest sunset (they fall on different days). */
export function sunExtremes(year: number, lat: number, lon: number) {
  let longest: SunRow | null = null; let shortest: SunRow | null = null; let earliest: SunRow | null = null; let latest: SunRow | null = null;
  const clock = (ms: number) => (ms + (5 * 60 + 45) * 60_000) % 86_400_000;
  for (let m = 1; m <= 12; m++) for (let d = 1; d <= daysIn(year, m); d++) {
    const date = iso(year, m, d);
    const r: SunRow = { date, ...pick(sunTimes(date, lat, lon)) };
    if (r.daylightMinutes == null || r.sunrise == null || r.sunset == null) continue;
    // By the unrounded length: in whole minutes several days around the solstice tie.
    const len = (x: SunRow) => x.sunset! - x.sunrise!;
    if (!longest || len(r) > len(longest)) longest = r;
    if (!shortest || len(r) < len(shortest)) shortest = r;
    if (!earliest || clock(r.sunrise) < clock(earliest.sunrise!)) earliest = r;
    if (!latest || clock(r.sunset) > clock(latest.sunset!)) latest = r;
  }
  return { longest, shortest, earliest, latest };
}

/** Every new and full moon whose instant falls in the year by Nepal's clock, in order. */
export function moonPhasesOf(year: number): Array<{ phase: 'new' | 'full'; at: number }> {
  const npt = (5 * 60 + 45) * 60_000;
  const [start, end] = [Date.UTC(year, 0, 1) - npt, Date.UTC(year + 1, 0, 1) - npt];
  const out: Array<{ phase: 'new' | 'full'; at: number }> = [];
  for (const phase of ['new', 'full'] as const) {
    let t = start - 60_000;
    for (;;) {
      const at = nextPhase(phase, t);
      if (at >= end) break;
      if (at >= start) out.push({ phase, at });
      t = at + 86_400_000;
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

/** A year asked for, kept to the years the page offers. */
export function sunYearAsked(text: string | undefined, current: number): number {
  const n = Number(text);
  return Number.isInteger(n) && n >= SUN_YEARS.first && n <= SUN_YEARS.last ? n : Math.min(Math.max(current, SUN_YEARS.first), SUN_YEARS.last);
}

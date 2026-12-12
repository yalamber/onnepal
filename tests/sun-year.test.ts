import { describe, expect, test } from 'vitest';
import { SUN_YEARS, moonPhasesOf, sunExtremes, sunYear, sunYearAsked } from '@/lib/sun-year';
import { KATHMANDU, nepalClock } from '@/lib/sun-moon';

describe('a year of sun', () => {
  const rows = sunYear(2027, KATHMANDU.lat, KATHMANDU.lon);
  test('the 1st and the 15th of every month', () => {
    expect(rows).toHaveLength(24);
    expect(rows[0].date).toBe('2027-01-01');
    expect(rows[1].date).toBe('2027-01-15');
    expect(rows.at(-1)!.date).toBe('2027-12-15');
  });
  test('Kathmandu: about 10 h 30 of daylight in late December, about 13 h 50 in late June', () => {
    const e = sunExtremes(2027, KATHMANDU.lat, KATHMANDU.lon);
    expect(e.shortest!.date).toMatch(/^2027-12-(2[0-3])$/);
    expect(e.longest!.date).toMatch(/^2027-06-(2[0-3])$/);
    expect(e.shortest!.daylightMinutes!).toBeGreaterThan(10 * 60 + 15);
    expect(e.shortest!.daylightMinutes!).toBeLessThan(10 * 60 + 45);
    expect(e.longest!.daylightMinutes!).toBeGreaterThan(13 * 60 + 35);
    expect(e.longest!.daylightMinutes!).toBeLessThan(14 * 60 + 5);
  });
  test('the earliest sunrise comes before the longest day, the latest sunset after it', () => {
    const e = sunExtremes(2027, KATHMANDU.lat, KATHMANDU.lon);
    expect(e.earliest!.date < e.longest!.date).toBe(true);
    expect(e.latest!.date > e.longest!.date).toBe(true);
    expect(nepalClock(e.earliest!.sunrise!)).toMatch(/^5:0\d am$/);
  });
});

describe('a year of moons', () => {
  const phases = moonPhasesOf(2027);
  test('12 or 13 of each, alternating, in order, all inside the year by Nepal\'s clock', () => {
    const news = phases.filter((p) => p.phase === 'new').length;
    const fulls = phases.filter((p) => p.phase === 'full').length;
    expect(news).toBeGreaterThanOrEqual(12); expect(news).toBeLessThanOrEqual(13);
    expect(fulls).toBeGreaterThanOrEqual(12); expect(fulls).toBeLessThanOrEqual(13);
    for (let i = 1; i < phases.length; i++) {
      expect(phases[i].at).toBeGreaterThan(phases[i - 1].at);
      expect(phases[i].phase).not.toBe(phases[i - 1].phase);
    }
    const npt = (5 * 60 + 45) * 60_000;
    expect(phases[0].at).toBeGreaterThanOrEqual(Date.UTC(2027, 0, 1) - npt);
    expect(phases.at(-1)!.at).toBeLessThan(Date.UTC(2028, 0, 1) - npt);
  });
  test('a known one: the total solar eclipse of 2 August 2027 is at a new moon', () => {
    const aug = phases.find((p) => p.phase === 'new' && new Date(p.at).toISOString().startsWith('2027-08-02'));
    expect(aug).toBeDefined();
  });
});

describe('the year asked for', () => {
  test('within the years offered, otherwise this year, kept inside them', () => {
    expect(sunYearAsked('2030', 2026)).toBe(2030);
    expect(sunYearAsked('1999', 2026)).toBe(2026);
    expect(sunYearAsked('abc', 2026)).toBe(2026);
    expect(sunYearAsked(undefined, 2040)).toBe(SUN_YEARS.last);
  });
});

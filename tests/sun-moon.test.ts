import { describe, expect, test } from 'vitest';
import { KATHMANDU, daylightWords, moonAge, moonLit, moonOn, nepalClock, nepalDay, nepalDayMonth, nextPhase, sunMoonToday, sunTimes } from '@/lib/sun-moon';

const KTM = { lat: 27.7172, lon: 85.324 };
const utc = (s: string) => Date.parse(`${s}:00Z`);
const minutesApart = (a: number, b: number) => Math.abs(a - b) / 60_000;

describe('sunrise and sunset', () => {
  test('Kathmandu at the solstices, to within three minutes of the published times', () => {
    const winter = sunTimes('2025-12-21', KTM.lat, KTM.lon);
    expect(minutesApart(winter.sunrise!, utc('2025-12-21T01:07'))).toBeLessThan(3); // 6:52 am NPT
    expect(minutesApart(winter.sunset!, utc('2025-12-21T11:28'))).toBeLessThan(3); // 5:13 pm
    const summer = sunTimes('2025-06-21', KTM.lat, KTM.lon);
    expect(minutesApart(summer.sunrise!, utc('2025-06-20T23:23'))).toBeLessThan(3); // 5:08 am NPT, the evening before in UTC
    expect(minutesApart(summer.sunset!, utc('2025-06-21T13:17'))).toBeLessThan(3); // 7:02 pm
    expect(nepalClock(summer.sunrise!)).toMatch(/^5:0\d am$/);
    expect(nepalClock(winter.sunset!)).toMatch(/^5:1\d pm$/);
  });
  test('days are longest in June, shortest in December, and about twelve hours at the equinox', () => {
    const june = sunTimes('2026-06-21', KTM.lat, KTM.lon).daylightMinutes!;
    const december = sunTimes('2026-12-21', KTM.lat, KTM.lon).daylightMinutes!;
    const march = sunTimes('2026-03-20', KTM.lat, KTM.lon).daylightMinutes!;
    expect(june).toBeGreaterThan(13 * 60 + 45);
    expect(june).toBeLessThan(14 * 60);
    expect(december).toBeGreaterThan(10 * 60 + 15);
    expect(december).toBeLessThan(10 * 60 + 30);
    expect(Math.abs(march - (12 * 60 + 7))).toBeLessThan(4);
    expect(daylightWords(622)).toBe('10 h 22 min');
    expect(daylightWords(725)).toBe('12 h 05 min');
  });
  test('the sun is highest about noon, a little later in the west of the country than the east', () => {
    const east = sunTimes('2026-12-12', 26.65, 87.99); // Bhadrapur
    const west = sunTimes('2026-12-12', 28.96, 80.18); // Mahendranagar
    expect((west.noon - east.noon) / 60_000).toBeCloseTo((87.99 - 80.18) * 4, 0); // four minutes a degree
    expect(nepalClock(sunTimes('2026-12-12', KTM.lat, KTM.lon).noon)).toMatch(/^11:5\d am$|^12:0\d pm$/);
  });
  test('where the sun does not set or rise, it says so, not a time', () => {
    expect(sunTimes('2026-06-21', 78, 15)).toMatchObject({ sunrise: null, sunset: null, daylightMinutes: 1440 });
    expect(sunTimes('2026-12-21', 78, 15)).toMatchObject({ sunrise: null, sunset: null, daylightMinutes: 0 });
  });
});

describe('the moon', () => {
  test('new and full moons fall within twenty minutes of the published instants', () => {
    const known: Array<['new' | 'full', string, string]> = [
      ['full', '2024-12-14T00:00', '2024-12-15T09:02'],
      ['new', '2024-12-29T00:00', '2024-12-30T22:27'],
      ['full', '2025-01-12T00:00', '2025-01-13T22:27'],
      ['new', '2025-01-28T00:00', '2025-01-29T12:36'],
      ['full', '2025-03-13T00:00', '2025-03-14T06:55'],
      ['new', '2025-03-28T00:00', '2025-03-29T10:58'],
    ];
    for (const [phase, from, at] of known) {
      expect(minutesApart(nextPhase(phase, utc(from)), utc(at)), `${phase} ${at}`).toBeLessThan(20);
    }
  });
  test('lit share and age agree with the phase', () => {
    expect(moonLit(utc('2025-01-13T22:27'))).toBeGreaterThan(0.995);
    expect(moonLit(utc('2025-01-29T12:36'))).toBeLessThan(0.005);
    expect(moonAge(utc('2025-01-21T20:31'))).toBeGreaterThan(265); // about last quarter
    expect(moonAge(utc('2025-01-21T20:31'))).toBeLessThan(275);
  });
  test('a day in Nepal runs from 18:15 UTC the evening before', () => {
    expect(nepalDay('2025-01-14')).toEqual([utc('2025-01-13T18:15'), utc('2025-01-14T18:15')]);
  });
  test('the full moon is named on the Nepal day it falls, with its Nepali name', () => {
    // 13 January 2025, 22:27 UTC is 4:12 am on the 14th in Nepal.
    expect(moonOn('2025-01-14')).toMatchObject({ name: 'Full moon', nameNe: 'पूर्णिमा', litPercent: 100 });
    expect(moonOn('2025-01-13').name).toBe('Waxing gibbous');
    expect(moonOn('2025-01-15').name).toBe('Waning gibbous');
    expect(moonOn('2025-01-29')).toMatchObject({ name: 'New moon', nameNe: 'औंसी' });
    expect(moonOn('2025-02-01').name).toBe('Waxing crescent');
    expect(moonOn('2025-01-25').name).toBe('Waning crescent');
  });
  test('and it says which comes next, new or full, and when', () => {
    const m = moonOn('2025-01-20');
    expect(m.next.phase).toBe('new');
    expect(nepalDayMonth(m.next.at)).toBe('29 January');
    const n = moonOn('2025-02-01');
    expect(n.next.phase).toBe('full');
    expect(nepalDayMonth(n.next.at)).toBe('12 February');
    // On the day of a full moon, "next" looks past it.
    expect(moonOn('2025-01-14').next.phase).toBe('new');
  });
});

describe('today, in words', () => {
  test('for the homepage: Kathmandu on a winter day', () => {
    const t = sunMoonToday('2025-01-20', KATHMANDU.lat, KATHMANDU.lon);
    expect(t.sunrise).toMatch(/^6:5\d am$/);
    expect(t.sunset).toMatch(/^5:3\d pm$/);
    expect(t.daylight).toMatch(/^10 h [34]\d min$/);
    expect(t.moonName).toBe('Waning gibbous');
    expect(t.moonNext).toBe('new moon on 29 January');
  });
  test('the far west sees the sun about twenty minutes after the east', () => {
    const east = sunMoonToday('2026-12-12', 26.65, 87.99).sun.sunrise!;
    const west = sunMoonToday('2026-12-12', 28.96, 80.18).sun.sunrise!;
    expect((west - east) / 60_000).toBeGreaterThan(30); // further west and further north in winter
    expect((west - east) / 60_000).toBeLessThan(45);
  });
});

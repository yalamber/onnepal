import { describe, expect, it } from 'vitest';
import {
  NEPAL_TZ, callingHours, clockParts, diffFromNepal, diffLabel, diffShort, hourTable, nextChange, offsetLabel, offsetMinutes, timeLabel,
} from '@/lib/nepal-time';
import { DIASPORA_CITIES } from '@/lib/nepal-cities';

const at = (iso: string) => new Date(iso);
const WINTER = at('2026-12-12T06:00:00Z'); // 11:45 in Nepal
const SUMMER = at('2026-07-01T06:00:00Z');

describe('offsetMinutes', () => {
  it('has Nepal at UTC+5:45 all year, with no daylight saving', () => {
    for (let m = 0; m < 12; m++) expect(offsetMinutes(NEPAL_TZ, new Date(Date.UTC(2026, m, 15, 12)))).toBe(345);
    expect(offsetLabel(345)).toBe('UTC+5:45');
  });

  it('knows the zones Nepalis live in, in winter and in summer', () => {
    expect(offsetMinutes('Asia/Qatar', WINTER)).toBe(180);
    expect(offsetMinutes('Asia/Dubai', WINTER)).toBe(240);
    expect(offsetMinutes('Asia/Kolkata', WINTER)).toBe(330);
    expect(offsetMinutes('Asia/Tokyo', WINTER)).toBe(540);
    expect(offsetMinutes('Europe/London', WINTER)).toBe(0);
    expect(offsetMinutes('Europe/London', SUMMER)).toBe(60);
    expect(offsetMinutes('America/New_York', WINTER)).toBe(-300);
    expect(offsetMinutes('America/New_York', SUMMER)).toBe(-240);
    expect(offsetMinutes('Australia/Sydney', WINTER)).toBe(660); // their summer
    expect(offsetMinutes('Australia/Sydney', SUMMER)).toBe(600);
    expect(offsetMinutes('Australia/Brisbane', WINTER)).toBe(600); // Queensland keeps one time
  });

  it('writes offsets the usual way', () => {
    expect(offsetLabel(0)).toBe('UTC');
    expect(offsetLabel(180)).toBe('UTC+3');
    expect(offsetLabel(-300)).toBe('UTC−5');
    expect(offsetLabel(330)).toBe('UTC+5:30');
  });
});

describe('diffFromNepal and diffLabel', () => {
  it('says how far a place is behind or ahead of Nepal', () => {
    expect(diffFromNepal('Asia/Qatar', WINTER)).toBe(-165);
    expect(diffLabel(-165)).toBe('2 hours 45 minutes behind Nepal');
    expect(diffLabel(diffFromNepal('Asia/Kolkata', WINTER))).toBe('15 minutes behind Nepal');
    expect(diffLabel(diffFromNepal('Asia/Tokyo', WINTER))).toBe('3 hours 15 minutes ahead of Nepal');
    expect(diffLabel(diffFromNepal('Europe/London', WINTER))).toBe('5 hours 45 minutes behind Nepal');
    expect(diffLabel(diffFromNepal('Europe/London', SUMMER))).toBe('4 hours 45 minutes behind Nepal');
    expect(diffLabel(diffFromNepal('America/Chicago', WINTER))).toBe('11 hours 45 minutes behind Nepal');
    expect(diffLabel(diffFromNepal('Australia/Sydney', WINTER))).toBe('5 hours 15 minutes ahead of Nepal');
    expect(diffLabel(60)).toBe('1 hour ahead of Nepal');
    expect(diffLabel(-75)).toBe('1 hour 15 minutes behind Nepal');
    expect(diffLabel(0)).toBe('the same time as Nepal');
  });

  it('has a short form for a column headed "against Nepal"', () => {
    expect(diffShort(-165)).toBe('2 hours 45 minutes behind');
    expect(diffShort(195)).toBe('3 hours 15 minutes ahead');
    expect(diffShort(0)).toBe('Same time');
  });
});

describe('clockParts and timeLabel', () => {
  it('reads the clock and the date in a place', () => {
    expect(clockParts(NEPAL_TZ, WINTER)).toEqual({ date: '2026-12-12', hour: 11, minute: 45, second: 0, weekday: 6 });
    expect(clockParts('America/Chicago', WINTER)).toMatchObject({ date: '2026-12-12', hour: 0, minute: 0 });
    expect(clockParts('America/Chicago', at('2026-12-12T05:59:59Z'))).toMatchObject({ date: '2026-12-11', hour: 23, minute: 59, second: 59, weekday: 5 });
    expect(clockParts(NEPAL_TZ, at('2026-12-12T18:15:00Z'))).toMatchObject({ date: '2026-12-13', hour: 0, minute: 0 });
  });

  it('writes a time on a 12-hour clock', () => {
    expect(timeLabel(11, 45)).toBe('11:45 am');
    expect(timeLabel(0, 0)).toBe('12:00 midnight');
    expect(timeLabel(12, 0)).toBe('12:00 noon');
    expect(timeLabel(12, 30)).toBe('12:30 pm');
    expect(timeLabel(0, 5)).toBe('12:05 am');
    expect(timeLabel(23, 59)).toBe('11:59 pm');
  });
});

describe('nextChange', () => {
  it('finds the next time a place moves its clocks, to the minute', () => {
    const london = nextChange('Europe/London', WINTER)!;
    expect(london.at.toISOString()).toBe('2027-03-28T01:00:00.000Z');
    expect(london).toMatchObject({ before: 0, after: 60 });
    const ny = nextChange('America/New_York', SUMMER)!;
    expect(ny.at.toISOString()).toBe('2026-11-01T06:00:00.000Z');
    expect(ny).toMatchObject({ before: -240, after: -300 });
    const sydney = nextChange('Australia/Sydney', WINTER)!;
    expect(sydney.at.toISOString()).toBe('2027-04-03T16:00:00.000Z');
    expect(sydney).toMatchObject({ before: 660, after: 600 });
  });

  it('gives the minute of the change whatever second it is asked from', () => {
    for (const from of ['2026-01-03T21:36:07.777Z', '2027-03-28T00:59:59.999Z', '2027-03-27T01:00:00.001Z']) {
      expect(nextChange('Europe/London', at(from))!.at.toISOString(), from).toBe(from.startsWith('2026') ? '2026-03-29T01:00:00.000Z' : '2027-03-28T01:00:00.000Z');
    }
    // Asked at the very minute of a change, it is the one after.
    expect(nextChange('Europe/London', at('2027-03-28T01:00:00.000Z'))!.at.toISOString()).toBe('2027-10-31T01:00:00.000Z');
  });

  it('finds none where the clocks never move', () => {
    for (const tz of [NEPAL_TZ, 'Asia/Qatar', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Tokyo', 'Australia/Brisbane']) expect(nextChange(tz, WINTER), tz).toBeNull();
  });
});

describe('hourTable', () => {
  it('gives every hour of the day in Nepal with the time there, and the day when it differs', () => {
    const rows = hourTable('Asia/Qatar', WINTER);
    expect(rows).toHaveLength(24);
    expect(rows[0]).toEqual({ nepal: '12:00 midnight', there: '9:15 pm', day: -1, nepalHour: 0, awake: false });
    expect(rows[9]).toEqual({ nepal: '9:00 am', there: '6:15 am', day: 0, nepalHour: 9, awake: false }); // too early there
    expect(rows[10]).toMatchObject({ there: '7:15 am', awake: true });
    const tokyo = hourTable('Asia/Tokyo', WINTER);
    expect(tokyo[21]).toEqual({ nepal: '9:00 pm', there: '12:15 am', day: 1, nepalHour: 21, awake: false });
    const chicago = hourTable('America/Chicago', WINTER);
    expect(chicago[8]).toEqual({ nepal: '8:00 am', there: '8:15 pm', day: -1, nepalHour: 8, awake: true });
  });
});

describe('callingHours', () => {
  it('finds when both places are awake: 7 am to 10 pm in each', () => {
    // Qatar is 2 h 45 behind: 7 am there is 9:45 am in Nepal; Nepal's 10 pm is 7:15 pm there.
    expect(callingHours('Asia/Qatar', WINTER)).toEqual([{ nepalFrom: '9:45 am', nepalTo: '10:00 pm', thereFrom: '7:00 am', thereTo: '7:15 pm', thereDay: 0 }]);
    // Tokyo is 3 h 15 ahead: their 10 pm is 6:45 pm in Nepal.
    expect(callingHours('Asia/Tokyo', WINTER)).toEqual([{ nepalFrom: '7:00 am', nepalTo: '6:45 pm', thereFrom: '10:15 am', thereTo: '10:00 pm', thereDay: 0 }]);
  });

  it('gives two windows where the day wraps round, morning and evening', () => {
    // Chicago is 11 h 45 behind: Nepal's morning is their evening before, Nepal's evening their morning.
    expect(callingHours('America/Chicago', WINTER)).toEqual([
      { nepalFrom: '7:00 am', nepalTo: '9:45 am', thereFrom: '7:15 pm', thereTo: '10:00 pm', thereDay: -1 }, // their evening before
      { nepalFrom: '6:45 pm', nepalTo: '10:00 pm', thereFrom: '7:00 am', thereTo: '10:15 am', thereDay: 0 },
    ]);
  });

  it('has a window for every city we list', () => {
    for (const c of DIASPORA_CITIES) expect(callingHours(c.tz, WINTER).length, c.name).toBeGreaterThan(0);
  });
});

describe('time pages', () => {
  it('give every city abroad a part of the world', async () => {
    const { citiesWithoutRegion, timeCitiesByRegion } = await import('@/lib/time-cities');
    expect(citiesWithoutRegion()).toEqual([]);
    expect(timeCitiesByRegion().reduce((n, g) => n + g.cities.length, 0)).toBe(DIASPORA_CITIES.length);
    expect(timeCitiesByRegion().map((g) => g.region)).toEqual(['The Gulf', 'Asia', 'Europe', 'North America', 'Australia']);
  });

  it('use time zones the runtime knows', () => {
    for (const c of DIASPORA_CITIES) expect(() => offsetMinutes(c.tz, WINTER), c.name).not.toThrow();
  });
});

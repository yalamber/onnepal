import { describe, expect, it } from 'vitest';
import {
  BS_MONTHS, FIRST_BS_YEAR, LAST_PUBLISHED_BS_YEAR, LAST_TABLE_BS_YEAR,
  adToBs, bsToAd, daysInBsMonth, festivalSpans, firstParam, isProvisional, monthFestivals, monthGrid, monthPath,
  neighbours, parseAdIso, parseBsIso, parseMonthSlug, toNpDigits, weekdayOf,
} from '@/lib/calendar/bs';

describe('month lengths', () => {
  it('has the 2083 lengths the published calendar shows', () => {
    const y2083 = Array.from({ length: 12 }, (_, m) => daysInBsMonth(2083, m));
    expect(y2083).toEqual([31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30]);
  });

  it('gives null outside the table', () => {
    expect(daysInBsMonth(FIRST_BS_YEAR - 1, 0)).toBeNull();
    expect(daysInBsMonth(LAST_TABLE_BS_YEAR + 1, 0)).toBeNull();
    expect(daysInBsMonth(2083, 12)).toBeNull();
    expect(daysInBsMonth(2083, -1)).toBeNull();
  });
});

describe('bsToAd', () => {
  // Read from the published calendar for 2083 (see the header of bs.ts).
  it.each([
    [2083, 0, 1, '2026-04-14'],
    [2083, 5, 1, '2026-09-17'],
    [2083, 5, 31, '2026-10-17'],
    [2083, 6, 1, '2026-10-18'],
    [2083, 7, 1, '2026-11-17'],
    [2083, 7, 26, '2026-12-12'],
    [2083, 7, 29, '2026-12-15'],
    [2083, 8, 1, '2026-12-16'],
    [2083, 8, 30, '2027-01-14'],
    [2083, 9, 1, '2027-01-15'],
    [2083, 10, 1, '2027-02-13'],
    [2083, 11, 1, '2027-03-15'],
    [2083, 11, 30, '2027-04-13'],
  ])('%i-%i-%i is %s', (y, m, d, iso) => {
    expect(bsToAd(y, m, d)).toBe(iso);
  });

  it('starts the table at 1 Baisakh 2000 = 14 April 1943', () => {
    expect(bsToAd(2000, 0, 1)).toBe('1943-04-14');
  });

  it('puts earlier new years where they fell', () => {
    expect(bsToAd(2072, 0, 12)).toBe('2015-04-25'); // the Gorkha earthquake, 12 Baisakh 2072
    expect(bsToAd(2080, 0, 1)).toBe('2023-04-14');
    expect(bsToAd(2082, 0, 1)).toBe('2025-04-14');
  });

  it('refuses days a month does not have', () => {
    expect(bsToAd(2083, 7, 30)).toBeNull(); // Mangsir 2083 has 29
    expect(bsToAd(2083, 2, 32)).toBe('2026-07-16');
    expect(bsToAd(2083, 2, 33)).toBeNull();
    expect(bsToAd(2083, 0, 0)).toBeNull();
    expect(bsToAd(1999, 0, 1)).toBeNull();
    expect(bsToAd(2083, 0, 1.5)).toBeNull();
  });
});

describe('adToBs', () => {
  it('is the reverse of bsToAd', () => {
    expect(adToBs('2026-12-12')).toEqual({ year: 2083, month: 7, day: 26 });
    expect(adToBs('2026-04-14')).toEqual({ year: 2083, month: 0, day: 1 });
    expect(adToBs('2026-04-13')).toEqual({ year: 2082, month: 11, day: 30 });
    expect(adToBs('1943-04-14')).toEqual({ year: 2000, month: 0, day: 1 });
  });

  it('round-trips every day of the table', () => {
    let count = 0;
    for (let y = FIRST_BS_YEAR; y <= LAST_TABLE_BS_YEAR; y++) {
      for (let m = 0; m < 12; m++) {
        const n = daysInBsMonth(y, m)!;
        for (const d of [1, 15, n]) {
          const iso = bsToAd(y, m, d)!;
          expect(adToBs(iso)).toEqual({ year: y, month: m, day: d });
          count++;
        }
      }
    }
    expect(count).toBe(91 * 12 * 3);
  });

  it('gives null before and after the table, and for dates that do not exist', () => {
    expect(adToBs('1943-04-13')).toBeNull();
    expect(adToBs(bsToAd(LAST_TABLE_BS_YEAR, 11, daysInBsMonth(LAST_TABLE_BS_YEAR, 11)!)!)).not.toBeNull();
    expect(adToBs('2040-01-01')).toBeNull();
    expect(adToBs('2026-02-30')).toBeNull();
    expect(adToBs('not a date')).toBeNull();
  });
});

describe('weekdayOf', () => {
  it('reads the weekday from the date itself, Sunday as 0', () => {
    expect(weekdayOf('2026-12-12')).toBe(6); // Saturday
    expect(weekdayOf('2026-12-16')).toBe(3); // Wednesday, 1 Poush 2083
    expect(weekdayOf('2026-10-18')).toBe(0); // Sunday, 1 Kartik 2083
  });
});

describe('monthGrid', () => {
  it('lays Poush 2083 out in weeks that start on Sunday', () => {
    const grid = monthGrid(2083, 8)!;
    expect(grid[0].slice(0, 3)).toEqual([null, null, null]);
    expect(grid[0][3]).toEqual({ day: 1, ad: '2026-12-16', weekday: 3 });
    expect(grid.every((w) => w.length === 7)).toBe(true);
    const days = grid.flat().filter(Boolean);
    expect(days).toHaveLength(30);
    expect(days[29]).toEqual({ day: 30, ad: '2027-01-14', weekday: 4 });
    expect(grid.flat().every((c, i) => c === null || c.weekday === i % 7)).toBe(true);
  });

  it('gives null for a month outside the table', () => {
    expect(monthGrid(1999, 0)).toBeNull();
  });
});

describe('parsing', () => {
  it('reads month slugs and numbers', () => {
    expect(parseMonthSlug('poush')).toBe(8);
    expect(parseMonthSlug('Baisakh')).toBe(0);
    expect(parseMonthSlug('9')).toBe(8);
    expect(parseMonthSlug('09')).toBe(8);
    expect(parseMonthSlug('13')).toBeNull();
    expect(parseMonthSlug('0')).toBeNull();
    expect(parseMonthSlug('december')).toBeNull();
    expect(BS_MONTHS).toHaveLength(12);
    expect(new Set(BS_MONTHS.map((m) => m.slug)).size).toBe(12);
  });

  it('reads BS dates written year-month-day', () => {
    expect(parseBsIso('2083-09-01')).toEqual({ year: 2083, month: 8, day: 1 });
    expect(parseBsIso('2083-9-1')).toEqual({ year: 2083, month: 8, day: 1 });
    expect(parseBsIso('2083/09/01')).toEqual({ year: 2083, month: 8, day: 1 });
    expect(parseBsIso('2083-08-30')).toBeNull(); // Mangsir 2083 has 29 days
    expect(parseBsIso('2083-13-01')).toBeNull();
    expect(parseBsIso('83-1-1')).toBeNull();
    expect(parseBsIso('')).toBeNull();
  });

  it('reads AD dates strictly', () => {
    expect(parseAdIso('2026-12-12')).toBe('2026-12-12');
    expect(parseAdIso('2026-2-3')).toBe('2026-02-03');
    expect(parseAdIso('2026-02-30')).toBeNull();
    expect(parseAdIso('12/12/2026')).toBeNull();
  });
});

describe('helpers', () => {
  it('writes Devanagari digits', () => {
    expect(toNpDigits(2083)).toBe('२०८३');
    expect(toNpDigits(9)).toBe('९');
  });

  it('knows which years are not published yet', () => {
    expect(isProvisional(LAST_PUBLISHED_BS_YEAR)).toBe(false);
    expect(isProvisional(LAST_PUBLISHED_BS_YEAR + 1)).toBe(true);
  });

  it('builds month addresses', () => {
    expect(monthPath(2083, 8)).toBe('/calendar/2083/poush');
  });

  it('steps to the months either side, across the year end, and stops at the edges', () => {
    expect(neighbours(2083, 0)).toEqual({ prev: { year: 2082, month: 11 }, next: { year: 2083, month: 1 } });
    expect(neighbours(2082, 11).next).toEqual({ year: 2083, month: 0 });
    expect(neighbours(FIRST_BS_YEAR, 0).prev).toBeNull();
    expect(neighbours(LAST_PUBLISHED_BS_YEAR, 11).next).toBeNull();
  });
});

describe('monthFestivals', () => {
  const list = [
    { slug: 'a', name: 'One day', date: '2026-12-20' },
    { slug: 'b', name: 'Spans in', date: '2026-12-10', endDate: '2026-12-17' },
    { slug: 'c', name: 'Before', date: '2026-12-01' },
    { slug: 'd', name: 'After', date: '2027-01-15' },
  ];

  it('marks every day a festival covers inside the month', () => {
    const map = monthFestivals(2083, 8, list); // 16 Dec 2026 – 14 Jan 2027
    expect(map.get('2026-12-20')?.map((f) => f.slug)).toEqual(['a']);
    expect(map.get('2026-12-16')?.map((f) => f.slug)).toEqual(['b']);
    expect(map.get('2026-12-17')?.map((f) => f.slug)).toEqual(['b']);
    expect(map.has('2026-12-18')).toBe(false);
    expect([...map.values()].flat().some((f) => f.slug === 'c' || f.slug === 'd')).toBe(false);
  });
});

describe('festivalSpans', () => {
  const list = [
    { slug: 'tihar', name: 'Tihar', date: '2026-11-08', endDate: '2026-11-11' },
    { slug: 'one', name: 'One day', date: '2026-10-20' },
    { slug: 'spill', name: 'Starts earlier', date: '2026-10-15', endDate: '2026-10-19' },
    { slug: 'over', name: 'Runs past the end', date: '2026-11-15', endDate: '2026-11-18' },
    { slug: 'out', name: 'Another month', date: '2026-12-25' },
  ];

  it('gives each festival once, with the days it covers in the month, in date order', () => {
    const spans = festivalSpans(2083, 6, list); // Kartik: 18 Oct – 16 Nov 2026
    expect(spans.map((s) => s.festival.slug)).toEqual(['spill', 'one', 'tihar', 'over']);
    expect(spans[2]).toMatchObject({ fromDay: 22, toDay: 25, fromAd: '2026-11-08', toAd: '2026-11-11', beganEarlier: false, continues: false });
    expect(spans[1]).toMatchObject({ fromDay: 3, toDay: 3, fromAd: '2026-10-20', toAd: '2026-10-20' });
  });

  it('says when a festival began before the month or runs past it', () => {
    const spans = festivalSpans(2083, 6, list);
    expect(spans[0]).toMatchObject({ fromDay: 1, toDay: 2, beganEarlier: true, continues: false });
    expect(spans[3]).toMatchObject({ fromDay: 29, toDay: 30, beganEarlier: false, continues: true });
  });

  it('is empty outside the table', () => {
    expect(festivalSpans(1999, 0, list)).toEqual([]);
  });
});

describe('firstParam', () => {
  it('takes one value from a query parameter however it arrives', () => {
    expect(firstParam('2083')).toBe('2083');
    expect(firstParam(['a', 'b'])).toBe('a');
    expect(firstParam([])).toBeUndefined();
    expect(firstParam(undefined)).toBeUndefined();
  });
});

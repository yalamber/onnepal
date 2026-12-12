import { describe, expect, it } from 'vitest';
import { FIRST_AD, LAST_AD, convertAd, convertBs, convertBsText, dayJson, daysBetween, fromToday } from '@/lib/calendar/convert';

describe('convertAd', () => {
  it('converts a Gregorian date', () => {
    const r = convertAd('2026-12-16');
    expect(r).toEqual({ ok: true, from: 'ad', value: { ad: '2026-12-16', bs: { year: 2083, month: 8, day: 1 }, weekday: 3, provisional: false } });
  });

  it('marks years that are not published yet', () => {
    const r = convertAd('2027-06-01');
    expect(r.ok && r.value.bs.year).toBe(2084);
    expect(r.ok && r.value.provisional).toBe(true);
  });

  it('explains what it cannot read or reach', () => {
    expect(convertAd('16/12/2026')).toMatchObject({ ok: false, error: expect.stringContaining('year-month-day') });
    expect(convertAd('1900-01-01')).toMatchObject({ ok: false, error: expect.stringContaining(FIRST_AD) });
    expect(convertAd('2050-01-01')).toMatchObject({ ok: false, error: expect.stringContaining(LAST_AD) });
  });

  it('covers the whole table', () => {
    expect(FIRST_AD).toBe('1943-04-14');
    expect(convertAd(FIRST_AD).ok).toBe(true);
    expect(convertAd(LAST_AD)).toMatchObject({ ok: true, value: { bs: { year: 2090, month: 11 } } });
  });
});

describe('convertBs', () => {
  it('converts a BS date', () => {
    expect(convertBs(2083, 8, 1)).toMatchObject({ ok: true, from: 'bs', value: { ad: '2026-12-16', weekday: 3 } });
  });

  it('says how long the month is when the day does not exist', () => {
    expect(convertBs(2083, 7, 30)).toEqual({ ok: false, from: 'bs', error: 'Mangsir 2083 has 29 days.' });
  });

  it('refuses years outside the table and months that are not months', () => {
    expect(convertBs(1999, 0, 1)).toMatchObject({ ok: false, error: expect.stringContaining('2000') });
    expect(convertBs(2091, 0, 1).ok).toBe(false);
    expect(convertBs(2083, 12, 1)).toMatchObject({ ok: false, error: expect.stringContaining('Baisakh') });
    expect(convertBs(NaN, 0, 1).ok).toBe(false);
  });
});

describe('convertBsText', () => {
  it('reads year-month-day', () => {
    expect(convertBsText('2083-09-01')).toMatchObject({ ok: true, value: { ad: '2026-12-16' } });
    expect(convertBsText(' 2083/9/1 ')).toMatchObject({ ok: true, value: { ad: '2026-12-16' } });
  });

  it('explains a bad one', () => {
    expect(convertBsText('poush 1')).toMatchObject({ ok: false, error: expect.stringContaining('2083-09-01') });
    expect(convertBsText('2083-08-30')).toMatchObject({ ok: false, error: 'Mangsir 2083 has 29 days.' });
    expect(convertBsText('2083-00-10').ok).toBe(false);
  });
});

describe('fromToday', () => {
  it('counts whole days', () => {
    expect(daysBetween('2026-12-12', '2026-12-16')).toBe(4);
    expect(daysBetween('2026-12-16', '2026-12-12')).toBe(-4);
    expect(fromToday('2026-12-12', '2026-12-12')).toBe('today');
    expect(fromToday('2026-12-12', '2026-12-13')).toBe('tomorrow');
    expect(fromToday('2026-12-12', '2026-12-11')).toBe('yesterday');
    expect(fromToday('2026-12-12', '2026-12-16')).toBe('in 4 days');
    expect(fromToday('2026-12-12', '2015-04-25')).toBe('4,249 days ago');
  });
});

describe('dayJson', () => {
  it('writes months 1 to 12 and names in both scripts', () => {
    const r = convertAd('2026-12-16');
    expect(r.ok && dayJson(r.value)).toEqual({
      ad: '2026-12-16', bs: '2083-09-01', bsYear: 2083, bsMonth: 9, bsDay: 1,
      bsMonthName: 'Poush', bsMonthNameNe: 'पुस', weekday: 'Wednesday', weekdayNe: 'बुधबार', provisional: false,
    });
  });
});

import { describe, expect, test } from 'vitest';
import { addAdMonths, addBsMonths, ageOn, ageWords, readAsOf, readBirth } from '@/lib/calendar/age';
import { bsToAd, daysInBsMonth } from '@/lib/calendar/bs';

describe('moving a date by whole months', () => {
  test('Nepali months, across a year\'s end', () => {
    expect(addBsMonths({ year: 2083, month: 0, day: 1 }, 1)).toEqual({ year: 2083, month: 1, day: 1 });
    expect(addBsMonths({ year: 2083, month: 0, day: 1 }, 12)).toEqual({ year: 2084, month: 0, day: 1 });
    expect(addBsMonths({ year: 2083, month: 10, day: 15 }, 3)).toEqual({ year: 2084, month: 1, day: 15 });
    expect(addBsMonths({ year: 2083, month: 1, day: 15 }, -3)).toEqual({ year: 2082, month: 10, day: 15 });
  });
  test('a day the month does not have becomes its last day', () => {
    // Find a 32-day month followed by a shorter one, from the table itself.
    let found: { year: number; month: number } | null = null;
    for (let year = 2070; year <= 2083 && !found; year++) {
      for (let month = 0; month < 11; month++) {
        if (daysInBsMonth(year, month) === 32 && daysInBsMonth(year, month + 1)! < 32) { found = { year, month }; break; }
      }
    }
    expect(found).not.toBeNull();
    const next = daysInBsMonth(found!.year, found!.month + 1)!;
    expect(addBsMonths({ ...found!, day: 32 }, 1)).toEqual({ year: found!.year, month: found!.month + 1, day: next });
  });
  test('outside the calendar\'s table there is no answer', () => {
    expect(addBsMonths({ year: 2090, month: 11, day: 1 }, 1)).toBeNull();
    expect(addBsMonths({ year: 2000, month: 0, day: 1 }, -1)).toBeNull();
  });
  test('English months: 31 January and a month is the last day of February', () => {
    expect(addAdMonths('2023-01-31', 1)).toBe('2023-02-28');
    expect(addAdMonths('2024-01-31', 1)).toBe('2024-02-29');
    expect(addAdMonths('2000-02-29', 12 * 23)).toBe('2023-02-28');
    expect(addAdMonths('2026-11-15', 3)).toBe('2027-02-15');
  });
});

describe('age', () => {
  test('by the Nepali calendar: 1 Baisakh 2083 to 26 Mangsir 2083', () => {
    // 2083 BS began on 14 April 2026; 12 December 2026 is 26 Mangsir.
    const r = ageOn('2026-04-14', '2026-12-12');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.born.bs).toEqual({ year: 2083, month: 0, day: 1 });
    expect(r.value.on.bs).toEqual({ year: 2083, month: 7, day: 26 });
    expect(r.value.bs).toEqual({ years: 0, months: 7, days: 25 });
    expect(r.value.ad).toEqual({ years: 0, months: 7, days: 28 });
    expect(r.value.totalDays).toBe(242);
  });
  test('on the birthday itself the age is whole, and the next birthday is today', () => {
    const born = bsToAd(2073, 7, 26)!;
    const r = ageOn(born, '2026-12-12');
    expect(r.ok && r.value.bs).toEqual({ years: 10, months: 0, days: 0 });
    expect(r.ok && r.value.nextBirthday).toMatchObject({ bs: { year: 2083, month: 7, day: 26 }, ad: '2026-12-12', inDays: 0 });
  });
  test('the day before the birthday: a year less, eleven months and the rest of the month', () => {
    const born = bsToAd(2073, 7, 26)!;
    const r = ageOn(born, bsToAd(2083, 7, 25)!);
    const kartik = daysInBsMonth(2083, 6)!;
    expect(r.ok && r.value.bs).toEqual({ years: 9, months: 11, days: kartik - 26 + 25 });
    expect(r.ok && r.value.nextBirthday).toMatchObject({ bs: { year: 2083, month: 7, day: 26 }, inDays: 1 });
  });
  test('the day after: the next birthday is next year\'s', () => {
    const born = bsToAd(2073, 7, 26)!;
    const r = ageOn(born, bsToAd(2083, 7, 27)!);
    expect(r.ok && r.value.bs).toEqual({ years: 10, months: 0, days: 1 });
    expect(r.ok && r.value.nextBirthday).toMatchObject({ bs: { year: 2084, month: 7, day: 26 }, provisional: true });
  });
  test('by the English calendar', () => {
    const r = ageOn('1993-08-30', '2026-12-12');
    expect(r.ok && r.value.ad).toEqual({ years: 33, months: 3, days: 12 });
    expect(r.ok && r.value.born.weekday).toBe(1); // a Monday
    const leap = ageOn('2000-02-29', '2023-02-27');
    expect(leap.ok && leap.value.ad).toEqual({ years: 22, months: 11, days: 29 });
  });
  test('born today: nothing yet, and a birthday in a year', () => {
    const r = ageOn('2026-12-12', '2026-12-12');
    expect(r.ok && r.value.bs).toEqual({ years: 0, months: 0, days: 0 });
    expect(r.ok && r.value.totalDays).toBe(0);
    expect(r.ok && r.value.nextBirthday).toMatchObject({ bs: { year: 2083, month: 7, day: 26 }, inDays: 0 });
  });
  test('a birthday past the end of the calendar\'s table is not guessed', () => {
    const r = ageOn('2000-01-01', '2034-04-10');
    expect(r.ok).toBe(true);
    expect(r.ok && r.value.nextBirthday).toBeNull();
  });
  test('what cannot be worked out is said in words', () => {
    expect(ageOn('2027-01-01', '2026-12-12')).toEqual({ ok: false, error: 'That date of birth has not come yet.' });
    expect(ageOn('1940-01-01', '2026-12-12')).toMatchObject({ ok: false });
    expect(ageOn('nonsense', '2026-12-12')).toMatchObject({ ok: false });
  });
});

describe('reading the form', () => {
  test('a Nepali date of birth, as the three boxes or written out', () => {
    expect(readBirth({ by: '2050', bm: '5', bd: '15' })).toEqual({ ok: true, ad: bsToAd(2050, 4, 15) });
    expect(readBirth({ born: '2050-05-15' })).toEqual({ ok: true, ad: bsToAd(2050, 4, 15) });
  });
  test('an English date of birth', () => {
    expect(readBirth({ bornad: '1993-08-30' })).toEqual({ ok: true, ad: '1993-08-30' });
  });
  test('nothing asked, and a date that does not exist', () => {
    expect(readBirth({})).toBeNull();
    expect(readBirth({ by: '2050', bm: '13', bd: '1' })).toMatchObject({ ok: false });
    expect(readBirth({ bornad: '1993-02-30' })).toMatchObject({ ok: false });
  });
});

describe('in words', () => {
  test('whole parts only, singular and plural', () => {
    expect(ageWords({ years: 33, months: 3, days: 12 })).toBe('33 years, 3 months and 12 days');
    expect(ageWords({ years: 1, months: 1, days: 1 })).toBe('1 year, 1 month and 1 day');
    expect(ageWords({ years: 10, months: 0, days: 0 })).toBe('10 years');
    expect(ageWords({ years: 0, months: 7, days: 25 })).toBe('7 months and 25 days');
    expect(ageWords({ years: 0, months: 0, days: 0 })).toBe('0 days');
    expect(ageWords({ years: 2, months: 0, days: 5 })).toBe('2 years and 5 days');
  });
});

describe('an age on another day', () => {
  const today = '2026-12-12';
  test('nothing given, or blanks: today', () => {
    expect(readAsOf({}, today)).toEqual({ ok: true, ad: today, isToday: true });
    expect(readAsOf({ on: '  ', onad: '' }, today)).toEqual({ ok: true, ad: today, isToday: true });
  });
  test('a Nepali date, or an English one', () => {
    expect(readAsOf({ on: '2083-01-01' }, today)).toEqual({ ok: true, ad: '2026-04-14', isToday: false });
    expect(readAsOf({ onad: '2027-01-01' }, today)).toEqual({ ok: true, ad: '2027-01-01', isToday: false });
    expect(readAsOf({ onad: today }, today)).toEqual({ ok: true, ad: today, isToday: true });
  });
  test('a date that does not exist says which box is wrong', () => {
    const bad = readAsOf({ on: '2083-13-01' }, today);
    expect(bad.ok).toBe(false);
    expect(!bad.ok && bad.error).toMatch(/^The "as of" date: /);
    expect(readAsOf({ on: 'soon' }, today)).toMatchObject({ ok: false });
  });
  test('the age a form asks for: on 1 Baisakh 2083, someone born on 15 Bhadra 2050', () => {
    const born = bsToAd(2050, 4, 15)!;
    const on = readAsOf({ on: '2083-01-01' }, today);
    const r = ageOn(born, on.ok ? on.ad : '');
    // Bhadra to Baisakh is seven months and the half-month to the 1st: 32 years, 7 months, then the days from 15 Chaitra to 1 Baisakh.
    expect(r.ok && r.value.bs.years).toBe(32);
    expect(r.ok && r.value.bs.months).toBe(7);
    expect(r.ok && r.value.bs.days).toBe(daysInBsMonth(2082, 11)! - 15 + 1);
  });
});

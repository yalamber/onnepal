/**
 * Age from a date of birth, by the Nepali calendar and by the English one.
 * Pure day arithmetic on calendar dates, like the rest of this folder.
 *
 * An age is the whole months from the birth date to the day asked about,
 * as years and months, and the days left over. A birthday on a day its
 * month does not have that year (32 Asar in a year when Asar has 31 days;
 * 29 February) is kept on the month's last day. The two calendars' months
 * are different lengths, so the two ages can differ by a few days: forms
 * that ask for an age by the Nepali calendar want the first.
 */
import { bsToAd, daysInBsMonth, isProvisional, parseAdIso, weekdayOf, type BsDate } from './bs';
import { convertAd, convertBs, convertBsText, daysBetween } from './convert';

export interface AgeParts { years: number; months: number; days: number }

export interface Age {
  born: { ad: string; bs: BsDate; weekday: number };
  on: { ad: string; bs: BsDate };
  /** By the Nepali calendar. */
  bs: AgeParts;
  /** By the English calendar. */
  ad: AgeParts;
  totalDays: number;
  /** The next birthday by the Nepali calendar (today, if it is today); null past the end of the calendar's table. */
  nextBirthday: { bs: BsDate; ad: string; inDays: number; provisional: boolean } | null;
}

export type AgeResult = { ok: true; value: Age } | { ok: false; error: string };

/** A Nepali date moved by whole months; a day the month does not have becomes its last. Null outside the table. */
export function addBsMonths(d: BsDate, n: number): BsDate | null {
  const index = d.year * 12 + d.month + n;
  const year = Math.floor(index / 12);
  const month = index - year * 12;
  const length = daysInBsMonth(year, month);
  return length == null ? null : { year, month, day: Math.min(d.day, length) };
}

/** An English date moved by whole months, the same way. */
export function addAdMonths(adIso: string, n: number): string {
  const [y, m, d] = adIso.split('-').map(Number);
  const index = y * 12 + (m - 1) + n;
  const year = Math.floor(index / 12);
  const month = index - year * 12;
  const length = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return `${String(year).padStart(4, '0')}-${String(month + 1).padStart(2, '0')}-${String(Math.min(d, length)).padStart(2, '0')}`;
}

const parts = (months: number, days: number): AgeParts => ({ years: Math.floor(months / 12), months: months % 12, days });

/** The age of someone born on one day, on another (both English dates, year-month-day). */
export function ageOn(bornAd: string, onAd: string): AgeResult {
  const born = convertAd(bornAd);
  if (!born.ok) return { ok: false, error: born.error };
  const on = convertAd(onAd);
  if (!on.ok) return { ok: false, error: on.error };
  const [b, t] = [born.value, on.value];
  if (b.ad > t.ad) return { ok: false, error: 'That date of birth has not come yet.' };

  // Nepali calendar: the most whole months that do not pass the day asked about.
  let n = (t.bs.year - b.bs.year) * 12 + (t.bs.month - b.bs.month);
  const reached = (months: number): string | null => {
    const d = addBsMonths(b.bs, months);
    return d ? bsToAd(d.year, d.month, d.day) : null;
  };
  let at = reached(n);
  if (at == null || at > t.ad) { n -= 1; at = reached(n); }
  if (at == null) return { ok: false, error: 'That age cannot be worked out from the calendar\'s table.' };

  // English calendar, the same way.
  const [by, bm] = b.ad.split('-').map(Number);
  const [ty, tm] = t.ad.split('-').map(Number);
  let en = (ty - by) * 12 + (tm - bm);
  if (addAdMonths(b.ad, en) > t.ad) en -= 1;

  // The next birthday: this Nepali year's if it has not passed, else next year's.
  const birthdayIn = (year: number) => {
    const length = daysInBsMonth(year, b.bs.month);
    if (length == null) return null;
    const bs = { year, month: b.bs.month, day: Math.min(b.bs.day, length) };
    const ad = bsToAd(bs.year, bs.month, bs.day);
    return ad ? { bs, ad } : null;
  };
  const thisYear = birthdayIn(t.bs.year);
  const next = thisYear && thisYear.ad >= t.ad ? thisYear : birthdayIn(t.bs.year + 1);

  return {
    ok: true,
    value: {
      born: { ad: b.ad, bs: b.bs, weekday: weekdayOf(b.ad) },
      on: { ad: t.ad, bs: t.bs },
      bs: parts(n, daysBetween(at, t.ad)),
      ad: parts(en, daysBetween(addAdMonths(b.ad, en), t.ad)),
      totalDays: daysBetween(b.ad, t.ad),
      nextBirthday: next ? { ...next, inDays: daysBetween(t.ad, next.ad), provisional: isProvisional(next.bs.year) } : null,
    },
  };
}

export interface BirthQuery { born?: string; bornad?: string; by?: string; bm?: string; bd?: string }

/** The date of birth the form was given, as an English date; null when none was. */
export function readBirth(q: BirthQuery): { ok: true; ad: string } | { ok: false; error: string } | null {
  const result = q.bornad ? convertAd(parseAdIso(q.bornad) ?? q.bornad)
    : q.born ? convertBsText(q.born)
    : q.by || q.bm || q.bd ? convertBs(Number(q.by), Number(q.bm) - 1, Number(q.bd))
    : null;
  if (!result) return null;
  return result.ok ? { ok: true, ad: result.value.ad } : { ok: false, error: result.error };
}

export interface AsOfQuery { on?: string; onad?: string }

/**
 * The day an age is asked about: a Nepali date ("2083-01-01"), an English
 * one, or today when the form gives neither. Forms ask for "age on 1 Baisakh".
 */
export function readAsOf(q: AsOfQuery, today: string): { ok: true; ad: string; isToday: boolean } | { ok: false; error: string } {
  const [on, onad] = [q.on?.trim(), q.onad?.trim()];
  if (!on && !onad) return { ok: true, ad: today, isToday: true };
  const result = onad ? convertAd(parseAdIso(onad) ?? onad) : convertBsText(on!);
  if (!result.ok) return { ok: false, error: `The "as of" date: ${result.error.charAt(0).toLowerCase()}${result.error.slice(1)}` };
  return { ok: true, ad: result.value.ad, isToday: result.value.ad === today };
}

/** "33 years, 3 months and 12 days"; parts that are nothing are left out. */
export function ageWords(a: AgeParts): string {
  const count = (n: number, word: string) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;
  const said = [a.years ? count(a.years, 'year') : '', a.months ? count(a.months, 'month') : '', a.days ? count(a.days, 'day') : ''].filter(Boolean);
  if (said.length === 0) return '0 days';
  return said.length === 1 ? said[0] : `${said.slice(0, -1).join(', ')} and ${said.at(-1)}`;
}

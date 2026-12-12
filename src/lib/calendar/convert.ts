import {
  BS_MONTHS, FIRST_BS_YEAR, LAST_TABLE_BS_YEAR, WEEKDAYS,
  adToBs, bsIso, bsToAd, daysInBsMonth, isProvisional, parseAdIso, weekdayOf, type BsDate,
} from './bs';

/** What the converter page and /api/calendar say about one day. */
export interface Conversion {
  ad: string;
  bs: BsDate;
  /** 0 = Sunday. */
  weekday: number;
  /** True when the BS year's official calendar is not published yet: the date can move by a day. */
  provisional: boolean;
}

export type ConversionResult =
  | { ok: true; from: 'ad' | 'bs'; value: Conversion }
  | { ok: false; from: 'ad' | 'bs'; error: string };

export const FIRST_AD = bsToAd(FIRST_BS_YEAR, 0, 1)!;
export const LAST_AD = bsToAd(LAST_TABLE_BS_YEAR, 11, daysInBsMonth(LAST_TABLE_BS_YEAR, 11)!)!;

function conversion(ad: string, bs: BsDate): Conversion {
  return { ad, bs, weekday: weekdayOf(ad), provisional: isProvisional(bs.year) };
}

export function convertAd(text: string): ConversionResult {
  const ad = parseAdIso(text);
  if (!ad) return { ok: false, from: 'ad', error: 'That is not a date. Write it as year-month-day, like 2026-12-16.' };
  const bs = adToBs(ad);
  if (!bs) return { ok: false, from: 'ad', error: `Dates from ${FIRST_AD} to ${LAST_AD} can be converted (${FIRST_BS_YEAR} to ${LAST_TABLE_BS_YEAR} BS).` };
  return { ok: true, from: 'ad', value: conversion(ad, bs) };
}

export function convertBs(year: number, month: number, day: number): ConversionResult {
  if (!Number.isInteger(year) || year < FIRST_BS_YEAR || year > LAST_TABLE_BS_YEAR) {
    return { ok: false, from: 'bs', error: `Years from ${FIRST_BS_YEAR} to ${LAST_TABLE_BS_YEAR} BS can be converted.` };
  }
  const n = daysInBsMonth(year, month);
  if (n == null) return { ok: false, from: 'bs', error: 'Choose a month from Baisakh to Chaitra.' };
  const ad = bsToAd(year, month, day);
  if (!ad) return { ok: false, from: 'bs', error: `${BS_MONTHS[month].en} ${year} has ${n} days.` };
  return { ok: true, from: 'bs', value: conversion(ad, { year, month, day }) };
}

/** A BS date written year-month-day ("2083-09-01"). */
export function convertBsText(text: string): ConversionResult {
  const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(text.trim());
  if (!m) return { ok: false, from: 'bs', error: 'Write the BS date as year-month-day, like 2083-09-01.' };
  return convertBs(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/** Whole days from one date to another (positive when `to` is later). */
export function daysBetween(from: string, to: string): number {
  const t = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((t(to) - t(from)) / 86_400_000);
}

/** "today", "tomorrow", "in 4 days", "12 days ago". */
export function fromToday(today: string, ad: string): string {
  const n = daysBetween(today, ad);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  const count = Math.abs(n).toLocaleString('en-US');
  return n > 0 ? `in ${count} days` : `${count} days ago`;
}

/** The JSON shape of one day in /api/calendar. */
export function dayJson(c: Conversion) {
  return {
    ad: c.ad,
    bs: bsIso(c.bs),
    bsYear: c.bs.year,
    bsMonth: c.bs.month + 1,
    bsDay: c.bs.day,
    bsMonthName: BS_MONTHS[c.bs.month].en,
    bsMonthNameNe: BS_MONTHS[c.bs.month].ne,
    weekday: WEEKDAYS[c.weekday].en,
    weekdayNe: WEEKDAYS[c.weekday].ne,
    provisional: c.provisional,
  };
}

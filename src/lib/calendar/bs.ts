import { dateConfigMap } from 'nepali-date-converter';

/**
 * The Bikram Sambat calendar: month lengths, and dates to and from the
 * Gregorian calendar. Pure day arithmetic on calendar dates, so the result
 * never depends on the clock or time zone of the machine.
 *
 * Month lengths are not a formula. Each year's are set by Nepal's calendar
 * committee and published before the year starts, so a table is the only
 * source. Ours is the one in `nepali-date-converter` (MIT), checked like this
 * in December 2026:
 *  - 2000–2083 and 2087–2090: identical in three independently kept tables
 *    (nepali-date-converter, bikram-sambat, @sbmdkl/nepali-date-converter).
 *  - 2083: every month start read against the published calendar.
 *  - 2084–2086: the three tables disagree, because those years are not
 *    published yet. Dates after LAST_PUBLISHED_BS_YEAR are provisional and
 *    every page that shows one says so.
 *
 * Each April, when the new year's calendar is out: check the new year's
 * twelve month starts against it, then move LAST_PUBLISHED_BS_YEAR.
 */

export const FIRST_BS_YEAR = 2000;
export const LAST_TABLE_BS_YEAR = 2090;
/** The last year whose official calendar is published and checked here. */
export const LAST_PUBLISHED_BS_YEAR = 2083;

export const BS_MONTHS = [
  { slug: 'baisakh', en: 'Baisakh', ne: 'वैशाख' },
  { slug: 'jestha', en: 'Jestha', ne: 'जेठ' },
  { slug: 'ashadh', en: 'Ashadh', ne: 'असार' },
  { slug: 'shrawan', en: 'Shrawan', ne: 'साउन' },
  { slug: 'bhadra', en: 'Bhadra', ne: 'भदौ' },
  { slug: 'ashwin', en: 'Ashwin', ne: 'असोज' },
  { slug: 'kartik', en: 'Kartik', ne: 'कात्तिक' },
  { slug: 'mangsir', en: 'Mangsir', ne: 'मंसिर' },
  { slug: 'poush', en: 'Poush', ne: 'पुस' },
  { slug: 'magh', en: 'Magh', ne: 'माघ' },
  { slug: 'falgun', en: 'Falgun', ne: 'फागुन' },
  { slug: 'chaitra', en: 'Chaitra', ne: 'चैत' },
] as const;

export const WEEKDAYS = [
  { en: 'Sunday', short: 'Sun', ne: 'आइतबार', neShort: 'आइत' },
  { en: 'Monday', short: 'Mon', ne: 'सोमबार', neShort: 'सोम' },
  { en: 'Tuesday', short: 'Tue', ne: 'मङ्गलबार', neShort: 'मङ्गल' },
  { en: 'Wednesday', short: 'Wed', ne: 'बुधबार', neShort: 'बुध' },
  { en: 'Thursday', short: 'Thu', ne: 'बिहीबार', neShort: 'बिही' },
  { en: 'Friday', short: 'Fri', ne: 'शुक्रबार', neShort: 'शुक्र' },
  { en: 'Saturday', short: 'Sat', ne: 'शनिबार', neShort: 'शनि' },
] as const;

export interface BsDate {
  year: number;
  /** 0 = Baisakh. */
  month: number;
  day: number;
}

const DAY_MS = 86_400_000;
/** 1 Baisakh 2000 is 14 April 1943. */
const EPOCH_DAY = Date.UTC(1943, 3, 14) / DAY_MS;

// The table's own key order is Baisakh … Chaitra.
const KEYS = ['Baisakh', 'Jestha', 'Asar', 'Shrawan', 'Bhadra', 'Aswin', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra'] as const;

/**
 * Years where the published calendar differs from the library's table:
 * year → its twelve month lengths. Empty while the two agree.
 */
const CORRECTIONS: Record<number, number[]> = {};

const LENGTHS: number[][] = [];
/** Days from the epoch to 1 Baisakh of each year; one extra entry for the end of the table. */
const YEAR_START: number[] = [0];
for (let y = FIRST_BS_YEAR; y <= LAST_TABLE_BS_YEAR; y++) {
  const row = dateConfigMap[String(y)];
  const lengths = CORRECTIONS[y] ?? KEYS.map((k) => row[k]);
  LENGTHS.push(lengths);
  YEAR_START.push(YEAR_START[YEAR_START.length - 1] + lengths.reduce((a, b) => a + b, 0));
}

const isInt = (n: number) => Number.isInteger(n);

export function daysInBsMonth(year: number, month: number): number | null {
  if (!isInt(year) || !isInt(month) || month < 0 || month > 11) return null;
  return LENGTHS[year - FIRST_BS_YEAR]?.[month] ?? null;
}

const pad = (n: number) => String(n).padStart(2, '0');

function isoOfDay(epochDay: number): string {
  const d = new Date(epochDay * DAY_MS);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** The Gregorian date (YYYY-MM-DD) of a BS date, or null if that day is not in the table. */
export function bsToAd(year: number, month: number, day: number): string | null {
  const n = daysInBsMonth(year, month);
  if (n == null || !isInt(day) || day < 1 || day > n) return null;
  const row = LENGTHS[year - FIRST_BS_YEAR];
  let days = YEAR_START[year - FIRST_BS_YEAR] + day - 1;
  for (let m = 0; m < month; m++) days += row[m];
  return isoOfDay(EPOCH_DAY + days);
}

/** A strict YYYY-MM-DD (one- or two-digit month and day), normalised; null if it is not a real date. */
export function parseAdIso(s: string): string | null {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s.trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = new Date(Date.UTC(y, mo - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null;
  return `${m[1]}-${pad(mo)}-${pad(d)}`;
}

/** The BS date of a Gregorian date (YYYY-MM-DD), or null outside the table. */
export function adToBs(adIso: string): BsDate | null {
  const iso = parseAdIso(adIso);
  if (!iso) return null;
  const [y, mo, d] = iso.split('-').map(Number);
  let days = Date.UTC(y, mo - 1, d) / DAY_MS - EPOCH_DAY;
  if (days < 0 || days >= YEAR_START[YEAR_START.length - 1]) return null;
  let i = 0;
  while (days >= YEAR_START[i + 1]) i++;
  days -= YEAR_START[i];
  let month = 0;
  while (days >= LENGTHS[i][month]) { days -= LENGTHS[i][month]; month++; }
  return { year: FIRST_BS_YEAR + i, month, day: days + 1 };
}

/** 0 = Sunday. */
export function weekdayOf(adIso: string): number {
  const [y, m, d] = adIso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export interface GridDay { day: number; ad: string; weekday: number }

/** The month as weeks of seven cells, Sunday first; null where the week belongs to another month. */
export function monthGrid(year: number, month: number): (GridDay | null)[][] | null {
  const n = daysInBsMonth(year, month);
  if (n == null) return null;
  const first = weekdayOf(bsToAd(year, month, 1)!);
  const cells: (GridDay | null)[] = Array.from({ length: first }, () => null);
  for (let day = 1; day <= n; day++) {
    const ad = bsToAd(year, month, day)!;
    cells.push({ day, ad, weekday: (first + day - 1) % 7 });
  }
  while (cells.length % 7) cells.push(null);
  const weeks: (GridDay | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** A month from its name in an address ("poush") or its number ("9"); 0-based. */
export function parseMonthSlug(s: string): number | null {
  const v = s.trim().toLowerCase();
  const i = BS_MONTHS.findIndex((m) => m.slug === v);
  if (i >= 0) return i;
  if (/^\d{1,2}$/.test(v)) {
    const n = Number(v);
    return n >= 1 && n <= 12 ? n - 1 : null;
  }
  return null;
}

/** A BS date written year-month-day ("2083-09-01", "2083/9/1"); null unless that day exists. */
export function parseBsIso(s: string): BsDate | null {
  const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(s.trim());
  if (!m) return null;
  const date = { year: Number(m[1]), month: Number(m[2]) - 1, day: Number(m[3]) };
  return bsToAd(date.year, date.month, date.day) ? date : null;
}

const NP_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
export function toNpDigits(n: number | string): string {
  return String(n).replace(/\d/g, (c) => NP_DIGITS[Number(c)]);
}

/** True for years whose official calendar is not published yet: their dates can move by a day. */
export function isProvisional(year: number): boolean {
  return year > LAST_PUBLISHED_BS_YEAR;
}

export function monthPath(year: number, month: number): string {
  return `/calendar/${year}/${BS_MONTHS[month].slug}`;
}

/** "2083-09-01", the way BS dates are written in addresses and the API. */
export function bsIso(d: BsDate): string {
  return `${d.year}-${pad(d.month + 1)}-${pad(d.day)}`;
}

/** "1 Poush 2083". */
export function bsLabel(d: BsDate): string {
  return `${d.day} ${BS_MONTHS[d.month].en} ${d.year}`;
}

/** "१ पुस २०८३". */
export function bsLabelNe(d: BsDate): string {
  return `${toNpDigits(d.day)} ${BS_MONTHS[d.month].ne} ${toNpDigits(d.year)}`;
}

/** "16 December 2026". */
export function adLabel(adIso: string): string {
  return new Date(`${adIso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** The months before and after, within the pages we publish (2000 to the last published year). */
export function neighbours(year: number, month: number): { prev: { year: number; month: number } | null; next: { year: number; month: number } | null } {
  const prev = month > 0 ? { year, month: month - 1 } : { year: year - 1, month: 11 };
  const next = month < 11 ? { year, month: month + 1 } : { year: year + 1, month: 0 };
  return {
    prev: prev.year >= FIRST_BS_YEAR ? prev : null,
    next: next.year <= LAST_PUBLISHED_BS_YEAR ? next : null,
  };
}

export interface DatedThing { slug: string; name: string; date: string; endDate?: string }

/** Festivals by the Gregorian day they fall on, for the days of one BS month. */
export function monthFestivals<T extends DatedThing>(year: number, month: number, festivals: readonly T[]): Map<string, T[]> {
  const out = new Map<string, T[]>();
  const n = daysInBsMonth(year, month);
  if (n == null) return out;
  for (let day = 1; day <= n; day++) {
    const ad = bsToAd(year, month, day)!;
    const on = festivals.filter((f) => f.date <= ad && ad <= (f.endDate ?? f.date));
    if (on.length) out.set(ad, on);
  }
  return out;
}

export interface FestivalSpan<T> {
  festival: T;
  /** First and last day of this month the festival covers. */
  fromDay: number;
  toDay: number;
  fromAd: string;
  toAd: string;
  /** It started before this month began. */
  beganEarlier: boolean;
  /** It runs on after this month ends. */
  continues: boolean;
}

/** Each festival that touches a BS month, once, with the days of the month it covers. */
export function festivalSpans<T extends DatedThing>(year: number, month: number, festivals: readonly T[]): FestivalSpan<T>[] {
  const n = daysInBsMonth(year, month);
  if (n == null) return [];
  const first = bsToAd(year, month, 1)!;
  const last = bsToAd(year, month, n)!;
  const spans: FestivalSpan<T>[] = [];
  for (const festival of festivals) {
    const end = festival.endDate ?? festival.date;
    if (end < first || festival.date > last) continue;
    const fromAd = festival.date < first ? first : festival.date;
    const toAd = end > last ? last : end;
    spans.push({
      festival, fromAd, toAd,
      fromDay: adToBs(fromAd)!.day,
      toDay: adToBs(toAd)!.day,
      beganEarlier: festival.date < first,
      continues: end > last,
    });
  }
  return spans.sort((a, b) => a.fromDay - b.fromDay || a.toDay - b.toDay);
}

/** One value of a query parameter: a repeated parameter (?ad=a&ad=b) arrives as a list. */
export function firstParam(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

/** Today's civil date in Nepal (YYYY-MM-DD). */
export function kathmanduToday(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kathmandu', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

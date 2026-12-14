/**
 * Tourist arrivals in Nepal and what tourism earns, from the Ministry of Culture, Tourism and Civil Aviation's
 * "Nepal Tourism Statistics" (figures from the Department of Immigration; earnings from Nepal Rastra Bank) and,
 * for the months since its last edition, the Nepal Tourism Board's monthly releases. A committed table
 * (`data.json`, written by scripts/data/build-tourism.ts from the transcriptions in scripts/data/tourism/);
 * pure and tested.
 */
import data from './data.json';

export interface YearArrivals { year: number; total: number; air: number | null; land: number | null; india: number | null; others: number | null; stayDays: number | null }
export interface MonthArrivals { year: number; month: number; arrivals: number; final: boolean }
export interface NationalityArrivals { year: number; country: string; arrivals: number; note?: string }
export interface FiscalEarnings { fiscalYear: string; fiscalYearAd: string; nprMillion: number; nprPerUsd: number; usdMillion: number; partial?: string }

export const TOURISM = data as unknown as {
  built: string;
  edition: string;
  yearly: YearArrivals[];
  monthly: MonthArrivals[];
  nationality: NationalityArrivals[];
  earnings: FiscalEarnings[];
};

export const TOURISM_SOURCE_PAGE = 'https://www.tourism.gov.np/content/711/nepal-tourism-statistics-2025/';
export const NTB_RELEASES = 'https://trade.ntb.gov.np';

export const TOURISM_NOTE = 'Arrivals of foreign visitors as the Department of Immigration counts them: arrivals, not people (someone who comes twice counts twice), and Indian visitors who cross by land are mostly not counted. Earnings are Nepal Rastra Bank’s gross foreign-exchange earnings from travel, by Nepal’s fiscal year (mid-July to mid-July).';
export const PRELIMINARY_NOTE = 'Months since the last edition of Nepal Tourism Statistics are the Nepal Tourism Board’s preliminary figures and will be revised: 2025’s preliminary total was 3,906 lower than the final one.';
export const SOURCE_ERRORS_NOTE = 'Kept as printed: the publication gives the United Kingdom 204,469 arrivals in 2015, ten times its other years and at odds with the 3.8% share it prints beside it (about 20,469); and its nationality rows do not add up to its totals for 2014, 2015, 2016 and 2024.';
export const TOURISM_CHANGES = 'OnNepal transcribed the tables from the PDF, wrote country names in full (U.K. as United Kingdom, U.S.A. as United States) and left out the printed growth rates and shares, which can be worked out from the figures.';

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The latest full year in the publication. */
export function latestYear(): YearArrivals {
  return TOURISM.yearly[TOURISM.yearly.length - 1];
}

export function yearOf(year: number): YearArrivals | undefined {
  return TOURISM.yearly.find((y) => y.year === year);
}

/** Change from one figure to another, as a percentage to one decimal; null without both. */
export function pctChange(from: number | null | undefined, to: number | null | undefined): number | null {
  if (from == null || to == null || from === 0) return null;
  return Math.round(((to - from) / from) * 1000) / 10;
}

/** "up 1.3%", "down 9.8%", "no change". */
export function changeWords(pct: number | null): string {
  if (pct == null) return '';
  if (pct === 0) return 'no change';
  return `${pct > 0 ? 'up' : 'down'} ${Math.abs(pct).toLocaleString('en-US', { maximumFractionDigits: 1 })}%`;
}

/** Each month of a year, in order (empty months are absent). */
export function monthsOf(year: number): MonthArrivals[] {
  return TOURISM.monthly.filter((m) => m.year === year).sort((a, b) => a.month - b.month);
}

/** The months so far of the latest year the monthly figures reach, beside the same months a year earlier. */
export function yearToDate(): { year: number; through: number; arrivals: number; before: number; final: boolean } | null {
  const last = TOURISM.monthly.reduce((a, b) => (b.year > a.year || (b.year === a.year && b.month > a.month) ? b : a), TOURISM.monthly[0]);
  if (!last) return null;
  const now = monthsOf(last.year);
  const then = monthsOf(last.year - 1).filter((m) => m.month <= last.month);
  if (then.length !== now.length) return null;
  return {
    year: last.year, through: last.month,
    arrivals: now.reduce((s, m) => s + m.arrivals, 0), before: then.reduce((s, m) => s + m.arrivals, 0),
    final: now.every((m) => m.final),
  };
}

/** The countries of one year, largest first, without the printed total; "Others" last. */
export function countriesIn(year: number): NationalityArrivals[] {
  return TOURISM.nationality
    .filter((n) => n.year === year && n.country !== 'Total')
    .sort((a, b) => (a.country === 'Others' ? 1 : b.country === 'Others' ? -1 : b.arrivals - a.arrivals));
}

/** The busiest month of a year. */
export function busiestMonth(year: number): MonthArrivals | null {
  return monthsOf(year).reduce<MonthArrivals | null>((a, b) => (!a || b.arrivals > a.arrivals ? b : a), null);
}

/** The highest yearly total before a year, and when. */
export function recordBefore(year: number): YearArrivals | null {
  return TOURISM.yearly.filter((y) => y.year < year).reduce<YearArrivals | null>((a, b) => (!a || b.total > a.total ? b : a), null);
}

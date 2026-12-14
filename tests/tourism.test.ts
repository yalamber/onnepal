import { describe, expect, test } from 'vitest';
import { TOURISM, changeWords, countriesIn, latestYear, monthsOf, pctChange, recordBefore, yearOf, yearToDate } from '@/lib/tourism';
import { datasetTable } from '@/lib/data-csv';

describe('tourist arrivals', () => {
  test('agrees with the publication where it can be checked', () => {
    // Nepal Tourism Statistics 2025, Table 2.1: 2019.
    expect(yearOf(2019)).toMatchObject({ total: 1_197_191, air: 995_884, land: 201_307 });
    expect(yearOf(1964)?.total).toBe(9_526);
    expect(latestYear().year).toBe(2025);
    for (const y of TOURISM.yearly) {
      if (y.air != null && y.land != null) expect(y.air + y.land, String(y.year)).toBe(y.total);
      const months = monthsOf(y.year);
      if (months.length === 12) expect(months.reduce((s, m) => s + m.arrivals, 0), String(y.year)).toBe(y.total);
    }
    // Years run without a gap.
    TOURISM.yearly.forEach((y, i) => { if (i) expect(y.year).toBe(TOURISM.yearly[i - 1].year + 1); });
  });

  test('months past the last edition are marked preliminary, and the ones it holds final', () => {
    for (const m of TOURISM.monthly) expect(m.final, `${m.year}-${m.month}`).toBe(m.year <= latestYear().year);
  });

  test('year to date compares the same months', () => {
    const ytd = yearToDate()!;
    expect(ytd.year).toBe(2026);
    expect(ytd.arrivals).toBe(monthsOf(2026).reduce((s, m) => s + m.arrivals, 0));
    expect(ytd.before).toBe(monthsOf(2025).filter((m) => m.month <= ytd.through).reduce((s, m) => s + m.arrivals, 0));
    expect(ytd.final).toBe(false);
  });

  test('changes and records', () => {
    expect(pctChange(100, 113)).toBe(13);
    expect(pctChange(0, 5)).toBeNull();
    expect(changeWords(-9.8)).toBe('down 9.8%');
    expect(changeWords(0)).toBe('no change');
    expect(recordBefore(2025)).toMatchObject({ year: 2019, total: 1_197_191 });
  });

  test('countries: largest first, "Others" last, no total row', () => {
    const c = countriesIn(2025);
    expect(c[c.length - 1].country).toBe('Others');
    expect(c.some((x) => x.country === 'Total')).toBe(false);
    for (let i = 1; i < c.length - 1; i++) expect(c[i - 1].arrivals).toBeGreaterThanOrEqual(c[i].arrivals);
    expect(TOURISM.nationality.find((n) => n.year === 2015 && n.country === 'United Kingdom')?.note).toMatch(/as printed/);
  });

  test('every table goes to CSV with its notes', () => {
    const data = { note: 'n', preliminary: 'p', sourceErrors: 'e', changes: 'c', ...TOURISM };
    for (const key of ['yearly', 'monthly', 'nationality', 'earnings']) {
      const t = datasetTable('tourism', key, data)!;
      expect(t.rows.length, key).toBeGreaterThan(20);
      expect(t.notes?.map((n) => n[0])).toEqual(['Note', 'Preliminary', 'As printed', 'Changes']);
    }
  });
});

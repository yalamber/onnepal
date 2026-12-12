import { describe, expect, test } from 'vitest';
import {
  NEIGHBOUR_COUNTRIES, NEIGHBOUR_INDICATORS, NEIGHBOURS_NOTE, NEIGHBOURS_PLACE_NOTE, NEIGHBOURS_TABLE_NOTE, NEIGHBOURS_WHO, columnYear, isWholeAnswer, neighboursUrl, ordinal, parseNeighbours, placeWords, rankOf, sortNeighbours,
} from '@/lib/neighbours';
import { WB_INDICATORS, WB_SOCIETY } from '@/lib/open-data-extra';
import { DATASET_SOURCES } from '@/lib/open-data';

const row = (iso3: string, id: string, date: string, value: number | null) => ({ indicator: { id, value: 'x' }, country: { id: iso3.slice(0, 2), value: iso3 }, countryiso3code: iso3, date, value });
const payload = (rows: unknown[]) => [{ page: 1, pages: 1 }, rows];

describe('what is asked for', () => {
  test('Nepal first, then the two countries it borders, then the other members of SAARC, A to Z', () => {
    expect(NEIGHBOUR_COUNTRIES.map((c) => c.iso3)).toEqual(['NPL', 'IND', 'CHN', 'AFG', 'BGD', 'BTN', 'MDV', 'PAK', 'LKA']);
    const others = NEIGHBOUR_COUNTRIES.slice(3).map((c) => c.name);
    expect(others).toEqual([...others].sort());
    // Whose grouping it is, in words: the World Bank's own "South Asia" leaves three of these out.
    for (const name of others) expect(NEIGHBOURS_WHO).toContain(name);
    expect(NEIGHBOURS_WHO).toMatch(/SAARC/);
  });
  test('the indicators are ones the site already shows for Nepal, under the same names', () => {
    const known = new Map([...WB_INDICATORS, ...WB_SOCIETY].map((d) => [d.id, d]));
    expect(NEIGHBOUR_INDICATORS.length).toBe(8);
    for (const d of NEIGHBOUR_INDICATORS) {
      expect(known.get(d.id), d.id).toBeDefined();
      expect(d.label).toBe(known.get(d.id)!.label);
      expect(d.unit).toBe(known.get(d.id)!.unit);
    }
  });
  test('one request, for every country and indicator, over enough years to find a latest value', () => {
    const url = neighboursUrl(new Date('2026-12-12T00:00:00Z'));
    expect(url).toBe('https://api.worldbank.org/v2/country/NPL;IND;CHN;AFG;BGD;BTN;MDV;PAK;LKA/indicator/SP.POP.TOTL;NY.GDP.PCAP.CD;NY.GDP.MKTP.KD.ZG;BX.TRF.PWKR.DT.GD.ZS;SP.DYN.LE00.IN;SH.DYN.MORT;EG.ELC.ACCS.ZS;IT.NET.USER.ZS?source=2&format=json&date=2014:2026&per_page=2000');
    // In January the window moves on a year: the same address for a whole year, which the service answers quickly once it has seen it.
    expect(neighboursUrl(new Date('2027-01-01T00:00:00Z'))).toContain('date=2015:2027');
    // Every row fits in one page: countries × indicators × years.
    expect(NEIGHBOUR_COUNTRIES.length * NEIGHBOUR_INDICATORS.length * 13).toBeLessThanOrEqual(2000);
  });
});

describe('reading the answer', () => {
  const rows = parseNeighbours(payload([
    row('NPL', 'NY.GDP.PCAP.CD', '2025', 1535.88), row('NPL', 'NY.GDP.PCAP.CD', '2024', 1447.3), row('NPL', 'SP.DYN.LE00.IN', '2025', null), row('NPL', 'SP.DYN.LE00.IN', '2024', 70.636),
    row('IND', 'NY.GDP.PCAP.CD', '2025', 2702.5), row('IND', 'SP.DYN.LE00.IN', '2024', 72.2),
    row('AFG', 'NY.GDP.PCAP.CD', '2024', 416.9), row('AFG', 'BX.TRF.PWKR.DT.GD.ZS', '2020', 4.0),
    row('USA', 'NY.GDP.PCAP.CD', '2025', 90000), row('IND', 'XX.NOT.ASKED', '2025', 1),
    row('CHN', 'NY.GDP.PCAP.CD', 'soon', 5), row('CHN', 'NY.GDP.PCAP.CD', '2025', NaN),
    null, 'junk',
  ]));
  const cell = (iso3: string, id: string) => rows.find((r) => r.iso3 === iso3)!.cells[id];

  test('the latest year that has a value, for each country and indicator', () => {
    expect(cell('NPL', 'NY.GDP.PCAP.CD')).toEqual({ value: 1535.88, year: 2025 });
    expect(cell('NPL', 'SP.DYN.LE00.IN')).toEqual({ value: 70.636, year: 2024 });
    expect(cell('AFG', 'BX.TRF.PWKR.DT.GD.ZS')).toEqual({ value: 4, year: 2020 });
  });
  test('every country asked for has a row, in the order asked, with a blank where there is no figure', () => {
    expect(rows.map((r) => r.iso3)).toEqual(NEIGHBOUR_COUNTRIES.map((c) => c.iso3));
    expect(rows[0].name).toBe('Nepal');
    expect(cell('CHN', 'NY.GDP.PCAP.CD')).toBeNull();
    expect(cell('BTN', 'SP.DYN.LE00.IN')).toBeNull();
  });
  test('other countries, other indicators and broken rows are left out', () => {
    expect(rows.find((r) => r.iso3 === 'USA')).toBeUndefined();
    expect(Object.keys(rows[1].cells)).toEqual(NEIGHBOUR_INDICATORS.map((d) => d.id));
  });
  test('an answer that is not rows gives nothing', () => {
    expect(parseNeighbours(null)).toEqual([]);
    expect(parseNeighbours([{ message: [{ id: '120' }] }])).toEqual([]);
    expect(parseNeighbours('<!DOCTYPE html>')).toEqual([]);
  });
  test('a thin answer is not kept: Nepal and most countries must have most of their figures', () => {
    expect(isWholeAnswer(rows)).toBe(false);
    const full = parseNeighbours(payload(NEIGHBOUR_COUNTRIES.flatMap((c) => NEIGHBOUR_INDICATORS.map((d) => row(c.iso3, d.id, '2024', 1)))));
    expect(isWholeAnswer(full)).toBe(true);
    const noNepal = parseNeighbours(payload(NEIGHBOUR_COUNTRIES.filter((c) => c.iso3 !== 'NPL').flatMap((c) => NEIGHBOUR_INDICATORS.map((d) => row(c.iso3, d.id, '2024', 1)))));
    expect(isWholeAnswer(noNepal)).toBe(false);
    expect(isWholeAnswer([])).toBe(false);
    // Nepal whole, but only three other countries: not kept.
    const few = parseNeighbours(payload(NEIGHBOUR_COUNTRIES.slice(0, 4).flatMap((c) => NEIGHBOUR_INDICATORS.map((d) => row(c.iso3, d.id, '2024', 1)))));
    expect(isWholeAnswer(few)).toBe(false);
    // Two countries missing is still an answer; three is not.
    const without = (n: number) => parseNeighbours(payload(NEIGHBOUR_COUNTRIES.slice(0, NEIGHBOUR_COUNTRIES.length - n).flatMap((c) => NEIGHBOUR_INDICATORS.map((d) => row(c.iso3, d.id, '2024', 1)))));
    expect(isWholeAnswer(without(2))).toBe(true);
    expect(isWholeAnswer(without(3))).toBe(false);
    // Every country there, but one whole indicator missing: not kept, or it would replace a full answer for a week.
    const oneGone = parseNeighbours(payload(NEIGHBOUR_COUNTRIES.flatMap((c) => NEIGHBOUR_INDICATORS.slice(1).map((d) => row(c.iso3, d.id, '2024', 1)))));
    expect(isWholeAnswer(oneGone)).toBe(false);
  });

  test('the year most of a column is for, so that only the odd ones out are marked', () => {
    const full = parseNeighbours(payload([
      row('NPL', 'NY.GDP.PCAP.CD', '2025', 1), row('IND', 'NY.GDP.PCAP.CD', '2025', 2), row('CHN', 'NY.GDP.PCAP.CD', '2025', 3), row('AFG', 'NY.GDP.PCAP.CD', '2024', 4),
    ]));
    expect(columnYear(full, 'NY.GDP.PCAP.CD')).toBe(2025);
    expect(columnYear(full, 'SP.DYN.LE00.IN')).toBeNull();
    // Two years with as many figures each: the later one.
    const tie = parseNeighbours(payload([row('NPL', 'IT.NET.USER.ZS', '2024', 1), row('IND', 'IT.NET.USER.ZS', '2025', 2), row('CHN', 'IT.NET.USER.ZS', '2025', 3), row('BTN', 'IT.NET.USER.ZS', '2024', 4)]));
    expect(columnYear(tie, 'IT.NET.USER.ZS')).toBe(2025);
  });

  test('where Nepal stands: by size of the figure, among the countries that have one', () => {
    const full = parseNeighbours(payload([
      row('NPL', 'NY.GDP.PCAP.CD', '2025', 1535), row('IND', 'NY.GDP.PCAP.CD', '2025', 2702), row('CHN', 'NY.GDP.PCAP.CD', '2025', 13862), row('AFG', 'NY.GDP.PCAP.CD', '2024', 416),
      row('NPL', 'SH.DYN.MORT', '2024', 25.1), row('IND', 'SH.DYN.MORT', '2024', 26.6),
    ]));
    // Afghanistan's figure is for another year, and the place says so.
    expect(rankOf(full, 'NY.GDP.PCAP.CD', 'NPL')).toEqual({ place: 3, of: 4, last: false, tied: false, otherYears: 1 });
    expect(rankOf(full, 'SH.DYN.MORT', 'NPL')).toEqual({ place: 2, of: 2, last: true, tied: false, otherYears: 0 });
    expect(rankOf(full, 'NY.GDP.PCAP.CD', 'CHN')).toMatchObject({ place: 1, last: false });
    expect(rankOf(full, 'SP.DYN.LE00.IN', 'NPL')).toBeNull();
    expect(rankOf(full, 'NY.GDP.PCAP.CD', 'BTN')).toBeNull();
  });
  test('countries with the same figure share a place, and say it is shared', () => {
    const full = parseNeighbours(payload([
      row('NPL', 'EG.ELC.ACCS.ZS', '2024', 100), row('IND', 'EG.ELC.ACCS.ZS', '2024', 100), row('CHN', 'EG.ELC.ACCS.ZS', '2024', 100), row('AFG', 'EG.ELC.ACCS.ZS', '2024', 87.8), row('PAK', 'EG.ELC.ACCS.ZS', '2024', 87.8),
    ]));
    expect(rankOf(full, 'EG.ELC.ACCS.ZS', 'NPL')).toEqual({ place: 1, of: 5, last: false, tied: true, otherYears: 0 });
    expect(placeWords(rankOf(full, 'EG.ELC.ACCS.ZS', 'NPL')!)).toBe('equal largest of 5');
    expect(rankOf(full, 'EG.ELC.ACCS.ZS', 'AFG')).toEqual({ place: 4, of: 5, last: true, tied: true, otherYears: 0 });
    expect(placeWords(rankOf(full, 'EG.ELC.ACCS.ZS', 'AFG')!)).toBe('equal smallest of 5');
  });
  test('sorting by a column: largest first or smallest first, blanks last either way; by name, Nepal\'s order kept', () => {
    const full = parseNeighbours(payload([
      row('NPL', 'NY.GDP.PCAP.CD', '2025', 1535), row('IND', 'NY.GDP.PCAP.CD', '2025', 2702), row('CHN', 'NY.GDP.PCAP.CD', '2025', 13862),
    ]));
    expect(sortNeighbours(full, 'NY.GDP.PCAP.CD', true).map((r) => r.iso3).slice(0, 4)).toEqual(['CHN', 'IND', 'NPL', 'AFG']);
    expect(sortNeighbours(full, 'NY.GDP.PCAP.CD', false).map((r) => r.iso3).slice(0, 4)).toEqual(['NPL', 'IND', 'CHN', 'AFG']);
    expect(sortNeighbours(full, null, false).map((r) => r.iso3)).toEqual(NEIGHBOUR_COUNTRIES.map((c) => c.iso3));
    expect(full.map((r) => r.iso3)).toEqual(NEIGHBOUR_COUNTRIES.map((c) => c.iso3));
  });
});

describe('wording', () => {
  test('first, second, third, fourth, eleventh, twenty-first', () => {
    expect([1, 2, 3, 4, 9, 11, 12, 13, 21, 22].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '9th', '11th', '12th', '13th', '21st', '22nd']);
  });
  test('a place in words: largest, smallest, or which one in between', () => {
    const place = (over: Partial<Parameters<typeof placeWords>[0]>) => ({ place: 3, of: 9, last: false, tied: false, otherYears: 0, ...over });
    expect(placeWords(place({ place: 1 }))).toBe('the largest of 9');
    expect(placeWords(place({ place: 9, last: true }))).toBe('the smallest of 9');
    expect(placeWords(place({}))).toBe('the 3rd largest of 9');
    expect(placeWords(place({ place: 1, of: 1, last: true }))).toBe('the only figure');
    // Figures for different years are not passed off as one year's order.
    expect(placeWords(place({ place: 8, otherYears: 1 }))).toBe('the 8th largest of 9, one of them for another year');
    expect(placeWords(place({ place: 1, otherYears: 2 }))).toBe('the largest of 9, 2 of them for other years');
  });
  test('the note says the years differ and that the latest are estimates', () => {
    expect(NEIGHBOURS_NOTE).toMatch(/latest year the World Bank has for that country/);
    expect(NEIGHBOURS_NOTE).toMatch(/every figure carries its year/);
    expect(NEIGHBOURS_NOTE).toMatch(/estimates/);
    // The table marks a figure for any other year, newer or older, and the note says "another", not "older".
    expect(NEIGHBOURS_TABLE_NOTE).toMatch(/a figure for another year has that year beside it/);
    expect(NEIGHBOURS_PLACE_NOTE).toMatch(/does not say which is better/);
  });
  test('the source is the World Bank, with the licence\'s address', () => {
    expect(DATASET_SOURCES.neighbours.name).toMatch(/World Bank/);
    expect(DATASET_SOURCES.neighbours.license).toMatch(/CC BY 4\.0/);
    expect(DATASET_SOURCES.neighbours.licenseUrl).toBe('https://creativecommons.org/licenses/by/4.0/');
  });
});

describe('against the World Bank\'s answer of 12 December 2026', () => {
  // A few rows as the service gave them, years and all.
  const real = parseNeighbours(payload([
    row('NPL', 'NY.GDP.PCAP.CD', '2025', 1535.87781246307), row('IND', 'NY.GDP.PCAP.CD', '2025', 2702.5), row('CHN', 'NY.GDP.PCAP.CD', '2025', 13862), row('BGD', 'NY.GDP.PCAP.CD', '2025', 2597.3),
    row('PAK', 'NY.GDP.PCAP.CD', '2025', 1595.9), row('LKA', 'NY.GDP.PCAP.CD', '2025', 5002.1), row('BTN', 'NY.GDP.PCAP.CD', '2025', 4492.8), row('MDV', 'NY.GDP.PCAP.CD', '2025', 14614.7), row('AFG', 'NY.GDP.PCAP.CD', '2024', 416.9),
    row('NPL', 'BX.TRF.PWKR.DT.GD.ZS', '2025', 32.3122), row('IND', 'BX.TRF.PWKR.DT.GD.ZS', '2025', 3.8), row('PAK', 'BX.TRF.PWKR.DT.GD.ZS', '2025', 9.9), row('BTN', 'BX.TRF.PWKR.DT.GD.ZS', '2024', 3.3), row('AFG', 'BX.TRF.PWKR.DT.GD.ZS', '2020', 4.0),
  ]));
  test('Nepal\'s income per person is the 8th largest of 9, and the sentence owns up to Afghanistan\'s older figure', () => {
    expect(placeWords(rankOf(real, 'NY.GDP.PCAP.CD', 'NPL')!)).toBe('the 8th largest of 9, one of them for another year');
  });
  test('Nepal\'s remittances are the largest share, among figures for three different years', () => {
    expect(placeWords(rankOf(real, 'BX.TRF.PWKR.DT.GD.ZS', 'NPL')!)).toBe('the largest of 5, 2 of them for other years');
    expect(columnYear(real, 'BX.TRF.PWKR.DT.GD.ZS')).toBe(2025);
  });
});

describe('the answer kept in the repository', () => {
  test('is a whole answer, in the page\'s order, with the day it was read', async () => {
    const seed = (await import('@/lib/neighbours-seed.json')).default as unknown as { fetchedAt: number; rows: ReturnType<typeof parseNeighbours> };
    expect(isWholeAnswer(seed.rows)).toBe(true);
    expect(seed.rows.map((r) => r.iso3)).toEqual(NEIGHBOUR_COUNTRIES.map((c) => c.iso3));
    expect(new Date(seed.fetchedAt).toISOString().slice(0, 10)).toBe('2026-12-12');
    for (const r of seed.rows) expect(Object.keys(r.cells)).toEqual(NEIGHBOUR_INDICATORS.map((d) => d.id));
    // Nepal's figures are the ones on the economy and society pages that day.
    const nepal = seed.rows[0].cells;
    expect(nepal['SP.POP.TOTL']).toEqual({ value: 29618118, year: 2025 });
    expect(nepal['NY.GDP.PCAP.CD']!.value).toBeCloseTo(1535.88, 2);
    expect(nepal['SH.DYN.MORT']).toEqual({ value: 25.1, year: 2024 });
  });
});

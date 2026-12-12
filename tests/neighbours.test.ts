import { describe, expect, test } from 'vitest';
import {
  NEIGHBOUR_COUNTRIES, NEIGHBOUR_INDICATORS, NEIGHBOURS_NOTE, columnYear, isWholeAnswer, neighboursUrl, ordinal, parseNeighbours, placeWords, rankOf, sortNeighbours,
} from '@/lib/neighbours';
import { WB_INDICATORS, WB_SOCIETY } from '@/lib/open-data-extra';
import { DATASET_SOURCES } from '@/lib/open-data';

const row = (iso3: string, id: string, date: string, value: number | null) => ({ indicator: { id, value: 'x' }, country: { id: iso3.slice(0, 2), value: iso3 }, countryiso3code: iso3, date, value });
const payload = (rows: unknown[]) => [{ page: 1, pages: 1 }, rows];

describe('what is asked for', () => {
  test('Nepal first, then its two neighbours, then the rest of South Asia', () => {
    expect(NEIGHBOUR_COUNTRIES.map((c) => c.iso3)).toEqual(['NPL', 'IND', 'CHN', 'BGD', 'BTN', 'LKA', 'MDV', 'PAK', 'AFG']);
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
    const url = neighboursUrl();
    expect(url.startsWith('https://api.worldbank.org/v2/country/NPL;IND;CHN;BGD;BTN;LKA;MDV;PAK;AFG/indicator/')).toBe(true);
    for (const d of NEIGHBOUR_INDICATORS) expect(url).toContain(d.id);
    expect(url).toContain('source=2');
    expect(url).toContain('format=json');
    expect(url).toMatch(/date=20\d\d:20\d\d/);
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
  });

  test('the year most of a column is for, so that only the odd ones out are marked', () => {
    const full = parseNeighbours(payload([
      row('NPL', 'NY.GDP.PCAP.CD', '2025', 1), row('IND', 'NY.GDP.PCAP.CD', '2025', 2), row('CHN', 'NY.GDP.PCAP.CD', '2025', 3), row('AFG', 'NY.GDP.PCAP.CD', '2024', 4),
    ]));
    expect(columnYear(full, 'NY.GDP.PCAP.CD')).toBe(2025);
    expect(columnYear(full, 'SP.DYN.LE00.IN')).toBeNull();
  });

  test('where Nepal stands: by size of the figure, among the countries that have one', () => {
    const full = parseNeighbours(payload([
      row('NPL', 'NY.GDP.PCAP.CD', '2025', 1535), row('IND', 'NY.GDP.PCAP.CD', '2025', 2702), row('CHN', 'NY.GDP.PCAP.CD', '2025', 13862), row('AFG', 'NY.GDP.PCAP.CD', '2024', 416),
      row('NPL', 'SH.DYN.MORT', '2024', 25.1), row('IND', 'SH.DYN.MORT', '2024', 26.6),
    ]));
    expect(rankOf(full, 'NY.GDP.PCAP.CD', 'NPL')).toEqual({ place: 3, of: 4 });
    expect(rankOf(full, 'SH.DYN.MORT', 'NPL')).toEqual({ place: 2, of: 2 });
    expect(rankOf(full, 'SP.DYN.LE00.IN', 'NPL')).toBeNull();
    expect(rankOf(full, 'NY.GDP.PCAP.CD', 'BTN')).toBeNull();
  });
  test('sorting by a column: largest first or smallest first, blanks last either way; by name, Nepal\'s order kept', () => {
    const full = parseNeighbours(payload([
      row('NPL', 'NY.GDP.PCAP.CD', '2025', 1535), row('IND', 'NY.GDP.PCAP.CD', '2025', 2702), row('CHN', 'NY.GDP.PCAP.CD', '2025', 13862),
    ]));
    expect(sortNeighbours(full, 'NY.GDP.PCAP.CD', true).map((r) => r.iso3).slice(0, 4)).toEqual(['CHN', 'IND', 'NPL', 'BGD']);
    expect(sortNeighbours(full, 'NY.GDP.PCAP.CD', false).map((r) => r.iso3).slice(0, 4)).toEqual(['NPL', 'IND', 'CHN', 'BGD']);
    expect(sortNeighbours(full, null, false).map((r) => r.iso3)).toEqual(NEIGHBOUR_COUNTRIES.map((c) => c.iso3));
    expect(full.map((r) => r.iso3)).toEqual(NEIGHBOUR_COUNTRIES.map((c) => c.iso3));
  });
});

describe('wording', () => {
  test('first, second, third, fourth, eleventh, twenty-first', () => {
    expect([1, 2, 3, 4, 9, 11, 12, 13, 21, 22].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '9th', '11th', '12th', '13th', '21st', '22nd']);
  });
  test('a place in words: largest, smallest, or which one in between', () => {
    expect(placeWords({ place: 1, of: 9 })).toBe('the largest of 9');
    expect(placeWords({ place: 9, of: 9 })).toBe('the smallest of 9');
    expect(placeWords({ place: 3, of: 9 })).toBe('the 3rd largest of 9');
    expect(placeWords({ place: 1, of: 1 })).toBe('the only figure');
  });
  test('the note says the years differ and that the latest are estimates', () => {
    expect(NEIGHBOURS_NOTE).toMatch(/latest year the World Bank has for each country/);
    expect(NEIGHBOURS_NOTE).toMatch(/estimates/);
  });
  test('the source is the World Bank, with the licence\'s address', () => {
    expect(DATASET_SOURCES.neighbours.name).toMatch(/World Bank/);
    expect(DATASET_SOURCES.neighbours.license).toMatch(/CC BY 4\.0/);
    expect(DATASET_SOURCES.neighbours.licenseUrl).toBe('https://creativecommons.org/licenses/by/4.0/');
  });
});

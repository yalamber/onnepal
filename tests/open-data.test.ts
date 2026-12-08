import { describe, test, expect } from 'vitest';
import { devanagariToNumber, parseKalimatiHtml, mapUsgsFeatures } from '@/lib/open-data';

describe('devanagariToNumber', () => {
  test('converts rupee-prefixed Devanagari decimals', () => {
    expect(devanagariToNumber('रू ६५.००')).toBe(65);
    expect(devanagariToNumber('१,२३४.५०')).toBe(1234.5);
    expect(devanagariToNumber('42.5')).toBe(42.5);
    expect(devanagariToNumber('n/a')).toBeNull();
  });

  test('rejects range cells instead of concatenating them into a wrong price', () => {
    expect(devanagariToNumber('६०-७०')).toBeNull();
    expect(devanagariToNumber('60-70')).toBeNull();
    expect(devanagariToNumber('रू ६० - रू ७०')).toBeNull();
  });
});

describe('parseKalimatiHtml', () => {
  test('extracts rows from the price table', () => {
    const html = `<table id="commodityPriceParticular"><tr><th>कृषि उपज</th><th>ईकाइ</th><th>न्यूनतम</th><th>अधिकतम</th><th>औसत</th></tr>
    <tr><td>गोलभेडा ठूलो(भारतीय)</td><td>केजी</td><td>रू ६०.००</td><td>रू ७०.००</td><td>रू ६५.००</td></tr></table>`;
    const rows = parseKalimatiHtml(html);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ unit: 'केजी', min: 60, max: 70, avg: 65 });
    expect(rows[0].nameEn).toMatch(/Tomato/);
  });

  test('returns [] on unrecognized layout', () => {
    expect(parseKalimatiHtml('<html><body>No table</body></html>')).toEqual([]);
    expect(parseKalimatiHtml('<table id="commodityPriceParticular"><tr><td>x</td></tr></table>')).toEqual([]);
  });
});

describe('mapUsgsFeatures', () => {
  test('skips null-mag features and maps fields', () => {
    const gj = {
      features: [
        { id: 'a', properties: { mag: 4.6, place: '12 km NE of Kathmandu, Nepal', time: 1700000000000, url: 'https://u' }, geometry: { coordinates: [85.3, 27.7, 10] } },
        { id: 'b', properties: { mag: null, place: null, time: 1700000000001, url: 'https://u2' }, geometry: { coordinates: [85.3, 27.7, 12] } },
      ],
    };
    const q = mapUsgsFeatures(gj);
    expect(q).toHaveLength(1);
    expect(q[0]).toMatchObject({ mag: 4.6, depthKm: 10, id: 'a' });
  });
});

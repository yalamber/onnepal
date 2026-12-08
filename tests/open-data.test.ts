import { describe, test, expect } from 'vitest';
import {
  devanagariToNumber, parseKalimatiHtml, mapUsgsFeatures,
  stapleEnglishName, VEG_STAPLES, HEADLINE_STAPLES,
} from '@/lib/open-data';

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

describe('stapleEnglishName', () => {
  test('maps exact varieties to distinct labels', () => {
    expect(stapleEnglishName('गोलभेडा सानो(लोकल)')).toBe('Tomato, small (local)');
    expect(stapleEnglishName('गोलभेडा सानो(तराई)')).toBe('Tomato, small (Terai)');
  });

  test('does not mislabel lookalike names', () => {
    expect(stapleEnglishName('ब्रोकाउली')).toBe('Broccoli');
    expect(stapleEnglishName('रातो बन्दा')).toBe('Red cabbage');
    expect(stapleEnglishName('गान्टे मूला')).toBe('Kohlrabi');
    expect(stapleEnglishName('मकै बोडी')).toBeNull();
  });

  test('tolerates whitespace differences in the published name', () => {
    expect(stapleEnglishName('प्याज सुकेको(भारतीय)')).toBe('Onion, dry (Indian)');
    expect(stapleEnglishName('प्याज सुकेको  (भारतीय) ')).toBe('Onion, dry (Indian)');
  });

  test('every staple label is unique, so history keys never collide', () => {
    const labels = Object.values(VEG_STAPLES);
    expect(new Set(labels).size).toBe(labels.length);
    expect(Object.values(HEADLINE_STAPLES).every((l) => labels.includes(l))).toBe(true);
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

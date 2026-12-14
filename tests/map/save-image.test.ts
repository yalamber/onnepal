import { describe, expect, test } from 'vitest';
import { capScale, keyColumns, creditText, footNote, imageFileName, metresPerPixel, scaleBar, wrapText } from '@/lib/map/save-image';

describe('saving the map as an image', () => {
  test('metres per pixel shrink with zoom and toward the poles', () => {
    expect(metresPerPixel(0, 0)).toBeCloseTo(78271.5, 0);
    expect(metresPerPixel(28, 10)).toBeCloseTo((78271.5 * Math.cos((28 * Math.PI) / 180)) / 1024, 1);
  });

  test('the scale bar is a round length that fits', () => {
    expect(scaleBar(10, 150)).toEqual({ px: 100, label: '1 km' });
    expect(scaleBar(10, 99)).toEqual({ px: 50, label: '500 m' });
    expect(scaleBar(300, 150)).toEqual({ px: 67, label: '20 km' });
    expect(scaleBar(1, 150)).toEqual({ px: 100, label: '100 m' });
  });

  test('the credit line is the attribution as text', () => {
    expect(creditText(' MapLibre |  © OpenStreetMap\n & contributors , 2026 ')).toBe('MapLibre | © OpenStreetMap & contributors, 2026');
  });

  test('wraps text to a width', () => {
    expect(wrapText('a bb ccc dddd', 6, (s) => s.length)).toEqual(['a bb', 'ccc', 'dddd']);
    expect(wrapText('', 6, (s) => s.length)).toEqual([]);
  });

  test('names the file and the view', () => {
    expect(imageFileName('Landslides, 2024!', '2026-12-14')).toBe('onnepal-map-landslides-2024-2026-12-14.png');
    expect(imageFileName('  ', '2026-12-14')).toBe('onnepal-map-2026-12-14.png');
    expect(footNote('14 Dec 2026', 27.7, 85.32, 9.04)).toBe('Map from onnepal.com/map, 14 Dec 2026. Centre 27.7000° N, 85.3200° E, zoom 9.0.');
  });
});

test('key columns fit the widest label', () => {
  expect(keyColumns([80, 120], 1000, 12)).toBe(3);
  expect(keyColumns([80, 120], 300, 12)).toBe(1);
  expect(keyColumns([], 300, 12)).toBe(3);
});

test('an image past the canvas limit is scaled down to it', () => {
  expect(capScale(2000, 3000)).toBe(1);
  const s = capScale(4096, 5000);
  expect(4096 * s * 5000 * s).toBeCloseTo(16_000_000, -2);
});

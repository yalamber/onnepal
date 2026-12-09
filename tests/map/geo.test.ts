import { describe, test, expect } from 'vitest';
import {
  haversineMeters, lineLengthMeters, polygonAreaSqMeters, formatDistance, formatArea, toDMS, toUTM, nearestIndex,
} from '@/lib/map/geo';

const KTM: [number, number] = [85.324, 27.7172];
const PKR: [number, number] = [83.9856, 28.2096];

describe('distance', () => {
  test('Kathmandu → Pokhara is about 142.4 km', () => {
    expect(haversineMeters(KTM, PKR)).toBeCloseTo(142394, -2);
  });
  test('line length sums its segments', () => {
    expect(lineLengthMeters([KTM, PKR, KTM])).toBeCloseTo(284788, -2);
    expect(lineLengthMeters([KTM])).toBe(0);
    expect(lineLengthMeters([])).toBe(0);
  });
});

describe('area', () => {
  test('0.01° square at the equator ≈ 1.2364 km², closed or open ring, either winding', () => {
    const sq: [number, number][] = [[0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01]];
    expect(polygonAreaSqMeters(sq) / 1e6).toBeCloseTo(1.2364, 2);
    expect(polygonAreaSqMeters([...sq, sq[0]]) / 1e6).toBeCloseTo(1.2364, 2);
    expect(polygonAreaSqMeters([...sq].reverse()) / 1e6).toBeCloseTo(1.2364, 2);
  });
  test('fewer than 3 points has no area', () => {
    expect(polygonAreaSqMeters([[0, 0], [1, 1]])).toBe(0);
  });
});

describe('formatting', () => {
  test('distance', () => {
    expect(formatDistance(850)).toBe('850 m');
    expect(formatDistance(12_400)).toBe('12.4 km');
  });
  test('area', () => {
    expect(formatArea(4_200)).toBe('4,200 m²');
    expect(formatArea(23_000)).toBe('2.3 ha');
    expect(formatArea(4_100_000)).toBe('4.1 km²');
    expect(formatArea(4_503_400_000)).toBe('4,503 km²'); // big areas: whole numbers with separators
    expect(formatDistance(1_234_000)).toBe('1,234 km');
  });
  test('DMS', () => {
    expect(toDMS(27.7172, 85.324)).toBe('27°43′02″N 85°19′26″E');
    expect(toDMS(-33.99999, -70.5)).toBe('34°00′00″S 70°30′00″W'); // seconds round up to the next degree
  });
});

describe('UTM', () => {
  test('Kathmandu is in zone 45N', () => {
    const k = toUTM(27.7172, 85.324);
    expect([k.zone, k.hemisphere]).toEqual([45, 'N']);
    expect(k.easting).toBeCloseTo(334769.8, 0);
    expect(k.northing).toBeCloseTo(3067000.0, 0);
  });
  test('far-west Nepal is in zone 44N', () => {
    expect(toUTM(28.6948, 80.5898)).toMatchObject({ zone: 44, hemisphere: 'N' });
  });
  test('published reference point (Statue of Liberty, 18T 580736 4504695)', () => {
    const l = toUTM(40.6892, -74.0445);
    expect(l.zone).toBe(18);
    expect(l.easting).toBeCloseTo(580735.9, 0);
    expect(l.northing).toBeCloseTo(4504695.2, 0);
  });
});

describe('nearestIndex (which dot a tap meant)', () => {
  test('picks the closest candidate', () => {
    expect(nearestIndex([{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 4, y: 5 }], { x: 5, y: 5 })).toBe(2);
  });
  test('none to choose from', () => {
    expect(nearestIndex([], { x: 1, y: 1 })).toBe(-1);
  });
});

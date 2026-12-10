import { describe, test, expect } from 'vitest';
import type { LngLat } from '@/lib/map/geo';
import { completeness, joinPieces, removeSpurs, shareInside } from '@/lib/treks/join';

// About 111 m per 0.001° of latitude; lines below run north along lon 85.
const at = (latOffsetM: number, lonOffsetM = 0): LngLat => [85 + lonOffsetM / 97_000, 27 + latOffsetM / 111_000];
const line = (fromM: number, toM: number, lonM = 0): LngLat[] => [at(fromM, lonM), at((fromM + toM) / 2, lonM), at(toM, lonM)];

describe('joinPieces', () => {
  test('two pieces that share an end become one line, whichever way each was drawn', () => {
    const a = line(0, 1000);
    const b = line(1000, 2500);
    for (const parts of [[a, b], [a, [...b].reverse()], [[...a].reverse(), b], [[...a].reverse(), [...b].reverse()]]) {
      const out = joinPieces(parts);
      expect(out).toHaveLength(1);
      expect(out[0]).toHaveLength(5);
    }
  });
  test('an exact duplicate piece, forwards or reversed, is dropped', () => {
    const a = line(0, 1000);
    expect(joinPieces([a, [...a], [...a].reverse()])).toHaveLength(1);
  });
  test('three ends meeting at one point are left as three sections', () => {
    const out = joinPieces([line(0, 1000), line(1000, 2000), [at(1000), at(1000, 500), at(1000, 1000)]]);
    expect(out).toHaveLength(3);
  });
  test('ends 20 m apart are joined; ends 80 m apart are not', () => {
    expect(joinPieces([line(0, 1000), line(1020, 2000)])).toHaveLength(1);
    expect(joinPieces([line(0, 1000), line(1080, 2000)])).toHaveLength(2);
  });
  test('sections come back longest first, and single points are ignored', () => {
    const out = joinPieces([line(5000, 5300), [at(9000)], line(0, 2000)]);
    expect(out).toHaveLength(2);
    expect(out[0][0][1]).toBeCloseTo(27, 5);
  });
});

describe('completeness', () => {
  const far = (i: number, lengthM: number) => line(i * 10_000, i * 10_000 + lengthM);
  test('one section is a single line', () => expect(completeness([far(0, 1000)])).toBe('one-line'));
  test('a few sections', () => expect(completeness([far(0, 1000), far(1, 900), far(2, 800)])).toBe('sections'));
  test('many sections still count as sections when one carries most of the length', () => {
    expect(completeness([far(0, 7000), ...Array.from({ length: 8 }, (_, i) => far(i + 1, 375))])).toBe('sections');
  });
  test('many even sections are fragmentary', () => {
    expect(completeness(Array.from({ length: 9 }, (_, i) => far(i, 1000)))).toBe('fragmentary');
  });
});

describe('shareInside', () => {
  test('the fraction of the length that lies inside the area', () => {
    const inside = (_lon: number, lat: number) => lat < 27 + 1000 / 111_000;
    expect(shareInside([[at(0), at(500), at(1000), at(1500), at(2000)]], inside)).toBeCloseTo(0.5, 1);
    expect(shareInside([line(0, 900)], inside)).toBeCloseTo(1, 2);
  });
});

describe('removeSpurs', () => {
  // A line north along lon 85 with a short there-and-back to the east at 1000 m.
  const spur = (lengthM: number): LngLat[] => [at(0), at(500), at(1000), at(1000, lengthM / 2), at(1000, lengthM), at(1000, lengthM / 2), at(1000), at(1500), at(2000)];
  test('a short there-and-back side step is cut out, leaving the line through the junction', () => {
    const out = removeSpurs(spur(80));
    expect(out).toEqual([at(0), at(500), at(1000), at(1500), at(2000)]);
  });
  test('a long retrace is part of the trek and is kept', () => {
    expect(removeSpurs(spur(800))).toHaveLength(9);
  });
  test('a line with no retrace, or too short to have one, is returned as it is', () => {
    const plain = [at(0), at(500), at(1000)];
    expect(removeSpurs(plain)).toEqual(plain);
    expect(removeSpurs([at(0), at(10)])).toEqual([at(0), at(10)]);
  });
  test('two spurs in one line are both removed', () => {
    const two = [...spur(60), at(2000, 30), at(2000, 60), at(2000, 30), at(2000), at(2500)];
    expect(removeSpurs(two)).toEqual([at(0), at(500), at(1000), at(1500), at(2000), at(2500)]);
  });
});

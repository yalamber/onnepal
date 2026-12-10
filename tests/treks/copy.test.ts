import { describe, test, expect } from 'vitest';
import { completenessNote, factLine, listNames, profilePath } from '@/lib/treks/copy';
import type { TrekEntry } from '@/lib/treks/types';

const trek = (over: Partial<TrekEntry> = {}): TrekEntry => ({
  slug: 't', osmId: 1, name: 'T', lengthKm: 146.8, sections: 1, longestKm: 146.8, completeness: 'one-line',
  highM: 5154, lowM: 523, climbM: 6524, descentM: 7939, districts: ['Manang', 'Gorkha'], provinces: ['Gandaki'], protectedAreas: [],
  start: null, end: null, bbox: [84, 28, 85, 29], mid: [84.5, 28.5], profile: [], ...over,
});

describe('listNames', () => {
  test('reads like a sentence', () => {
    expect(listNames([])).toBe('');
    expect(listNames(['Kaski'])).toBe('Kaski');
    expect(listNames(['Manang', 'Gorkha'])).toBe('Manang and Gorkha');
    expect(listNames(['A', 'B', 'C'])).toBe('A, B and C');
  });
});

describe('factLine', () => {
  test('length, highest point and where', () => {
    expect(factLine(trek())).toBe('146.8 km, highest point 5,154 m, in Manang and Gorkha');
  });
  test('says only what is known', () => {
    expect(factLine(trek({ highM: null, districts: ['Kaski'] }))).toBe('146.8 km, in Kaski');
    expect(factLine(trek({ highM: null, districts: [] }))).toBe('146.8 km');
  });
});

describe('completenessNote', () => {
  test('a single continuous line needs no note', () => expect(completenessNote(trek())).toBeNull());
  test('sections are named as sections', () => {
    expect(completenessNote(trek({ completeness: 'sections', sections: 4 }))).toBe(
      'OpenStreetMap has this trek in 4 separate sections. The downloads keep them as separate segments.',
    );
  });
  test('a fragmentary trek is called incomplete, with how much is in the longest piece', () => {
    const note = completenessNote(trek({ completeness: 'fragmentary', sections: 15, longestKm: 116.8, lengthKm: 238.8 }));
    expect(note).toContain('Only parts of this trek are mapped');
    expect(note).toContain('15 separate sections');
    expect(note).toContain('116.8 km');
  });
  test('a curated partial line is called incomplete even when unbroken', () => {
    expect(completenessNote(trek({ partial: true }))).toBe('Only part of this trek is mapped in OpenStreetMap so far.');
  });
});

describe('profilePath', () => {
  const p = profilePath([[0, 1000], [5, 2000], [10, 1500]], 300, 100);
  test('runs from the left edge to the right edge, inside the box', () => {
    expect(p.line.startsWith('M0,')).toBe(true);
    expect(p.line).toContain('L300,');
    const ys = [...p.line.matchAll(/,(-?[\d.]+)/g)].map((m) => Number(m[1]));
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...ys)).toBeLessThanOrEqual(100);
    expect([p.min, p.max]).toEqual([1000, 2000]);
  });
  test('the highest point is at the top and the lowest at the bottom', () => {
    expect(p.line).toContain('M0,100');
    expect(p.line).toContain('L150,0');
  });
  test('the filled area closes along the bottom', () => {
    expect(p.area.endsWith('L300,100L0,100Z')).toBe(true);
  });
  test('a flat or single-point profile gives a level line, never NaN', () => {
    for (const flat of [profilePath([[0, 1200], [4, 1200]], 300, 100), profilePath([[0, 1200]], 300, 100)]) {
      expect(flat.line).not.toContain('NaN');
      expect(flat.line).toContain('L300,');
    }
    expect(profilePath([], 300, 100).line).toBe('');
  });
});

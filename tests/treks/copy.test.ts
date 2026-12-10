import { describe, test, expect } from 'vitest';
import { completenessNote, endsOfLine, factLine, listNames, mappedAs, profilePath, tracedNote, trekTitle } from '@/lib/treks/copy';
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

describe('trekTitle', () => {
  test('says "trek" once', () => {
    expect(trekTitle('Manaslu Circuit')).toBe('Manaslu Circuit trek: map, elevation profile and GPX');
    expect(trekTitle('Everest Base Camp Trek')).toBe('Everest Base Camp Trek: map, elevation profile and GPX');
    expect(trekTitle('Charikot Kuri Hiking Trail')).toBe('Charikot Kuri Hiking Trail: map, elevation profile and GPX');
  });
});

describe('endsOfLine', () => {
  test('two places, one place twice, one known place, or nothing', () => {
    expect(endsOfLine(trek({ start: 'A, X', end: 'B, Y' }))).toEqual(['A, X', 'B, Y']);
    expect(endsOfLine(trek({ start: 'A, X', end: 'A, X' }))).toEqual(['Both in A, X']);
    expect(endsOfLine(trek({ start: 'A, X', end: null }))).toEqual(['One end in A, X']);
    expect(endsOfLine(trek({ start: null, end: 'B, Y' }))).toEqual(['One end in B, Y']);
    expect(endsOfLine(trek({ start: null, end: null }))).toBeNull();
  });
});

describe('mappedAs', () => {
  test('the short mark used in the list', () => {
    expect(mappedAs(trek())).toBe('One line');
    expect(mappedAs(trek({ completeness: 'sections', sections: 4 }))).toBe('4 sections');
    expect(mappedAs(trek({ completeness: 'fragmentary', sections: 15 }))).toBe('Partly mapped');
    expect(mappedAs(trek({ partial: true }))).toBe('Partly mapped');
  });
});

describe('treks traced by OnNepal', () => {
  const traced = trek({ traced: { via: ['Jomsom', 'Kagbeni', 'Lo Manthang'], on: '2026-12-10', roads: true } });
  test('the page says who drew the line, through where, and that it follows a road in places', () => {
    const note = tracedNote(traced)!;
    expect(note).toContain('OpenStreetMap has no route for this trek');
    expect(note).toContain('traced by OnNepal');
    expect(note).toContain('Jomsom, Kagbeni and Lo Manthang');
    expect(note).toContain('motor road');
  });
  test('no road sentence when it keeps to trails; nothing for an ordinary trek', () => {
    expect(tracedNote(trek({ traced: { via: ['A', 'B'], on: '2026-12-10', roads: false } }))).not.toContain('motor road');
    expect(tracedNote(trek())).toBeNull();
  });
  test('the list marks it', () => expect(mappedAs(traced)).toBe('Traced by OnNepal'));
});

describe('ends of a traced line are the places it was traced between', () => {
  test('one way: first and last place; a loop: where it starts and ends', () => {
    expect(endsOfLine(trek({ start: 'X Rural Municipality, Y', end: 'X Rural Municipality, Y', traced: { via: ['Namche Bazaar', 'Gokyo', 'Gokyo Ri'], on: '2026-12-10', roads: false } }))).toEqual(['Namche Bazaar', 'Gokyo Ri']);
    expect(endsOfLine(trek({ traced: { via: ['Nayapul', 'Ghorepani', 'Nayapul'], on: '2026-12-10', roads: false } }))).toEqual(['Starts and ends at Nayapul']);
  });
  test('the note lists a place once even when the loop passes it twice', () => {
    const note = tracedNote(trek({ traced: { via: ['Nayapul', 'Ghorepani', 'Poon Hill', 'Ghorepani', 'Nayapul'], on: '2026-12-10', roads: false } }))!;
    expect(note).toContain('through Nayapul, Ghorepani and Poon Hill.');
  });
});

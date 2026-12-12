import { describe, expect, test } from 'vitest';
import { VEG_NAMES_NOTE, VEG_OTHER_ENGLISH, VEG_STAPLE_SHOWN, filterVeg, vegEnglish, vegUnit } from '@/lib/veg-names';
import { VEG_STAPLES } from '@/lib/open-data';

describe('English names for the market\'s commodities', () => {
  test('a staple keeps its name: those labels are history keys', () => {
    expect(vegEnglish('गोलभेडा ठूलो(भारतीय)')).toBe('Tomato, big (Indian)');
    for (const [np, en] of Object.entries(VEG_STAPLES)) expect(vegEnglish(np)).toBe(VEG_STAPLE_SHOWN[np] ?? en);
  });
  test('a staple whose stored label is loose is shown under a better name, and its history key is untouched', () => {
    expect(vegEnglish('कागती')).toBe('Lime (kagati)');
    expect(VEG_STAPLES['कागती']).toBe('Lemon');
    expect(vegEnglish('निबुवा')).toBe('Nibuwa (lemon)');
    for (const np of Object.keys(VEG_STAPLE_SHOWN)) expect(Object.hasOwn(VEG_STAPLES, np), np).toBe(true);
  });
  test('the others have one too', () => {
    expect(vegEnglish('भिण्डी')).toBe('Okra');
    expect(vegEnglish('भुई कटहर')).toBe('Pineapple');
    expect(vegEnglish('ताजा माछा(रहु)')).toBe('Fish, fresh (rohu)');
    expect(Object.keys(VEG_OTHER_ENGLISH)).toHaveLength(86);
  });
  test('spaces and invisible joiners in the board\'s spelling do not matter', () => {
    expect(vegEnglish(' भुई  कटहर ')).toBe('Pineapple');
    expect(vegEnglish('भुई‍कटहर')).toBe('Pineapple');
  });
  test('a name we do not know has no English, not a guess', () => {
    expect(vegEnglish('नयाँ तरकारी')).toBeNull();
    expect(vegEnglish('')).toBeNull();
  });
  test('no English name is used twice, and none repeats a staple\'s', () => {
    const all = [...Object.values(VEG_STAPLES), ...Object.values(VEG_OTHER_ENGLISH)];
    expect(new Set(all).size).toBe(all.length);
    // What is shown is unique too, once the better names are in.
    const shown = [...Object.keys(VEG_STAPLES), ...Object.keys(VEG_OTHER_ENGLISH)].map((np) => vegEnglish(np));
    expect(new Set(shown).size).toBe(shown.length);
    for (const np of Object.keys(VEG_OTHER_ENGLISH)) expect(Object.hasOwn(VEG_STAPLES, np), np).toBe(false);
  });
  test('names we are not sure of are written as they sound', () => {
    expect(vegEnglish('बरेला')).toBe('Barela');
    expect(vegEnglish('छ्यापी हरियो')).toBe('Chhyapi, green');
    expect(vegEnglish('टाटे सिमी')).toBe('Tate simi (flat beans)');
    // Suntala is a mandarin; junar is the sweet orange, mosambi the sweet lime.
    expect(vegEnglish('सुन्तला(नेपाली)')).toBe('Mandarin orange (Nepali)');
    expect(vegEnglish('जुनार')).toBe('Junar (sweet orange)');
    expect(vegEnglish('मौसम')).toBe('Mosambi (sweet lime)');
    expect(VEG_NAMES_NOTE).toMatch(/OnNepal's/);
    expect(VEG_NAMES_NOTE).toMatch(/written as they sound/);
  });
});

describe('units', () => {
  test('the board writes kg five ways', () => {
    for (const u of ['के.जी.', 'के जी', 'केजी', 'के.जी', 'के‍.जी']) expect(vegUnit(u), u).toBe('kg');
    expect(vegUnit('दर्जन')).toBe('dozen');
    expect(vegUnit('प्रति गोटा')).toBe('each');
    expect(vegUnit('मुठा')).toBeNull();
  });
});

describe('finding a commodity', () => {
  const rows = [{ name: 'भिण्डी', en: 'Okra' }, { name: 'गोलभेडा ठूलो(भारतीय)', en: 'Tomato, big (Indian)' }, { name: 'नयाँ तरकारी', en: null }];
  test('by its English name, in any case, or part of it', () => {
    expect(filterVeg(rows, 'okra').map((r) => r.en)).toEqual(['Okra']);
    expect(filterVeg(rows, 'TOM').map((r) => r.en)).toEqual(['Tomato, big (Indian)']);
  });
  test('by its Nepali name', () => {
    expect(filterVeg(rows, 'गोलभेडा').map((r) => r.en)).toEqual(['Tomato, big (Indian)']);
    expect(filterVeg(rows, 'नयाँ').map((r) => r.name)).toEqual(['नयाँ तरकारी']);
  });
  test('nothing typed is everything; nothing found is nothing', () => {
    expect(filterVeg(rows, '  ')).toHaveLength(3);
    expect(filterVeg(rows, 'zzz')).toEqual([]);
  });
});

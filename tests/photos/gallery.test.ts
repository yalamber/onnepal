import { describe, test, expect } from 'vitest';
import { seededShuffle, filterGallery, galleryCounts, type GalleryItem } from '@/lib/photos/gallery';
import { bestMatch, filterOptions, moveActive, type OptionGroup } from '@/lib/ui/combobox';
import { buildGallery, galleryPlaceGroups } from '@/lib/photos/gallery-items';
import { allPhotos } from '@/lib/photos';

const item = (over: Partial<GalleryItem>): GalleryItem => ({
  id: 'x', small: 's.jpg', large: 'l.jpg', w: 1600, h: 1067, caption: 'A caption', place: null, placeName: null, placeHref: null,
  group: null, from: 'commons', by: 'Asha', licence: 'CC BY 4.0', licenceUrl: 'https://creativecommons.org/licenses/by/4.0/', source: null, taken: null, ...over,
});

describe('seededShuffle', () => {
  const list = Array.from({ length: 40 }, (_, i) => i);
  test('the same day gives the same order; another day another', () => {
    expect(seededShuffle(list, '2026-12-12')).toEqual(seededShuffle(list, '2026-12-12'));
    expect(seededShuffle(list, '2026-12-12')).not.toEqual(seededShuffle(list, '2026-12-13'));
  });
  test('nothing is lost or repeated, and the input is left alone', () => {
    const out = seededShuffle(list, 'seed');
    expect([...out].sort((a, b) => a - b)).toEqual(list);
    expect(list[0]).toBe(0);
    expect(out).not.toEqual(list);
  });
});

describe('filterGallery', () => {
  const items = [
    item({ id: 'a', group: 'trek', place: 'trek:poon-hill' }), item({ id: 'b', group: 'nepal', place: 'city:pokhara' }),
    item({ id: 'c', group: 'abroad', place: 'city:doha' }), item({ id: 'd', from: 'member', group: 'nepal', place: 'city:pokhara' }),
    item({ id: 'e', from: 'member' }),
  ];
  test('by kind of place, by who shared it, by one place', () => {
    expect(filterGallery(items, { show: 'all', place: '' }).map((i) => i.id)).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(filterGallery(items, { show: 'trek', place: '' }).map((i) => i.id)).toEqual(['a']);
    expect(filterGallery(items, { show: 'nepal', place: '' }).map((i) => i.id)).toEqual(['b', 'd']);
    expect(filterGallery(items, { show: 'members', place: '' }).map((i) => i.id)).toEqual(['d', 'e']);
    expect(filterGallery(items, { show: 'all', place: 'city:pokhara' }).map((i) => i.id)).toEqual(['b', 'd']);
    expect(filterGallery(items, { show: 'members', place: 'city:pokhara' }).map((i) => i.id)).toEqual(['d']);
  });
  test('how many there are of each, for the filter buttons', () => {
    expect(galleryCounts(items)).toEqual({ all: 5, trek: 1, nepal: 2, abroad: 1, members: 2 });
  });
});

describe('buildGallery', () => {
  const member = { id: 'm1', key: 'photos/members/m1-abc', w: 1600, h: 1200, caption: 'Phewa at dawn', takenOn: '2026-10', place: 'city:pokhara', placeName: 'Pokhara', by: 'Asha Rai', publishedAt: 5 };
  const g = buildGallery({ members: [member], day: '2026-12-12' });
  test('members come first, then every page photo, each with its place and its credit', () => {
    expect(g[0]).toMatchObject({
      id: 'm:m1', from: 'member', by: 'Asha Rai', licence: 'CC BY 4.0', group: 'nepal', place: 'city:pokhara', placeName: 'Pokhara', placeHref: '/city/pokhara',
      taken: 'October 2026', small: 'https://images.onnepal.com/photos/members/m1-abc-800.jpg', large: 'https://images.onnepal.com/photos/members/m1-abc-1600.jpg', source: null,
    });
    expect(g).toHaveLength(1 + allPhotos().length);
    for (const i of g.slice(1)) {
      expect(i.from, i.id).toBe('commons');
      expect(i.source, i.id).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      expect(i.licence, i.id).toBeTruthy();
      expect(i.placeName, i.id).toBeTruthy();
      expect(i.placeHref, i.id).toMatch(/^\/(treks|city)\//);
      expect(['trek', 'nepal', 'abroad'], i.id).toContain(i.group);
      expect(i.small, i.id).toMatch(/-800\.jpg$/);
    }
  });
  test('the order changes from day to day but not within one', () => {
    const ids = (day: string) => buildGallery({ members: [], day }).map((i) => i.id);
    expect(ids('2026-12-12')).toEqual(ids('2026-12-12'));
    expect(ids('2026-12-12')).not.toEqual(ids('2026-12-13'));
  });
  test('the place picker lists only places that have a photo, by kind, by name', () => {
    const groups = galleryPlaceGroups(g);
    expect(groups.map((x) => x.label)).toEqual(['Treks', 'Towns in Nepal', 'Cities abroad']);
    const all = groups.flatMap((x) => x.options);
    expect(new Set(all.map((o) => o.value)).size).toBe(all.length);
    expect(all.find((o) => o.value === 'city:pokhara')?.label).toBe('Pokhara');
    for (const x of groups) expect(x.options.map((o) => o.label)).toEqual([...x.options.map((o) => o.label)].sort((a, b) => a.localeCompare(b)));
  });
});

describe('combobox', () => {
  const groups: OptionGroup[] = [
    { label: 'Treks', options: [{ value: 'trek:abc', label: 'Annapurna Base Camp trek' }, { value: 'trek:poon', label: 'Ghorepani Poon Hill trek' }, { value: 'trek:lang', label: 'Langtang Valley' }] },
    { label: 'Towns in Nepal', options: [{ value: 'city:pokhara', label: 'Pokhara' }, { value: 'city:lalitpur', label: 'Lalitpur' }, { value: 'city:brasilia', label: 'Brasília' }] },
  ];
  const labels = (q: string) => filterOptions(groups, q).flatMap((g) => g.options.map((o) => o.label));
  test('no text shows everything, in its groups', () => {
    expect(filterOptions(groups, '')).toEqual(groups);
    expect(filterOptions(groups, '   ')).toEqual(groups);
  });
  test('typing narrows the list: any part of the name, any case, accents or not', () => {
    expect(labels('lang')).toEqual(['Langtang Valley']);
    expect(labels('POON')).toEqual(['Ghorepani Poon Hill trek']);
    expect(labels('brasil')).toEqual(['Brasília']);
    expect(labels('pur')).toEqual(['Annapurna Base Camp trek', 'Lalitpur']); // Anna-pur-na counts too
    expect(labels('zzz')).toEqual([]);
  });
  test('names that start with what was typed come before names that only contain it', () => {
    const g: OptionGroup[] = [{ label: 'x', options: [{ value: '1', label: 'Upper Dolpo' }, { value: '2', label: 'Dolpo to Jomsom' }, { value: '3', label: 'Lower Dolpo circuit' }] }];
    expect(filterOptions(g, 'dolpo')[0].options.map((o) => o.label)).toEqual(['Dolpo to Jomsom', 'Upper Dolpo', 'Lower Dolpo circuit']);
  });
  test('after typing, the highlight goes to a name that starts with it, whichever group it is in', () => {
    const shown = [{ value: 't', label: 'Dudh Pokhari Lake' }, { value: 'm', label: 'Molung Pokhari' }, { value: 'c', label: 'Pokhara' }];
    expect(bestMatch(shown, 'pok')).toBe(2);
    expect(bestMatch(shown, 'lake')).toBe(0);
    expect(bestMatch(shown, '')).toBe(0);
    expect(bestMatch([], 'pok')).toBe(-1);
  });
  test('groups left with nothing are dropped', () => {
    expect(filterOptions(groups, 'pokh').map((g) => g.label)).toEqual(['Towns in Nepal']);
  });
  test('arrow keys walk the list and stop at its ends; Home and End jump', () => {
    expect(moveActive(-1, 5, 'ArrowDown')).toBe(0);
    expect(moveActive(4, 5, 'ArrowDown')).toBe(4);
    expect(moveActive(0, 5, 'ArrowUp')).toBe(0);
    expect(moveActive(-1, 5, 'ArrowUp')).toBe(4);
    expect(moveActive(2, 5, 'Home')).toBe(0);
    expect(moveActive(2, 5, 'End')).toBe(4);
    expect(moveActive(2, 0, 'ArrowDown')).toBe(-1);
  });
});

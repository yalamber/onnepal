import { describe, test, expect } from 'vitest';
import { mapPhotos } from '@/lib/photos/map-photos';
import { buildGallery } from '@/lib/photos/gallery-items';
import { allPhotos } from '@/lib/photos';

describe('mapPhotos', () => {
  const items = buildGallery({ members: [], day: '2026-12-12' });
  const pins = mapPhotos(items);
  test('every trek and Nepal town photo gets a pin; cities abroad are off this map', () => {
    const expected = allPhotos().filter((p) => p.kind === 'trek').length + items.filter((i) => i.group === 'nepal').length;
    expect(pins).toHaveLength(expected);
    expect(pins.some((p) => p.item.group === 'abroad')).toBe(false);
  });
  test('a pin is on the map of Nepal and carries the photo with its credit', () => {
    for (const p of pins) {
      expect(p.lat, p.item.id).toBeGreaterThan(26);
      expect(p.lat, p.item.id).toBeLessThan(31);
      expect(p.lon, p.item.id).toBeGreaterThan(79.5);
      expect(p.lon, p.item.id).toBeLessThan(88.7);
      expect(p.item.licence, p.item.id).toBeTruthy();
      expect(p.item.source, p.item.id).toMatch(/^https:\/\/commons\.wikimedia\.org\//);
    }
    const pokhara = pins.find((p) => p.item.place === 'city:pokhara')!;
    expect(pokhara.lat).toBeCloseTo(28.21, 1);
    expect(pokhara.lon).toBeCloseTo(83.99, 1);
  });
  test('the pin of a page photo uses the small square copy', () => {
    const pokhara = pins.find((p) => p.item.place === 'city:pokhara')!;
    expect(pokhara.thumb).toBe(pokhara.item.small.replace('-800.jpg', '-240.jpg'));
    expect(pokhara.thumb).toMatch(/^https:\/\/images\.onnepal\.com\/photos\/cities\/pokhara-[0-9a-f]+-240\.jpg$/);
  });
  test('a trek photo sits at the middle of its route', () => {
    const p = pins.find((x) => x.item.place === 'trek:annapurna-circuit')!;
    expect([p.lon, p.lat]).toEqual([84.25866, 28.5523]);
  });
  test('a member photo with a place in Nepal gets a pin too; one without a place does not', () => {
    const withMembers = buildGallery({
      members: [
        { id: 'm1', key: 'photos/members/m1-a', w: 1600, h: 1200, caption: 'Phewa', takenOn: null, place: 'city:pokhara', placeName: 'Pokhara', by: 'Asha', publishedAt: 2 },
        { id: 'm2', key: 'photos/members/m2-b', w: 1600, h: 1200, caption: 'Somewhere', takenOn: null, place: null, placeName: null, by: 'Asha', publishedAt: 1 },
      ],
      day: '2026-12-12',
    });
    const m1 = mapPhotos(withMembers).find((p) => p.item.id === 'm:m1')!;
    expect(m1.thumb).toBe('https://images.onnepal.com/photos/members/m1-a-800.jpg');
    const ids = mapPhotos(withMembers).map((p) => p.item.id);
    expect(ids).toContain('m:m1');
    expect(ids).not.toContain('m:m2');
  });
});

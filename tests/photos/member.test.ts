import { describe, test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { jpegSize, stripJpegMetadata } from '@/lib/jpeg';
import {
  canFeature, checkUpload, cleanPhotoCaption, cleanTakenOn, memberPhotoUrl, resizePlan, MIN_LONG_EDGE,
} from '@/lib/member-photos';
import { parsePlace, placeGroups } from '@/lib/member-photo-places';

const fixture = (name: string) => new Uint8Array(readFileSync(new URL(`../fixtures/${name}`, import.meta.url)));

describe('jpegSize', () => {
  test('width and height from the frame header, baseline and progressive', () => {
    expect(jpegSize(fixture('exif-comment.jpg'))).toEqual({ width: 40, height: 30 });
    expect(jpegSize(fixture('progressive.jpg'))).toEqual({ width: 40, height: 30 });
  });
  test('not a JPEG, or cut short', () => {
    expect(jpegSize(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBeNull();
    expect(jpegSize(fixture('exif-comment.jpg').slice(0, 30))).toBeNull();
    expect(jpegSize(new Uint8Array())).toBeNull();
  });
});

describe('stripJpegMetadata', () => {
  const has = (bytes: Uint8Array, text: string) => Buffer.from(bytes).includes(Buffer.from(text));
  test('camera data and comments go; the picture stays', () => {
    const src = fixture('exif-comment.jpg');
    expect(has(src, 'Exif')).toBe(true);
    expect(has(src, 'hello')).toBe(true);
    const out = stripJpegMetadata(src)!;
    expect(has(out, 'Exif')).toBe(false);
    expect(has(out, 'hello')).toBe(false);
    expect(jpegSize(out)).toEqual({ width: 40, height: 30 });
    expect(out.length).toBeLessThan(src.length);
    expect([out[0], out[1], out[out.length - 2], out[out.length - 1]]).toEqual([0xff, 0xd8, 0xff, 0xd9]);
  });
  test('a file with nothing to strip comes back the same; garbage is refused', () => {
    const p = fixture('progressive.jpg');
    expect(stripJpegMetadata(p)).toEqual(p);
    expect(stripJpegMetadata(new Uint8Array([1, 2, 3]))).toBeNull();
  });
});

describe('resizePlan', () => {
  test('two copies: at most 1600 and 800 on the long side, keeping the shape', () => {
    expect(resizePlan(6000, 4000)).toEqual({ large: { w: 1600, h: 1067 }, small: { w: 800, h: 533 } });
    expect(resizePlan(3000, 4000)).toEqual({ large: { w: 1200, h: 1600 }, small: { w: 600, h: 800 } });
    expect(resizePlan(1400, 1000)).toEqual({ large: { w: 1400, h: 1000 }, small: { w: 800, h: 571 } });
  });
  test('too small, or a strip', () => {
    expect(resizePlan(MIN_LONG_EDGE - 1, 800)).toBeNull();
    expect(resizePlan(8000, 1500)).toBeNull(); // panorama strip
    expect(resizePlan(0, 0)).toBeNull();
  });
});

describe('checkUpload', () => {
  const ok = { large: { w: 1600, h: 1067, bytes: 600_000 }, small: { w: 800, h: 533, bytes: 120_000 } };
  test('two copies of the size the browser was asked to make', () => {
    expect(checkUpload(ok)).toBeNull();
  });
  test('anything else is refused', () => {
    expect(checkUpload({ ...ok, large: { ...ok.large, w: 3000, h: 2000 } })).toMatch(/size/i);
    expect(checkUpload({ ...ok, large: { ...ok.large, w: 1000, h: 667 } })).toMatch(/size/i);
    expect(checkUpload({ ...ok, small: { ...ok.small, w: 1600, h: 1067 } })).toMatch(/size/i);
    expect(checkUpload({ ...ok, small: { ...ok.small, w: 800, h: 800 } })).toMatch(/shape/i);
    expect(checkUpload({ ...ok, large: { ...ok.large, bytes: 3_000_000 } })).toMatch(/large/i);
  });
});

describe('cleanPhotoCaption and cleanTakenOn', () => {
  test('a caption in words, kept to a line', () => {
    expect(cleanPhotoCaption('  Machhapuchhre   from Sarangkot\nat dawn ')).toBe('Machhapuchhre from Sarangkot at dawn');
    expect(cleanPhotoCaption('ab')).toBeNull();
    expect(cleanPhotoCaption('!!!!!!')).toBeNull();
    expect(cleanPhotoCaption('x'.repeat(141))).toBeNull();
  });
  test('the month it was taken, if given, not in the future', () => {
    const now = new Date('2026-12-11T00:00:00Z');
    expect(cleanTakenOn('2025-10', now)).toBe('2025-10');
    expect(cleanTakenOn('', now)).toBe('');
    expect(cleanTakenOn(undefined, now)).toBe('');
    expect(cleanTakenOn('2027-01', now)).toBeNull();
    expect(cleanTakenOn('1899-05', now)).toBeNull();
    expect(cleanTakenOn('2025-13', now)).toBeNull();
    expect(cleanTakenOn('Oct 2025', now)).toBeNull();
  });
});

describe('places', () => {
  test('a trek, a town in Nepal or a city abroad; nothing else', () => {
    expect(parsePlace('trek:annapurna-circuit')).toEqual({ kind: 'trek', slug: 'annapurna-circuit', name: 'Annapurna Circuit' });
    expect(parsePlace('city:pokhara')).toEqual({ kind: 'city', slug: 'pokhara', name: 'Pokhara' });
    expect(parsePlace('city:doha')).toEqual({ kind: 'city', slug: 'doha', name: 'Doha' });
    expect(parsePlace('')).toBeNull();
    expect(parsePlace(undefined)).toBeNull();
    expect(parsePlace('trek:nowhere')).toBe('invalid');
    expect(parsePlace('city:__proto__')).toBe('invalid');
    expect(parsePlace('voice:x')).toBe('invalid');
  });
  test('the choices for the form', () => {
    const groups = placeGroups();
    expect(groups.map((g) => g.label)).toEqual(['Treks', 'Towns in Nepal', 'Cities abroad']);
    for (const g of groups) for (const o of g.options) expect(parsePlace(o.value), o.value).not.toBe('invalid');
  });
});

describe('page photos and addresses', () => {
  test('only a landscape photo can head a page', () => {
    expect(canFeature(1600, 1067)).toBe(true);
    expect(canFeature(1200, 1600)).toBe(false);
    expect(canFeature(1600, 1500)).toBe(false);
  });
  test('the public copy', () => {
    expect(memberPhotoUrl('photos/members/abc-1f2e', 800)).toBe('https://images.onnepal.com/photos/members/abc-1f2e-800.jpg');
  });
});

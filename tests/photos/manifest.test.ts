import { describe, test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { allPhotos, allVoicePhotos, cityPhoto, trekPhoto, voiceCoverKey, voicePhoto } from '@/lib/photos';
import { allowedLicence, commonsPage } from '@/lib/photos/credit';
import { TREKS } from '@/lib/treks';
import { ALL_CITIES } from '@/lib/nepal-cities';

const picks = JSON.parse(readFileSync('scripts/photos/picks.json', 'utf8')) as Record<string, string | { file: string; caption?: string }>;

describe('the photo list', () => {
  const treks = new Set(TREKS.map((t) => t.slug));
  const cities = new Set(ALL_CITIES.map((c) => c.slug));

  test('every photo is for a page that exists and was chosen by hand', () => {
    for (const { kind, slug } of allPhotos()) {
      expect((kind === 'trek' ? treks : cities).has(slug), `${kind}:${slug}`).toBe(true);
      expect(picks[`${kind}:${slug}`], `${kind}:${slug} is not in picks.json`).toBeTruthy();
    }
  });

  test('every photo is the file that was picked, and every pick has its photo', () => {
    const shown = new Map([
      ...allPhotos().map(({ kind, slug, photo }): [string, typeof photo] => [`${kind}:${slug}`, photo]),
      ...allVoicePhotos().map(({ slug, photo }): [string, typeof photo] => [`voice:${slug}`, photo]),
    ]);
    for (const [id, pick] of Object.entries(picks)) {
      const photo = shown.get(id);
      expect(photo, `${id} is picked but not in the list: rebuild`).toBeTruthy();
      expect(photo!.source, id).toBe(commonsPage(typeof pick === 'string' ? pick : pick.file));
    }
    expect(shown.size).toBe(Object.keys(picks).length);
  });

  test('every photo is free to reuse and says who took it and where it came from', () => {
    for (const { kind, slug, photo } of allPhotos()) {
      const id = `${kind}:${slug}`;
      expect(allowedLicence(photo.licence), `${id} ${photo.licence}`).toBe(true);
      if (/^CC BY/i.test(photo.licence)) {
        expect(photo.author.trim(), `${id} needs its photographer`).not.toBe('');
        expect(photo.licenceUrl, `${id} needs a link to its licence`).toMatch(/^https:\/\/creativecommons\.org\/licenses\//);
      }
      expect(photo.source, id).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      expect(photo.caption.trim(), id).not.toBe('');
    }
  });

  test('every photo is our own copy, in the photos folder, with its size', () => {
    for (const { kind, slug, photo } of allPhotos()) {
      expect(photo.key, `${kind}:${slug}`).toMatch(new RegExp(`^photos/${kind === 'trek' ? 'treks' : 'cities'}/${slug}-[0-9a-f]{6}$`));
      expect(photo.w, `${kind}:${slug}`).toBeGreaterThanOrEqual(800);
      expect(photo.w / photo.h, `${kind}:${slug}`).toBeGreaterThan(1.1);
    }
  });

  test('voices covers are free to reuse, credited, our own copies, and take the place of a stored cover', () => {
    for (const { slug, photo } of allVoicePhotos()) {
      expect(allowedLicence(photo.licence), slug).toBe(true);
      if (/^CC BY/i.test(photo.licence)) expect(photo.author.trim(), slug).not.toBe('');
      expect(photo.author, `${slug}: a credit names the photographer, not a wiki page`).not.toMatch(/^User:/);
      expect(photo.key, slug).toMatch(new RegExp(`^photos/voices/${slug}-[0-9a-f]{6}$`));
      expect(photo.caption.trim(), slug).not.toBe('');
      expect(voiceCoverKey(slug, 'seed/voices/old.jpg', 800)).toBe(`${photo.key}-800.jpg`);
    }
    expect(voicePhoto('no-such-article')).toBeNull();
    expect(voiceCoverKey('no-such-article', 'seed/voices/old.jpg', 1600)).toBe('seed/voices/old.jpg');
  });

  test('a page without a photo has none; names every object has are not photos', () => {
    expect(trekPhoto('no-such-trek')).toBeNull();
    expect(cityPhoto('__proto__')).toBeNull();
    expect(trekPhoto('constructor')).toBeNull();
  });
});

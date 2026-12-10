import { describe, test, expect } from 'vitest';
import { treksNearCity } from '@/lib/treks/near';
import { fromNpr, parseAmount, toNpr } from '@/lib/convert';
import { festivalsIcs } from '@/lib/festivals-ics';
import type { Festival } from '@/lib/festivals';

describe('treksNearCity (true distance to the mapped line)', () => {
  const slugs = (city: string) => treksNearCity(city).map((n) => n.trek.slug);
  test('nearest first, each within 40 km, with the distance', () => {
    const near = treksNearCity('pokhara');
    expect(near.length).toBeGreaterThan(0);
    for (let i = 1; i < near.length; i++) expect(near[i].km).toBeGreaterThanOrEqual(near[i - 1].km);
    expect(near.every((n) => n.km <= 40)).toBe(true);
    expect(slugs('pokhara')).toContain('annapurna-base-camp-trek');
  });
  test('Everest Base Camp starts at Lukla and is nowhere near Kathmandu', () => {
    const ebc = treksNearCity('lukla').find((n) => n.trek.slug === 'everest-base-camp-trek');
    expect(ebc?.km).toBeLessThanOrEqual(2);
    expect(slugs('kathmandu')).not.toContain('everest-base-camp-trek');
  });
  test('a trek whose box comes close but whose line does not is left out', () => {
    expect(slugs('damauli')).not.toContain('manaslu-circuit'); // the line is about 53 km away
    const fromPokhara = treksNearCity('pokhara', 20).find((n) => n.trek.slug === 'annapurna-circuit');
    if (fromPokhara) expect(fromPokhara.km).toBeGreaterThan(15); // about 23 km, not 5
  });
  test('nothing for a plains city far from any trek, for a city abroad, or an unknown name', () => {
    expect(treksNearCity('biratnagar')).toEqual([]);
    expect(treksNearCity('sydney')).toEqual([]);
    expect(treksNearCity('nope')).toEqual([]);
  });
});

describe('currency conversion at Nepal Rastra Bank reference rates', () => {
  const aud = { buy: 97.2, sell: 97.8, unit: 1 };
  const jpy = { buy: 9.5, sell: 9.56, unit: 10 }; // quoted per 10 yen
  test('foreign money into rupees uses the buying rate', () => {
    expect(toNpr(100, aud)).toBe(9720);
    expect(toNpr(1000, jpy)).toBe(950);
  });
  test('rupees into foreign money uses the selling rate', () => {
    expect(fromNpr(9780, aud)).toBe(100);
    expect(fromNpr(956, jpy)).toBe(1000);
  });
  test('reads amounts the way people type them', () => {
    expect(parseAmount('1,000')).toBe(1000);
    expect(parseAmount('12,50,000')).toBe(1250000); // Nepali grouping
    expect(parseAmount(' 1 000.5 ')).toBe(1000.5);
    expect(parseAmount('12,5')).toBe(12.5); // a decimal comma
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
    expect(parseAmount('-5')).toBeNull();
  });
  test('bad input gives nothing rather than NaN', () => {
    expect(toNpr(Number.NaN, aud)).toBeNull();
    expect(toNpr(-5, aud)).toBeNull();
    expect(fromNpr(100, { buy: 0, sell: 0, unit: 1 })).toBeNull();
  });
});

describe('festivalsIcs', () => {
  const festivals: Festival[] = [
    { slug: 'dashain', name: 'Dashain', nepaliName: 'दशैं', emoji: '🪁', date: '2026-10-11', endDate: '2026-10-25', blurb: 'The longest festival; tika on the tenth day.', keywords: [] },
    { slug: 'holi', name: 'Holi, hills', nepaliName: 'होली', emoji: '🎨', date: '2027-03-22', blurb: 'Colours; a day later in the Terai.', keywords: [] },
  ];
  const ics = festivalsIcs(festivals, new Date('2026-12-10T05:00:00Z'));
  test('is a calendar with one all-day event per festival', () => {
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.trimEnd().endsWith('END:VCALENDAR')).toBe(true);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics).toContain('DTSTART;VALUE=DATE:20261011');
    expect(ics).toContain('DTEND;VALUE=DATE:20261026'); // the day after the last day
    expect(ics).toContain('DTSTART;VALUE=DATE:20270322');
    expect(ics).toContain('DTEND;VALUE=DATE:20270323');
  });
  test('names carry the Nepali name, commas are escaped, ids are stable, lines end in CRLF', () => {
    expect(ics).toContain('SUMMARY:Dashain (दशैं)');
    expect(ics).toContain('SUMMARY:Holi\\, hills (होली)');
    expect(ics).toContain('UID:dashain-2026-10-11@onnepal.com');
    expect(ics).toContain('URL:https://onnepal.com/festival/dashain');
    expect(ics.split('\r\n').length).toBeGreaterThan(15);
    expect(ics.replace(/\r\n/g, '')).not.toContain('\n');
  });
  test('semicolons and backslashes in text are escaped', () => {
    const odd = festivalsIcs([{ ...festivals[0], name: 'A; B', blurb: 'Tika; feasts \\ kites' }], new Date('2026-12-10T05:00:00Z'));
    expect(odd).toContain('SUMMARY:A\\; B (दशैं)');
    expect(odd).toContain('DESCRIPTION:Tika\\; feasts \\\\ kites');
  });
  test('no line is longer than 75 bytes (long descriptions are folded)', () => {
    const long = festivalsIcs([{ ...festivals[0], blurb: 'x'.repeat(300) }], new Date('2026-12-10T05:00:00Z'));
    for (const line of long.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
});

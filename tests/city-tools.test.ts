import { describe, test, expect } from 'vitest';
import { treksNear } from '@/lib/treks/near';
import { fromNpr, toNpr } from '@/lib/convert';
import { festivalsIcs } from '@/lib/festivals-ics';
import type { Festival } from '@/lib/festivals';

describe('treksNear', () => {
  test('finds treks around a city, nearest first, with the distance', () => {
    const near = treksNear(28.2096, 83.9856, 40); // Pokhara
    expect(near.length).toBeGreaterThan(0);
    expect(near.map((n) => n.trek.slug)).toContain('annapurna-base-camp-trek');
    for (let i = 1; i < near.length; i++) expect(near[i].km).toBeGreaterThanOrEqual(near[i - 1].km);
    expect(near.every((n) => n.km <= 40)).toBe(true);
  });
  test('Everest Base Camp is near Lukla and not near Kathmandu', () => {
    expect(treksNear(27.6857, 86.7278, 20).map((n) => n.trek.slug)).toContain('everest-base-camp-trek');
    expect(treksNear(27.7172, 85.324, 40).map((n) => n.trek.slug)).not.toContain('everest-base-camp-trek');
  });
  test('nothing near a point far from any trek; the list can be capped', () => {
    expect(treksNear(26.45, 87.27, 20)).toEqual([]); // Biratnagar plain
    expect(treksNear(28.2096, 83.9856, 200, 3)).toHaveLength(3);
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
  test('no line is longer than 75 bytes (long descriptions are folded)', () => {
    const long = festivalsIcs([{ ...festivals[0], blurb: 'x'.repeat(300) }], new Date('2026-12-10T05:00:00Z'));
    for (const line of long.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
});

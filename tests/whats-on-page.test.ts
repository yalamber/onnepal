import { describe, expect, it } from 'vitest';
import { eventIsOver, groupWhatsOn, type WhatsOnEntry } from '@/lib/whats-on';
import { whatsOnIcs } from '@/lib/whats-on-ics';

const entry = (o: Partial<WhatsOnEntry>): WhatsOnEntry => ({
  kind: 'festival', id: 'x', title: 'X', start: '2026-12-12', end: '2026-12-12', href: '/festival/x', places: [], ...o,
});
const TODAY = '2026-12-12';

describe('groupWhatsOn', () => {
  const list = [
    entry({ id: 'on', start: '2026-12-10', end: '2026-12-14' }),
    entry({ id: 'today', start: '2026-12-12', end: '2026-12-12' }),
    entry({ id: 'tomorrow', start: '2026-12-13', end: '2026-12-13' }),
    entry({ id: 'day7', start: '2026-12-19', end: '2026-12-19' }),
    entry({ id: 'day8', start: '2026-12-20', end: '2026-12-20' }),
    entry({ id: 'day30', start: '2027-01-11', end: '2027-01-11' }),
    entry({ id: 'day31', start: '2027-01-12', end: '2027-01-12' }),
    entry({ id: 'over', start: '2026-12-01', end: '2026-12-11' }),
  ];

  it('sorts into on now, this week, this month and later, by the day each starts', () => {
    const groups = groupWhatsOn(list, TODAY);
    expect(groups.map((g) => [g.key, g.items.map((i) => i.id)])).toEqual([
      ['now', ['on', 'today']],
      ['week', ['tomorrow', 'day7']],
      ['month', ['day8', 'day30']],
      ['later', ['day31']],
    ]);
    expect(groups.map((g) => g.title)).toEqual(['On now', 'In the next 7 days', 'In the next 30 days', 'Coming up']);
  });

  it('leaves out empty groups and anything already over', () => {
    expect(groupWhatsOn([entry({ id: 'over', start: '2026-12-01', end: '2026-12-11' })], TODAY)).toEqual([]);
    expect(groupWhatsOn([entry({ id: 'day31', start: '2027-01-12', end: '2027-01-12' })], TODAY).map((g) => g.key)).toEqual(['later']);
  });

  it('keeps an event abroad that ended yesterday, as the list itself does', () => {
    const abroad = entry({ kind: 'event', id: 'dallas', start: '2026-12-11', end: '2026-12-11', city: 'Dallas', href: '/events/dallas' });
    expect(groupWhatsOn([abroad], TODAY).map((g) => [g.key, g.items.length])).toEqual([['now', 1]]);
  });
});

describe('eventIsOver', () => {
  const nepal = (name: string) => (name === 'Pokhara' ? { name, lat: 28.2, lon: 83.98 } : null);

  it('goes by the last day, in Nepal', () => {
    expect(eventIsOver({ startDate: '2026-12-10', endDate: '2026-12-12', city: 'Pokhara' }, TODAY, nepal)).toBe(false);
    expect(eventIsOver({ startDate: '2026-12-10', endDate: '2026-12-11', city: 'Pokhara' }, TODAY, nepal)).toBe(true);
    expect(eventIsOver({ startDate: '2026-12-11', endDate: null, city: 'Pokhara' }, TODAY, nepal)).toBe(true);
    expect(eventIsOver({ startDate: '2026-12-12', endDate: null, city: 'Pokhara' }, TODAY, nepal)).toBe(false);
  });

  it('gives an event abroad, or with no town, one more day', () => {
    expect(eventIsOver({ startDate: '2026-12-11', endDate: null, city: 'Dallas' }, TODAY, nepal)).toBe(false);
    expect(eventIsOver({ startDate: '2026-12-10', endDate: null, city: 'Dallas' }, TODAY, nepal)).toBe(true);
    expect(eventIsOver({ startDate: '2026-12-11', endDate: null, city: null }, TODAY, nepal)).toBe(false);
  });

  it('reads an end typed before the start as a one-day event, and never calls a bad date over', () => {
    expect(eventIsOver({ startDate: '2026-12-20', endDate: '2026-12-02', city: 'Pokhara' }, TODAY, nepal)).toBe(false);
    expect(eventIsOver({ startDate: 'soon', endDate: null, city: 'Pokhara' }, TODAY, nepal)).toBe(false);
  });
});

describe('whatsOnIcs', () => {
  const now = new Date('2026-12-12T06:00:00Z');
  const ics = whatsOnIcs([
    entry({ id: 'tamu-lhosar', title: 'Tamu Lhosar', nepaliTitle: 'तमु ल्होसार', start: '2026-12-30', end: '2026-12-30', href: '/festival/tamu-lhosar', places: [{ name: 'Tundikhel, Kathmandu', lat: 27.702, lon: 85.3152, pin: 'site' }] }),
    entry({ kind: 'event', id: 'e1', title: 'Street festival; music, food', start: '2026-12-18', end: '2026-12-20', href: '/events/e1', city: 'Pokhara', venue: 'Lakeside', places: [{ name: 'Pokhara', lat: 28.2096, lon: 83.9856, pin: 'town' }] }),
    entry({ kind: 'event', id: 'e2', title: 'Dashain party', start: '2026-12-19', end: '2026-12-19', href: '/events/e2', city: 'Dallas', places: [] }),
  ], now);
  const lines = ics.split('\r\n');

  it('is a calendar with one all-day entry each, ending the day after its last day', () => {
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines.at(-2)).toBe('END:VCALENDAR');
    expect(ics.endsWith('\r\n')).toBe(true);
    expect(lines.filter((l) => l === 'BEGIN:VEVENT')).toHaveLength(3);
    expect(lines).toContain('DTSTART;VALUE=DATE:20261218');
    expect(lines).toContain('DTEND;VALUE=DATE:20261221');
    expect(lines).toContain('DTSTAMP:20261212T060000Z');
  });

  it('gives a festival the same id as the festivals calendar, so one subscribed to both shows once', () => {
    expect(lines).toContain('UID:tamu-lhosar-2026-12-30@onnepal.com');
    expect(lines).toContain('UID:event-e1@onnepal.com');
  });

  it('names the festival in both scripts, and where it is', () => {
    expect(lines).toContain('SUMMARY:Tamu Lhosar (तमु ल्होसार)');
    expect(lines).toContain('LOCATION:Tundikhel\\, Kathmandu');
    expect(lines).toContain('GEO:27.702;85.3152');
    expect(lines).toContain('URL:https://onnepal.com/festival/tamu-lhosar');
  });

  it('escapes text, puts an event at its venue and town, and gives no position for the town centre', () => {
    expect(lines).toContain('SUMMARY:Street festival\\; music\\, food');
    expect(lines).toContain('LOCATION:Lakeside\\, Pokhara');
    expect(lines).toContain('LOCATION:Dallas');
    expect(lines.filter((l) => l.startsWith('GEO:'))).toEqual(['GEO:27.702;85.3152']);
  });

  it('keeps every line within 75 bytes', () => {
    const long = whatsOnIcs([entry({ title: 'A very long festival name that goes on and on, with commas, and more words than a line can hold in one go' })], now);
    for (const l of long.split('\r\n')) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
  });
});

import { describe, it, expect } from 'vitest';
import { parseAimsCountry, parseNepalMarathon, sameRace, compareRaces } from '@/lib/race-check';

const PAGE = `
<div class="rcdi row alpha rule">
	<h3 style="margin-bottom: 0px;"><a href="https://aims-worldrunning.org/races/10511.html">Kathmandu Heritage Race</a></h3>
	</p>
<p><em>
       Next confirmed event:
       Sat  1 May 2027 <i class="fa-regular"><a title="Add to calendar" href="x.ics">&#xf073;</a></i>
</em></p></div>
<div><h3><a href="https://aims-worldrunning.org/races/1.html">Nepalgunj Marathon</a></h3>
<p><em> Next event: to be confirmed </em></p></div>
<div><h3><a href="https://aims-worldrunning.org/races/2.html">Tenzing Hillary Everest Marathon</a></h3>
<p><em> Next confirmed event: Sat 29 May 2027 </em></p></div>`;

describe('parseAimsCountry', () => {
  it('reads each race, its next confirmed date and its page', () => {
    expect(parseAimsCountry(PAGE)).toEqual([
      { name: 'Kathmandu Heritage Race', date: '2027-05-01', url: 'https://aims-worldrunning.org/races/10511.html' },
      { name: 'Nepalgunj Marathon', date: null, url: 'https://aims-worldrunning.org/races/1.html' },
      { name: 'Tenzing Hillary Everest Marathon', date: '2027-05-29', url: 'https://aims-worldrunning.org/races/2.html' },
    ]);
  });
});

describe('sameRace', () => {
  it('ignores punctuation and years', () => {
    expect(sameRace('Tenzing Hillary Everest Marathon', 'Tenzing-Hillary Everest Marathon 2027')).toBe(true);
    expect(sameRace('Kathmandu Marathon', 'Kathmandu Heritage Race 2027')).toBe(false);
    expect(sameRace('Lumbini Peace Marathon Running Around Buddha’s Home', 'Lumbini Peace Marathon 2027')).toBe(true);
    expect(sameRace('Pokhara International Marathon', 'Marathon')).toBe(false);
  });
});

describe('compareRaces', () => {
  const races = parseAimsCountry(PAGE);
  it('says which dates are listed, missing, different or unconfirmed', () => {
    const out = compareRaces(races, [
      { title: 'Tenzing-Hillary Everest Marathon 2027', startDate: '2027-05-29' },
      { title: 'Kathmandu Heritage Race 2027', startDate: '2027-05-08' },
    ], '2026-12-13');
    expect(out.map((s) => s.kind)).toEqual(['other-date', 'unconfirmed', 'listed']);
    expect(compareRaces(races, [], '2026-12-13')[0].kind).toBe('missing');
  });
  it('skips races already held', () => {
    expect(compareRaces(races, [], '2027-06-01').map((s) => s.race.name)).toEqual(['Nepalgunj Marathon']);
  });
});

describe('parseNepalMarathon', () => {
  it("dates each race by Nepal's day and links its page", () => {
    expect(parseNepalMarathon([
      { title: 'Kathmandu Marathon', eventDate: '2026-10-09T23:45:00.000Z', slug: 'kathmandu-marathon-1a02', status: 'completed' },
      { title: ' Pokhara Marathon 2027 ', eventDate: '2027-02-13T01:15:00.000Z', slug: 'pokhara-marathon-2027-x1', status: 'upcoming' },
      { title: 'Called off', eventDate: '2027-03-01T01:00:00.000Z', slug: 'off', status: 'cancelled' },
      { title: 'No date', slug: 'tbc' },
      { eventDate: '2027-03-01T01:00:00.000Z', slug: 'no-title' },
    ])).toEqual([
      { name: 'Kathmandu Marathon', date: '2026-10-10', url: 'https://nepalmarathon.run/events/kathmandu-marathon-1a02' },
      { name: 'Pokhara Marathon 2027', date: '2027-02-13', url: 'https://nepalmarathon.run/events/pokhara-marathon-2027-x1' },
      { name: 'No date', date: null, url: 'https://nepalmarathon.run/events/tbc' },
    ]);
  });
  it('matches our events by name', () => {
    const races = parseNepalMarathon([{ title: 'Pokhara Marathon 2027', eventDate: '2027-02-13T01:15:00.000Z', slug: 'p' }]);
    expect(compareRaces(races, [{ title: 'Pokhara Marathon 2027', startDate: '2027-02-13' }], '2026-12-13')[0].kind).toBe('listed');
  });
});

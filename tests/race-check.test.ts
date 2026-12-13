import { describe, it, expect } from 'vitest';
import { parseAimsCountry, sameRace, compareRaces } from '@/lib/race-check';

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

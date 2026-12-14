import { readFileSync } from 'node:fs';
import { describe, expect, test, vi } from 'vitest';
import { HOR, LOCAL } from '@/lib/elections';
import { OFFICES_NOTE, officeHref, officeSlug, officeTitle, officeTitleNe, parseOfficeSlug, toNepaliDigits, type OfficeRef } from '@/lib/offices/rules';
import { NAMED_OFFICES } from '@/lib/offices/rules';
import { TIERS, allOffices, currentTerm, earliestDay, levelOffices, officeBySlug, wardChairById, wardChairHref } from '@/lib/offices';
import { cleanChange, leftPhrase, officialSource, timeline, type Change } from '@/lib/offices/changes';
import { newsSubject, subjectFor } from '@/lib/elections/subjects';

// The ward chairs are read through the worker's assets binding; here, from the file itself. `unreadable` plays the
// binding failing.
const files = vi.hoisted(() => ({ unreadable: false }));
vi.mock('@/lib/elections/files', async () => {
  const { readFileSync: read } = await import('node:fs');
  return {
    readWardChairs: async () => {
      if (files.unreadable) return null;
      const f = JSON.parse(read('public/data/elections/local2022-ward-chairs.json', 'utf8')) as { rows: unknown[][] };
      return f.rows.map(([id, level, ward, en, ne, byUs, partyEn, partyNe, votes, unopposed, gender, age, candidates]) => ({
        id, level, ward, en, ne, enByOnNepal: byUs === 1, partyEn, partyNe, votes, unopposed: unopposed === 1, gender, age, candidates,
      }));
    },
  };
});

describe('office addresses', () => {
  test('each kind goes there and back', () => {
    const refs: OfficeRef[] = [
      { kind: 'house', constituency: 'jhapa-5' },
      { kind: 'head', level: 'kathmandu-kathmandu', post: 'Mayor' },
      { kind: 'deputy', level: 'kathmandu-kathmandu', post: 'Deputy mayor' },
      { kind: 'head', level: 'taplejung-aathrai-tribeni', post: 'Chair' },
      { kind: 'deputy', level: 'taplejung-aathrai-tribeni', post: 'Vice chair' },
      { kind: 'ward-chair', level: 'kathmandu-kathmandu', ward: 32 },
    ];
    for (const r of refs) expect(parseOfficeSlug(officeSlug(r))).toEqual(r);
    expect(officeHref(refs[2])).toBe('/offices/kathmandu-kathmandu-deputy-mayor');
  });

  test('what is not an office address', () => {
    for (const s of ['', 'mayor', '-mayor', 'kathmandu', 'house-', 'kathmandu-ward-0', 'Kathmandu-mayor', 'a/b-mayor', 'x-ward-123']) expect(parseOfficeSlug(s)).toBeNull();
  });

  test('titles', () => {
    expect(officeTitle({ kind: 'house', constituency: 'jhapa-5' }, 'Jhapa-5')).toBe('Member of the House of Representatives for Jhapa-5');
    expect(officeTitle({ kind: 'ward-chair', level: 'x', ward: 3 }, 'Bhojpur Municipality')).toBe('Ward 3 chair, Bhojpur Municipality');
    expect(officeTitleNe({ kind: 'ward-chair', level: 'x', ward: 12 }, 'भोजपुर नगरपालिका')).toBe('भोजपुर नगरपालिका वडा नं. १२ अध्यक्ष');
    expect(toNepaliDigits(2082)).toBe('२०८२');
  });

  test('the note says the holder may have changed', () => {
    expect(OFFICES_NOTE).toMatch(/not recorded yet/);
    expect(OFFICES_NOTE).toMatch(/may no longer hold/);
  });
});

describe('offices from the results', () => {
  const offices = allOffices();

  test('one office per seat elected, each with its own address that finds it again', () => {
    expect(offices).toHaveLength(NAMED_OFFICES.length + 165 + 1506 + 6743);
    expect(new Set(offices.map((o) => o.slug)).size).toBe(offices.length);
    for (const o of offices) expect(officeBySlug(o.slug)?.href).toBe(o.href);
  });

  test('offices that do not exist are not found', () => {
    expect(officeBySlug('kathmandu-kathmandu-chair')).toBeNull(); // a metropolitan city has a mayor
    expect(officeBySlug('kathmandu-kathmandu-ward-33')).toBeNull(); // 32 wards
    expect(officeBySlug('house-jhapa-6')).toBeNull();
    expect(officeBySlug('nowhere-mayor')).toBeNull();
  });

  test('a local level lists its head, deputy and wards', () => {
    const ktm = LOCAL.levels.find((l) => l.slug === 'kathmandu-kathmandu')!;
    const list = levelOffices(ktm);
    expect(list.map((o) => o.title).slice(0, 3)).toEqual(['Mayor of Kathmandu Metropolitan City', 'Deputy mayor of Kathmandu Metropolitan City', 'Ward 1 chair, Kathmandu Metropolitan City']);
    expect(list).toHaveLength(2 + 32);
  });

  test('the tiers count what is held', () => {
    const t = Object.fromEntries(TIERS.map((x) => [x.key, x]));
    expect(t.house.held).toBe(HOR.constituencies.length);
    expect(t['ward-chairs'].held).toBe(6743);
    expect(t['house-pr'].held).toBe(110);
  });

  test('the ward chairs file has one chair for every ward office', () => {
    const f = JSON.parse(readFileSync('public/data/elections/local2022-ward-chairs.json', 'utf8')) as { columns: string[]; rows: unknown[][] };
    expect(f.columns.slice(0, 3)).toEqual(['id', 'level', 'ward']);
    const keys = new Set(f.rows.map((r) => `${r[1]}|${r[2]}`));
    const wards = offices.filter((o) => o.ref.kind === 'ward-chair').map((o) => (o.ref.kind === 'ward-chair' ? `${o.ref.level}|${o.ref.ward}` : ''));
    expect(keys.size).toBe(wards.length);
    for (const k of wards) expect(keys.has(k)).toBe(true);
    // No date of birth, address or family name travels with them.
    expect(f.columns.join(' ')).not.toMatch(/birth|dob|address|father|mother|spouse|citizenship/i);
  });
});

describe('ward chairs', () => {
  test('a ward office names its chair, and the chair is found by id', async () => {
    const o = officeBySlug('kathmandu-kathmandu-ward-1')!;
    const t = await currentTerm(o);
    expect(t && t !== 'gone' && t.person.name).toBe('Bharat Lall Shrestha');
    const id = t && t !== 'gone' ? t.person.id : 0;
    const found = await wardChairById(id);
    expect(found && found !== 'gone' && found.office.slug).toBe('kathmandu-kathmandu-ward-1');
    expect(found && found !== 'gone' && wardChairHref(found.chair)).toBe(`/candidates/bharat-lall-shrestha-l${id}`);
    expect(await wardChairById(1)).toBeNull();
  });

  test('a ward chair takes news links; an unreadable file is not taken for "no such person"', async () => {
    const t = await currentTerm(officeBySlug('kathmandu-kathmandu-ward-1')!);
    const id = t && t !== 'gone' ? t.person.id : 0;
    expect((await newsSubject(subjectFor('l', id)))?.name).toBe('Bharat Lall Shrestha (ward 1 chair, Kathmandu)');
    // Once read, the rows are kept; a worker that has not read them yet and cannot:
    vi.resetModules();
    const fresh = { subjects: await import('@/lib/elections/subjects'), offices: await import('@/lib/offices') };
    files.unreadable = true;
    try {
      await expect(fresh.subjects.newsSubject(subjectFor('l', id))).rejects.toThrow();
      expect(await fresh.offices.currentTerm(fresh.offices.officeBySlug('kathmandu-kathmandu-ward-1')!)).toBe('gone');
      expect(await fresh.offices.wardChairById(id)).toBe('gone');
    } finally {
      files.unreadable = false;
    }
  });

  test('addresses with a leading zero are not offices', () => {
    expect(parseOfficeSlug('kathmandu-kathmandu-ward-03')).toBeNull();
    expect(parseOfficeSlug('house-jhapa-05')).toBeNull();
  });
});

describe('changes to who holds an office', () => {
  const base = { earliest: '2022-05-13', today: '2026-12-15' };
  const ok = { kind: 'left', reason: 'resigned', personEn: 'Balendra Shah', date: '2026-01-18', sourceUrl: 'https://kathmandu.gov.np/notice/1', agreed: true };

  test('a suggestion is cleaned, or says what is wrong', () => {
    const c = cleanChange(ok, base);
    expect(c.ok && c.value).toMatchObject({ kind: 'left', reason: 'resigned', date: '2026-01-18', sourceSite: 'kathmandu.gov.np' });
    expect(cleanChange({ ...ok, kind: 'gone' }, base).ok).toBe(false);
    expect(cleanChange({ ...ok, reason: 'appointed' }, base).ok).toBe(false); // a "took" reason for a departure
    for (const reason of ['toString', 'constructor', '__proto__', 'hasOwnProperty']) expect(cleanChange({ ...ok, reason }, base).ok).toBe(false);
    expect(cleanChange({ ...ok, kind: 'took', reason: 'by-election', personEn: '' }, base).ok).toBe(false); // who took it?
    expect(cleanChange({ ...ok, date: '2026-02-30' }, base).ok).toBe(false);
    expect(cleanChange({ ...ok, date: '2021-01-01' }, base).ok).toBe(false); // before the election
    expect(cleanChange({ ...ok, date: '2026-12-16' }, base).ok).toBe(false); // tomorrow
    expect(cleanChange({ ...ok, sourceUrl: 'http://localhost/x' }, base).ok).toBe(false);
    expect(cleanChange({ ...ok, note: '<b>hi</b>' }, base)).toMatchObject({ ok: true, value: { note: 'hi' } });
  });

  test('official sources are the government’s', () => {
    expect(officialSource('kathmandu.gov.np')).toBe(true);
    expect(officialSource('hr.parliament.gov.np')).toBe(true);
    expect(officialSource('election.gov.np')).toBe(true);
    expect(officialSource('kathmandupost.com')).toBe(false);
    expect(officialSource('gov.np.example.com')).toBe(false);
  });

  const elected = { name: 'Balendra Shah', nameNe: 'वालेन्द्र साह', party: 'Independent', how: 'Elected', from: '2022-05-13', href: '/candidates/x-l1', sources: [] };
  const change = (c: Partial<Change>): Change => ({ id: String(Math.random()), kind: 'left', reason: 'resigned', personEn: '', personNe: '', party: '', date: '2026-01-18', sourceUrl: 'https://a.gov.np/', sourceSite: 'a.gov.np', note: '', createdAt: 1, ...c });

  test('with no changes the elected holder holds it, unchanged', () => {
    const t = timeline(elected, []);
    expect(t.current?.name).toBe('Balendra Shah');
    expect(t.changed).toBe(false);
  });

  test('a departure leaves the office empty until someone takes it', () => {
    const t = timeline(elected, [change({})]);
    expect(t.current).toBeNull();
    expect(t.terms[0]).toMatchObject({ to: '2026-01-18', ended: 'Resigned' });
    const t2 = timeline(elected, [change({ kind: 'took', reason: 'acting', personEn: 'Sunita Dangol', date: '2026-01-19' }), change({})]);
    expect(t2.current).toMatchObject({ name: 'Sunita Dangol', how: 'Took charge as acting holder', from: '2026-01-19' });
    expect(t2.terms).toHaveLength(2);
    expect(t2.changed).toBe(true);
  });

  test('on one day a departure comes before an arrival, whatever order they were sent in', () => {
    for (const [leftAt, tookAt] of [[1, 2], [2, 1]]) {
      const t = timeline(elected, [
        change({ kind: 'took', reason: 'appointed', personEn: 'B', date: '2026-01-18', createdAt: tookAt }),
        change({ kind: 'left', reason: 'resigned', personEn: 'Balendra Shah', date: '2026-01-18', createdAt: leftAt }),
      ]);
      expect(t.terms.map((x) => [x.name, x.ended])).toEqual([['Balendra Shah', 'Resigned'], ['B', null]]);
      expect(t.current?.name).toBe('B');
    }
  });

  test('a departure names who left: it does not end someone else’s term', () => {
    // An acting holder took over, and the elected holder's formal resignation came later.
    const t = timeline(elected, [
      change({ kind: 'took', reason: 'acting', personEn: 'B', date: '2026-04-20' }),
      change({ kind: 'left', reason: 'resigned', personEn: 'balendra  shah', date: '2026-05-01' }),
    ]);
    expect(t.current?.name).toBe('B');
    expect(t.terms[0]).toMatchObject({ to: '2026-04-20', ended: 'Resigned', endedKey: 'resigned' });
    // Someone who never held it: set aside for an admin.
    const u = timeline(elected, [change({ personEn: 'Someone Else' })]);
    expect(u.current?.name).toBe('Balendra Shah');
    expect(u.unplaced).toHaveLength(1);
  });

  test('the same change recorded twice counts once', () => {
    const took = { kind: 'took' as const, reason: 'appointed', personEn: 'B', date: '2026-01-18' };
    const t = timeline(elected, [change({}), change({ ...took, createdAt: 2 }), change({ ...took, createdAt: 3 })]);
    expect(t.terms.map((x) => x.name)).toEqual(['Balendra Shah', 'B']);
    expect(t.unplaced).toHaveLength(1);
  });

  test('how a departure reads after a name', () => {
    expect(leftPhrase('suspended')).toBe('was suspended');
    expect(leftPhrase('term-ended')).toBe('came to the end of their term');
    expect(leftPhrase(null)).toBe('left office');
  });

  test('a departure from an empty office is set aside, not applied', () => {
    const t = timeline(null, [change({})]);
    expect(t.current).toBeNull();
    expect(t.unplaced).toHaveLength(1);
    expect(t.changed).toBe(false);
  });

  test('named offices have addresses and no election', async () => {
    expect(parseOfficeSlug('prime-minister')).toEqual({ kind: 'named', key: 'prime-minister' });
    const o = officeBySlug('chief-minister-gandaki')!;
    expect(o.title).toBe('Chief Minister of Gandaki Province');
    expect(await currentTerm(o)).toBeNull();
    expect(earliestDay(o)).toBe('2015-09-20');
  });
});

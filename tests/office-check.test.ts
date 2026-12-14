import { describe, expect, test, vi } from 'vitest';
import { HOR } from '@/lib/elections';
import { PARLIAMENT, headlineFlags, houseFlags, memberForSeat, neKey, partyListMembers, roleFlags, samePerson, saysLeft, type Seat } from '@/lib/offices/parliament';

const seats: Seat[] = HOR.constituencies.map((c) => ({
  office: `house-${c.slug}`, title: c.nameEn, districtSlug: c.districtSlug, number: c.number, holderNe: c.winner?.ne ?? null, holder: c.winner?.latin ?? null,
}));

describe('Parliament’s list', () => {
  test('holds the House: 165 constituency members and 110 from party lists, each seat once', () => {
    expect(PARLIAMENT.members).toHaveLength(275);
    expect(partyListMembers()).toHaveLength(110);
    for (const s of seats) expect(memberForSeat(s.districtSlug, s.number), s.office).not.toBeNull();
  });

  test('keeps no date of birth, photo or account', () => {
    const keys = new Set(PARLIAMENT.members.flatMap((m) => Object.keys(m)));
    expect([...keys].sort()).toEqual(['districtSlug', 'en', 'kind', 'ne', 'number', 'partyEn', 'partyNe', 'pid', 'role']);
  });

  test('the winners of the 2026 election are the members it lists: no flags', () => {
    expect(houseFlags(seats)).toEqual([]);
  });

  test('a seat whose recorded holder is someone else is flagged', () => {
    const s = { ...seats.find((x) => x.office === 'house-jhapa-5')!, holder: 'Somebody Else', holderNe: 'अर्को मान्छे' };
    const f = houseFlags([s]);
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ kind: 'different-member', office: 'house-jhapa-5', recorded: 'Somebody Else' });
    expect(f[0].found).toMatch(/Parliament lists/);
  });

  test('Speaker and Deputy Speaker: flagged until recorded, then quiet', () => {
    const titles = { speaker: 'Speaker', 'deputy-speaker': 'Deputy Speaker' };
    expect(roleFlags({ speaker: null, 'deputy-speaker': null }, titles).map((f) => f.kind)).toEqual(['role-unrecorded', 'role-unrecorded']);
    const sp = PARLIAMENT.members.find((m) => m.role === 'speaker')!;
    const dsp = PARLIAMENT.members.find((m) => m.role === 'deputy-speaker')!;
    expect(roleFlags({ speaker: sp.en, 'deputy-speaker': dsp.ne }, titles)).toEqual([]);
    expect(roleFlags({ speaker: 'Someone', 'deputy-speaker': dsp.en }, titles).map((f) => f.kind)).toEqual(['role-different']);
  });
});

describe('names compared across lists', () => {
  test('titles, brackets and spelling variants', () => {
    expect(samePerson('तोसीमा कार्की', 'डा. तोसिमा कार्की')).toBe(true);
    expect(samePerson('जगदीश खरेल', 'जगदिश खरेल (दोलखा)')).toBe(true);
    expect(samePerson('सुहाङ नेम्बाङ', 'सुहाङ्ग नेम्वाङ्ग')).toBe(true);
    expect(samePerson('यज्ञमणि न्याैपाने', 'यज्ञमणि न्यौपाने')).toBe(true);
    expect(samePerson('बुद्ध रत्न महर्जन', 'बुद्ध रत्‍न महर्जन')).toBe(true);
    expect(samePerson('इन्दिरा राना मगर', 'इन्दिरा राना')).toBe(true);
    expect(samePerson('अमरेश कुमार सिह', 'डा. अमरेश कुमार सिंह')).toBe(true);
    expect(samePerson('अचुत्तम लामिछाने', 'अचुतम लामिछाने')).toBe(true);
    expect(samePerson('राम', 'राम बहादुर थापा')).toBe(false);
    expect(samePerson('राम बहादुर थापा', 'श्याम बहादुर थापा')).toBe(false);
    expect(neKey('डा. स्वर्णिम वाग्ले')).toBe(neKey('स्वर्णिम बाग्ले'));
  });
});

describe('headlines', () => {
  const holders = [
    { office: 'pokhara-pokhara-mayor', title: 'Mayor of Pokhara Metropolitan City', en: 'Dhanraj Acharya', ne: 'धनराज आचार्य', place: ['Pokhara', 'पोखरा'] },
    { office: 'a-ward-1', title: 'Ward 1 chair, A', en: 'Ram Bahadur Thapa', ne: 'राम बहादुर थापा', place: ['Dhading', 'धादिङ'] },
    { office: 'b-ward-2', title: 'Ward 2 chair, B', en: 'Ram Bahadur Thapa', ne: 'राम बहादुर थापा', place: ['Rolpa', 'रोल्पा'] },
  ];
  const h = (title: string) => ({ title, url: `https://example.com/${encodeURIComponent(title)}`, source: 'Example', publishedAt: 0 });

  test('says someone left', () => {
    expect(saysLeft('Pokhara mayor Dhanraj Acharya resigns')).toBe(true);
    expect(saysLeft('मेयर आचार्यको राजीनामा')).toBe(true);
    expect(saysLeft('Pokhara mayor inaugurates a road')).toBe(false);
  });

  test('a holder named in a headline that says they left is a lead', () => {
    const f = headlineFlags([h('Pokhara mayor Dhanraj Acharya resigns'), h('Dhanraj Acharya inaugurates a road')], holders);
    expect(f.map((x) => x.office)).toEqual(['pokhara-pokhara-mayor']);
    expect(headlineFlags([h('धनराज आचार्यको राजीनामा')], holders)).toHaveLength(1);
  });

  test('a ward chair needs their place in the headline too', () => {
    const ward = [{ ...holders[0], office: 'c-ward-3', needsPlace: true }];
    expect(headlineFlags([h('Dhanraj Acharya resigns')], ward)).toEqual([]);
    expect(headlineFlags([h('Pokhara: Dhanraj Acharya resigns')], ward)).toHaveLength(1);
  });

  test('a name several holders share needs their place too', () => {
    expect(headlineFlags([h('Ram Bahadur Thapa resigns')], holders)).toEqual([]);
    expect(headlineFlags([h('Rolpa ward chair Ram Bahadur Thapa resigns')], holders).map((x) => x.office)).toEqual(['b-ward-2']);
  });
});

describe('once a day, from the cron', () => {
  test('runs once per Nepal day, and tells the admins only about flags it has not seen', async () => {
    vi.resetModules();
    const state = { day: '', seen: [] as string[], dismissed: [] as string[] };
    const notes: string[] = [];
    vi.doMock('@/lib/db/queries/office-check', () => ({
      readCheckState: async () => ({ ...state }),
      writeCheckState: async (_: unknown, s: typeof state) => { Object.assign(state, s); },
    }));
    vi.doMock('@/lib/db/queries/notifications', () => ({ notifyAllAdmins: async (_: unknown, n: { title: string }) => { notes.push(n.title); } }));
    vi.doMock('@/lib/db/queries/daily', () => ({ getNewsSince: async () => [] }));
    vi.doMock('@/lib/db/queries/office-changes', () => ({ approvedChangesByOffice: async () => new Map() }));
    vi.doMock('@/lib/elections/files', () => ({ readWardChairs: async () => [] }));
    const { officeCheckDaily } = await import('@/lib/offices/check');
    const db = {} as never;
    const day1 = new Date('2026-12-15T03:00:00Z');
    expect(await officeCheckDaily(db, day1)).toBe('2 flags, 2 new'); // the Speaker and Deputy Speaker, not recorded
    expect(notes).toEqual(['The daily check of office holders found 2 new things to look at']);
    expect(await officeCheckDaily(db, new Date('2026-12-15T10:00:00Z'))).toBe('already run today');
    expect(await officeCheckDaily(db, new Date('2026-12-16T03:00:00Z'))).toBe('2 flags, 0 new');
    expect(notes).toHaveLength(1);
    vi.doUnmock('@/lib/db/queries/office-check');
    vi.doUnmock('@/lib/db/queries/notifications');
    vi.doUnmock('@/lib/db/queries/daily');
    vi.doUnmock('@/lib/db/queries/office-changes');
    vi.doUnmock('@/lib/elections/files');
  });
});

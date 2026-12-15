import { describe, expect, test } from 'vitest';
import { romanise, slugify } from '@/lib/elections/translit';
import {
  HOR, LOCAL, constituenciesIn, constituencyBySlug, horCandidateHref, horCandidateWhere, localHead, localHeadHref, localLevelBySlug, parseCandidateSlug,
} from '@/lib/elections';
import { newsSubject, subjectFor } from '@/lib/elections/subjects';
import { DISTRICTS } from '@/lib/districts';
import names from '@/lib/districts/locallevel-names.json';

describe('romanising names', () => {
  test.each([
    ['क्षितिज थेबे', 'Kshitij Thebe'], ['शेरबहादुर देउवा', 'Sherbahadur Deuba'], ['रामचन्द्र पौडेल', 'Ramchandra Paudel'],
    ['उपेन्द्र यादव', 'Upendra Yadav'], ['अमरेश कुमार सिंह', 'Amresh Kumar Singh'], ['रवि लामिछाने', 'Rabi Lamichhane'],
    ['के.पी शर्मा ओली', 'K.P. Sharma Oli'], ['डा. बाबुराम भट्टराई', 'Dr. Baburam Bhattarai'], ['मिश्र', 'Mishra'], ['सूर्य', 'Surya'],
    ['जनकपुर', 'Janakpur'], ['यज्ञमणि न्याैपाने', 'Yagyamani Nyaupane'], ['तामाङ्ग', 'Tamang'], ['विश्‍व नाथ', 'Bishwa Nath'], ['शंकर', 'Shankar'], ['तिल कुमार मेन्याङवो [लिम्बु]', 'Til Kumar Menyangbo [Limbu]'],
  ])('%s → %s', (ne, latin) => expect(romanise(ne)).toBe(latin));
  test('stray marks are dropped', () => expect(romanise('ःः राम')).not.toMatch(/[\u0900-\u097F]/));
  test('Latin passes through; addresses are plain', () => {
    expect(romanise('Balen Shah')).toBe('Balen Shah');
    expect(slugify('नितिमा भण्डारी (कार्की)')).toBe('nitima-bhandari-karki');
  });
});

describe('House of Representatives 2026', () => {
  test('165 constituencies, 275 seats, one winner each', () => {
    expect(HOR.constituencies).toHaveLength(165);
    expect(HOR.parties.reduce((s, p) => s + p.prSeats + p.fptpSeats, 0)).toBe(275);
    expect(HOR.parties.reduce((s, p) => s + p.prSeats, 0)).toBe(110);
    for (const c of HOR.constituencies) expect(c.winner, c.slug).toBeTruthy();
    expect(new Set(HOR.constituencies.map((c) => c.slug)).size).toBe(165);
  });
  test('known results', () => {
    const j5 = constituencyBySlug('jhapa-5')!;
    expect(j5.winner).toMatchObject({ latin: 'Balendra Shah', votes: 68_348, partyEn: 'Rastriya Swatantra Party' });
    expect(constituencyBySlug('sarlahi-4')!.winner?.votes).toBe(35_688);
    expect(HOR.parties[0]).toMatchObject({ en: 'Rastriya Swatantra Party', prSeats: 57, fptpSeats: 125 });
  });
  test('every constituency is in a district the site knows', () => {
    const known = new Set(DISTRICTS.map((d) => d.name));
    for (const c of HOR.constituencies) expect(known.has(c.district), c.district).toBe(true);
    expect(constituenciesIn('Kathmandu')).toHaveLength(10);
  });
  test('candidate addresses go both ways', () => {
    const w = constituencyBySlug('jhapa-5')!.winner!;
    const href = horCandidateHref(w.id, w.latin);
    expect(href).toBe(`/candidates/balendra-shah-h${w.id}`);
    expect(parseCandidateSlug(href.slice('/candidates/'.length))).toEqual({ kind: 'h', id: w.id, name: 'balendra-shah' });
    expect(horCandidateWhere(w.id)?.constituency.slug).toBe('jhapa-5');
    expect(parseCandidateSlug('nonsense')).toBeNull();
    expect(horCandidateWhere(1)).toBeNull();
  });
});

describe('local elections 2022', () => {
  test('753 local levels, two heads each, paired with the boundary files', () => {
    expect(LOCAL.levels).toHaveLength(753);
    for (const l of LOCAL.levels) expect(l.heads, l.slug).toHaveLength(2);
    expect(Object.keys((names as { names: Record<string, unknown> }).names)).toHaveLength(753);
  });
  test('Kathmandu’s mayor', () => {
    const k = localLevelBySlug('kathmandu-kathmandu')!;
    expect(k.heads[0]).toMatchObject({ post: 'Mayor', en: 'Balendra Shah', partyEn: 'Independent', votes: 61_767 });
    expect(localHead(k.heads[0].id)?.level.slug).toBe('kathmandu-kathmandu');
    expect(localHeadHref(k.heads[0])).toBe(`/candidates/balendra-shah-l${k.heads[0].id}`);
  });
  test('renamed local levels carry their new name and the old one', () => {
    expect(LOCAL.levels.find((l) => l.boundaryName === 'Pandav Gupha')?.name).toBe('Jagannath');
    expect(LOCAL.levels.filter((l) => l.boundaryName)).toHaveLength(7);
  });
});

describe('news subjects', () => {
  test('only candidates with a page take news', async () => {
    const w = constituencyBySlug('jhapa-5')!.winner!;
    expect(await newsSubject(subjectFor('h', w.id))).toEqual({ name: 'Balendra Shah (Jhapa-5)', href: horCandidateHref(w.id, w.latin) });
    const head = localLevelBySlug('kathmandu-kathmandu')!.heads[0];
    expect((await newsSubject(subjectFor('l', head.id)))?.name).toBe('Balendra Shah (Mayor, Kathmandu)');
    expect(await newsSubject('candidate:h1')).toBeNull();
    expect(await newsSubject('city:doha')).toBeNull();
  });
});

describe('Provincial assemblies 2022', () => {
  test('330 directly elected seats, one winner each, as many per province as the Constitution gives', async () => {
    const { PA, PA_SEATS, paConstituencyBySlug, paConstituenciesIn } = await import('@/lib/elections');
    expect(PA.constituencies).toHaveLength(330);
    for (const c of PA.constituencies) {
      expect(c.winner, c.slug).toBeTruthy();
      expect(c.slug).toMatch(/^[a-z-]+-\d{1,2}[ab]$/);
      expect(c.winner!.latin, c.slug).not.toMatch(/[ऀ-ॿ]/);
      expect(c.winner!.partyNe, c.slug).not.toMatch(/एकल चुनाव चिन्ह/);
    }
    expect(new Set(PA.constituencies.map((c) => c.slug)).size).toBe(330);
    for (const [prov, s] of Object.entries(PA_SEATS)) expect(PA.constituencies.filter((c) => c.province === prov).length, prov).toBe(s.direct);
    expect(Object.values(PA_SEATS).reduce((n, s) => n + s.direct + s.list, 0)).toBe(550);
    // Two to each House constituency: the same districts and numbers as the House's 165.
    expect(new Set(PA.constituencies.map((c) => `${c.district}-${c.house}`))).toEqual(new Set(HOR.constituencies.map((c) => c.nameEn)));
    expect(paConstituenciesIn('Bhaktapur').map((c) => c.slug)).toEqual(['bhaktapur-1a', 'bhaktapur-1b', 'bhaktapur-2a', 'bhaktapur-2b']);
    // The chief ministers of Bagmati and Madhesh after the election.
    expect(paConstituencyBySlug('dhading-1b')!.winner).toMatchObject({ ne: 'शालिक राम जम्कट्टेल', votes: 19_929 });
    expect(paConstituencyBySlug('bara-1b')!.winner).toMatchObject({ ne: 'सरोज कुमार यादव', partyEn: 'Janata Samajwadi Party, Nepal' });
  });
  test('every provincial constituency is in a district the site knows', async () => {
    const { PA } = await import('@/lib/elections');
    const known = new Map(DISTRICTS.map((d) => [d.name, d.slug]));
    for (const c of PA.constituencies) expect(known.get(c.district), c.district).toBe(c.districtSlug);
  });
});

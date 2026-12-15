import { describe, expect, it } from 'vitest';
import { PORTFOLIO_EN, PM_EN, cleanName, parseTerms, termLabel, titleEn, adYears } from '@/lib/government/rules';
import { CABINET, PRIME_MINISTERS, ministerRows, primeMinisterRows, cabinetDates } from '@/lib/government';

describe('the cabinet file', () => {
  it('has one prime minister and every portfolio in English', () => {
    expect(CABINET.members.filter((m) => m.role === 'prime-minister')).toHaveLength(1);
    for (const m of CABINET.members) for (const p of m.portfolios) expect(PORTFOLIO_EN[p], p).toBeTruthy();
  });
  it('keeps no honorific and links only government sites', () => {
    for (const m of CABINET.members) {
      expect(m.ne).not.toMatch(/^श्री/);
      if (m.site) expect(m.site).toMatch(/^https:\/\/[a-z0-9.-]+\.gov\.np\/?$/);
    }
  });
  it('gives a seat only when one member of the House has the name', () => {
    for (const r of ministerRows()) {
      if (r.ambiguous) expect(r.house).toBeNull();
      if (r.spelled === 'parliament') expect(r.house).not.toBeNull();
    }
  });
  it('dates the forming in both calendars', () => {
    const d = cabinetDates();
    expect(d.formed?.bs).toMatch(/^\d{4}\/\d{2}\/\d{2}$/);
    expect(d.formed?.ad).toBeTruthy();
  });
});

describe('the prime ministers', () => {
  it('has an English name for every number on the list', () => {
    for (const r of PRIME_MINISTERS.list) expect(PM_EN[r.n], String(r.n)).toBeTruthy();
  });
  it('reads every printed term but the one the office misprints', () => {
    const unread = primeMinisterRows().flatMap((r) => r.unread);
    expect(unread.length).toBeLessThanOrEqual(1);
  });
});

describe('reading terms', () => {
  it('reads full dates, years, several to a line and a title', () => {
    expect(parseTerms(['वि.सं. २०८२/०५/२७ देखि २०८२/१२/१३']).terms[0]).toMatchObject({ from: { y: 2082, m: 5, d: 27 }, to: { y: 2082, m: 12, d: 13 } });
    expect(parseTerms(['वि.सं.२०३० - २०३२, वि.सं . २०४२']).terms.map((t) => [t.from.y, t.to?.y ?? null])).toEqual([[2030, 2032], [2042, null]]);
    expect(parseTerms(['प्रधानमन्त्री- वि.सं. २०२३ - २०२५,']).terms[0]).toMatchObject({ from: { y: 2023 }, to: { y: 2025 }, title: 'Prime Minister' });
    expect(parseTerms(['वि.सं २०७८|०३|२९-२०७९|०९|१०']).terms[0].to).toEqual({ y: 2079, m: 9, d: 10 });
  });
  it('drops a term printed twice and leaves a misprint unread', () => {
    const r = parseTerms(['वि.सं २०७८|०३|२९-२०७९|०९|१०', 'वि.सं २०७८|०३|२९ देखि २०७९|०९|१०', 'बि.सं. १९०२ — १९०']);
    expect(r.terms).toHaveLength(1);
    expect(r.unread).toEqual(['बि.सं. १९०२ — १९०']);
  });
  it('labels in both calendars', () => {
    // Sushila Karki was sworn in on 12 September 2025; K.P. Sharma Oli on 12 October 2015.
    expect(termLabel(parseTerms(['वि.सं. २०८२/०५/२७ देखि २०८२/१२/१३']).terms[0])).toEqual({ bs: '2082/05/27 to 2082/12/13 BS', ad: '12 Sep 2025 to 27 Mar 2026' });
    expect(termLabel(parseTerms(['वि.सं. २०७२।६।२५ देखि २०७३।४।१९']).terms[0]).ad).toBe('12 Oct 2015 to 3 Aug 2016');
    expect(termLabel(parseTerms(['वि.सं. २०६१ - २०६१']).terms[0])).toEqual({ bs: '2061 BS', ad: '2004/05' });
    expect(adYears(2056)).toBe('1999/00');
  });
});

describe('names and titles', () => {
  it('drops the honorific', () => {
    expect(cleanName('श्री वालेन्द्र शाह')).toBe('वालेन्द्र शाह');
    expect(cleanName('डा. स्वर्णिम वाग्ले')).toBe('डा. स्वर्णिम वाग्ले');
  });
  it('translates the titles', () => {
    expect(titleEn('मन्त्रिपरिषद्का अध्यक्ष')).toBe('Chair of the Council of Ministers');
    expect(titleEn('अध्यक्ष मन्त्रिपरिषद्')).toBe('Chair of the Council of Ministers');
    expect(titleEn('मुख्तियार')).toBe('Mukhtiyar');
  });
});

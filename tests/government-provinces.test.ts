import { describe, expect, it } from 'vitest';
import { listedAsLeft, openTerm, provincePortfolioEn, provinceView, provinceName, type ProvinceRead } from '@/lib/government/provinces-rules';
import { PROVINCES_GOV, provinceGovs } from '@/lib/government/provinces';

const base: ProvinceRead = { slug: 'x', urls: {}, members: [], cmPage: null, former: [], formed: [] };
const cab = [
  { role: 'chief-minister' as const, ne: 'राम बहादुर थापा', portfolios: ['मुख्यमन्त्री तथा मन्त्रिपरिषद्को कार्यालय'] },
  { role: 'minister' as const, ne: 'सीता कुमारी राई', portfolios: ['अर्थ मन्त्रालय'] },
];

describe('what a province shows', () => {
  it('shows a listed cabinet', () => {
    expect(provinceView({ ...base, members: cab })).toMatchObject({ status: 'listed', cm: 'राम बहादुर थापा' });
  });
  it('names no one when the office’s pages disagree', () => {
    const v = provinceView({ ...base, members: cab, cmPage: 'हरि प्रसाद यादव' });
    expect(v.status).toBe('conflict');
    expect(v.cm).toBeNull();
    expect(v.members).toEqual([]);
  });
  it('names no one when the office’s own list shows the named one as having left', () => {
    const former = [{ ne: 'राम बहादुर थापा', from: '2080-01-01', to: '2082-01-01' }, { ne: 'अर्को मान्छे', from: '2082-01-02', to: null }];
    expect(provinceView({ ...base, members: cab, former }).status).toBe('conflict');
  });
  it('gives the chief minister alone when only they are named', () => {
    expect(provinceView({ ...base, cmPage: 'मंगलबहादुर शाही' })).toMatchObject({ status: 'cm-only', cm: 'मंगलबहादुर शाही', members: [] });
  });
  it('falls back to the open term of the office’s list, and says so', () => {
    const former = [{ ne: 'क', from: '2079-09-25', to: '2080-03-21' }, { ne: 'हिक्मत कुमार कार्की', from: '2081-01-27', to: null }];
    const v = provinceView({ ...base, former });
    expect(v).toMatchObject({ status: 'cm-from-list', cm: 'हिक्मत कुमार कार्की' });
    expect(v.reason).toContain('2081/01/27 BS');
  });
  it('reads open terms and departures', () => {
    expect(openTerm([{ ne: 'क', from: '2080-01-01', to: '2081-01-01' }])).toBeNull();
    expect(listedAsLeft('क ख', [{ ne: 'क ख', from: null, to: null }])).toBe(false);
  });
});

describe('names and ministries', () => {
  it('drops honorifics', () => {
    expect(provinceName('मा. किरण थापा मगर')).toBe('किरण थापा मगर');
    expect(provinceName('माननीय मुख्यमन्त्री')).toBe('मुख्यमन्त्री');
  });
  it('translates ministries word by word, or not at all', () => {
    expect(provincePortfolioEn('भूमि व्यवस्था, कृषि तथा सहकारी मन्त्रालय')).toBe('Land Management, Agriculture and Cooperatives');
    expect(provincePortfolioEn('बिना विभागीय')).toBe('Without portfolio');
    expect(provincePortfolioEn('भौतिक पूर्वाधार विकास मन्त्राल')).toBe('Physical Infrastructure Development');
    expect(provincePortfolioEn('अज्ञात मन्त्रालय')).toBeNull();
  });
});

describe('the stored file', () => {
  it('has all seven provinces under the site’s own addresses', () => {
    expect(PROVINCES_GOV.provinces.map((p) => p.slug).sort()).toEqual(['bagmati', 'gandaki', 'karnali', 'koshi', 'lumbini', 'madhesh', 'sudurpashchim']);
  });
  it('keeps no phone numbers', () => {
    expect(JSON.stringify(PROVINCES_GOV)).not.toMatch(/9[78]\d{8}|[९][७८][०-९]{8}/);
  });
  it('has English for every ministry it lists', () => {
    for (const g of provinceGovs()) for (const m of g.members) for (const x of m.portfolios) expect(x.en, x.ne).toBeTruthy();
  });
});

import { describe, it, expect } from 'vitest';
import { districtInHeadline, newsPins } from '@/lib/map/news-pins';
import { newsPopup, newsToGeoJSON, NEWS_POPUP_LIST } from '@/lib/map/news-layer';

const NOW = Date.UTC(2026, 11, 13, 6, 0);
const H = 3_600_000;
const item = (title: string, hoursAgo: number, extra: Partial<{ link: string; sourceName: string; lang: 'en' | 'np' }> = {}) => ({
  title, publishedAt: NOW - hoursAgo * H, link: extra.link ?? `https://example.com/${encodeURIComponent(title)}`,
  sourceName: extra.sourceName ?? 'Example Post', lang: extra.lang ?? 'en' as const,
});

describe('newsPins', () => {
  it('puts each recent headline at the town it names, newest town first', () => {
    const pins = newsPins([
      item('Dumre-Besisahar road to remain closed for 7.5 hours daily', 3),
      item('पोखरामा आधाभन्दा बढी सार्वजनिक सवारी प्रदूषण परीक्षणमा अनुत्तीर्ण', 1, { lang: 'np' }),
      item('Pokhara lakeside cleaned up', 5),
      item('Parliament meets again', 2),
    ], NOW);
    expect(pins.map((p) => [p.slug, p.items.length])).toEqual([['pokhara', 2], ['besisahar', 1]]);
    expect(pins[0].items[0].lang).toBe('np');
    expect(pins[0]).toMatchObject({ name: 'Pokhara' });
    expect(Number.isFinite(pins[0].lat) && Number.isFinite(pins[0].lon)).toBe(true);
  });

  it('leaves out old, future-dated and non-web headlines, and repeats', () => {
    const pins = newsPins([
      item('Old news from Dharan', 49),
      item('Dharan news from the future', -2),
      item('Dharan story with a bad link', 1, { link: 'javascript:alert(1)' }),
      item('बागलुङमा ‘नगरकी छोरी’ कार्यक्रम', 1, { lang: 'np', link: 'https://a.example/1' }),
      item('बागलुङमा ‘नगरकी छोरी’ कार्यक्रम', 2, { lang: 'np', link: 'https://b.example/2' }),
    ], NOW);
    expect(pins.map((p) => [p.slug, p.items.length])).toEqual([['baglung', 1]]);
  });

  it('goes to the town when a district is named first, and counts past what it keeps', () => {
    expect(newsPins([item('Chitwan farmers sell crops in Pokhara', 1)], NOW).map((p) => p.slug)).toEqual(['pokhara']);
    expect(newsPins([item('Chitwan farmers sell crops in Pokhara', 1)], NOW)[0]).toMatchObject({ kind: 'town', href: '/city/pokhara' });
    expect(newsPins([item('Kathmandu to Mustang flights resume', 1)], NOW).map((p) => p.slug)).toEqual(['kathmandu']);
    const many = Array.from({ length: 15 }, (_, i) => item(`Dharan story number ${i}`, 1 + i / 10));
    const [pin] = newsPins(many, NOW);
    expect([pin.items.length, pin.total]).toEqual([12, 15]);
  });
});

describe('newsToGeoJSON and newsPopup', () => {
  const envelope = { pins: [
    { name: 'Pokhara', lat: 28.2, lon: 83.98, items: [
      { title: 'One', source: 'Kathmandu Post', link: 'https://kathmandupost.com/1', publishedAt: NOW - 2 * H },
      { title: 'Two', source: 'Setopati', link: 'javascript:alert(1)', publishedAt: NOW - H },
    ] },
    { name: 'Nowhere', lat: 'x', lon: 1, items: [] },
  ] };

  it('draws one pin per town with its count, and drops links that are not to the web', () => {
    const fc = newsToGeoJSON(envelope, NOW);
    expect(fc.features).toHaveLength(1);
    expect(fc.features[0].properties).toMatchObject({ name: 'Pokhara', count: 1, label: 'Pokhara' });
  });

  it('labels and counts by the total the server sends, and marks Nepali headlines', () => {
    const items = Array.from({ length: 12 }, (_, i) => ({ title: `T${i}`, source: 'S', link: `https://e.example/${i}`, lang: 'np', publishedAt: NOW - H }));
    const fc = newsToGeoJSON({ pins: [{ name: 'Kathmandu', lat: 27.7, lon: 85.3, total: 40, items }] }, NOW);
    expect(fc.features[0].properties).toMatchObject({ label: 'Kathmandu · 40', count: 40 });
    const p = newsPopup(fc.features[0].properties!);
    expect(p.list[0].lang).toBe('ne');
    expect(p.link.label).toBe(`${40 - NEWS_POPUP_LIST} more, and all the news`);
  });

  it('lists the headlines with source and age, each linking to the publisher', () => {
    const p = newsPopup(newsToGeoJSON(envelope, NOW).features[0].properties!);
    expect(p.title).toBe('Pokhara in the news');
    expect(p.subtitle).toMatch(/may not have happened there/);
    expect(p.list).toEqual([{ label: 'One', text: 'Kathmandu Post · 2 hours ago', href: 'https://kathmandupost.com/1' }]);
    expect(p.link).toEqual({ href: '/news', label: 'All the news' });
  });

  it('counts what it does not list', () => {
    const items = Array.from({ length: NEWS_POPUP_LIST + 2 }, (_, i) => ({ title: `T${i}`, source: 'S', link: `https://e.example/${i}`, ago: '1 hour ago' }));
    const p = newsPopup({ name: 'Dharan', items: JSON.stringify(items) });
    expect(p.list).toHaveLength(NEWS_POPUP_LIST);
    expect(p.link.label).toBe('2 more, and all the news');
  });
});

describe('districts', () => {
  it('places a headline that names no town at the district it names, in English or Nepali', () => {
    const pins = newsPins([
      item('रसुवा बाढीपछि यी पालिकामा आधा जनसंख्या गरिबीमा', 1, { lang: 'np' }),
      item('13 injured in bus accident in Nuwakot', 2),
      item('हिमपातपछि सेताम्मे बन्यो हुम्लाको सिमकोट', 3, { lang: 'np' }),
      item('Tiger that killed man in Chitwan’s Madi dies during treatment', 4),
    ], NOW);
    expect(pins.map((p) => [p.kind, p.slug])).toEqual([['district', 'rasuwa'], ['district', 'nuwakot'], ['district', 'humla'], ['district', 'chitawan']]);
    expect(pins[0]).toMatchObject({ name: 'Rasuwa', href: '/district/rasuwa' });
  });

  it('a district outranks the capital, which is only where a story was written; a valley district does not', () => {
    expect(newsPins([item('Rasuwa flood victims protest in Kathmandu', 1)], NOW)[0]).toMatchObject({ kind: 'district', slug: 'rasuwa' });
    expect(newsPins([item('Kathmandu district office closes', 1)], NOW)[0]).toMatchObject({ kind: 'town', slug: 'kathmandu' });
    expect(newsPins([item('Chitwan rhinos counted from Pokhara office', 1)], NOW)[0]).toMatchObject({ kind: 'town', slug: 'pokhara' });
  });

  it('takes the first district named, other spellings, and the halves of a split district only by their own names', () => {
    expect(districtInHeadline('Jhapa and Morang hit by cold wave')?.slug).toBe('jhapa');
    expect(districtInHeadline('Schools reopen in Kavre')?.slug).toBe('kabhrepalanchok');
    expect(districtInHeadline('पश्चिमी रुकुममा सडक दुर्घटना')?.slug).toBe('rukum-west');
    expect(districtInHeadline('रुकुममा सडक दुर्घटना')).toBeNull();
    expect(districtInHeadline('पर्वतमा हिउँ परेको छ')).toBeNull();
  });

  it('does not take the soldiers, the province or a longer word for the district', () => {
    expect(districtInHeadline('Gorkha soldiers return home')).toBeNull();
    expect(districtInHeadline('गोरखा भर्ती फेरि सुरु')).toBeNull();
    expect(districtInHeadline('Gorkha earthquake survivors still wait')?.slug).toBe('gorkha');
    for (const t of ['British Gorkha veterans demand equal pension', 'Gorkha Janmukti Morcha protests in Darjeeling', 'Gorkha Brewery posts record profit',
      'ब्रिटिश गोरखा पूर्वसैनिकको पेन्सन', 'गोरखा लाहुरेको आन्दोलन', 'Manang Marshyangdi Club wins league', 'मनाङ मर्स्याङ्दी क्लब विजयी',
      'Parbat Gurung joins new party', 'Ford Mustang recall announced']) expect(districtInHeadline(t), t).toBeNull();
    expect(districtInHeadline('Snow closes roads in Manang')?.slug).toBe('manang');
    expect(districtInHeadline('हिमपातले हुम्ला।')?.slug).toBe('humla');
    expect(districtInHeadline('Bharatpur and Gulmi')?.slug).toBe('gulmi');
    expect(districtInHeadline('Gulmiko news')).toBeNull();
  });

  it('a district pin says it marks the district and links its page', () => {
    const fc = newsToGeoJSON({ pins: [{ kind: 'district', name: 'Rasuwa', href: '/district/rasuwa', lat: 28.1, lon: 85.3, total: 5,
      items: [{ title: 'रसुवा बाढी', source: 'S', link: 'https://e.example/1', lang: 'np', publishedAt: NOW - H }] }] }, NOW);
    expect(fc.features[0].properties).toMatchObject({ label: 'Rasuwa district · 5', kind: 'district' });
    const p = newsPopup(fc.features[0].properties!);
    expect(p.title).toBe('Rasuwa district in the news');
    expect(p.subtitle).toMatch(/marks the district, not a place in it/);
    expect(p.links).toEqual([{ href: '/district/rasuwa', label: 'About Rasuwa district' }]);
  });

  it('links only our own pages', () => {
    const fc = newsToGeoJSON({ pins: [{ kind: 'town', name: 'X', href: 'https://evil.example/', lat: 28, lon: 84, total: 1,
      items: [{ title: 'T', source: 'S', link: 'https://e.example/1', publishedAt: NOW - H }] }] }, NOW);
    expect(newsPopup(fc.features[0].properties!).links).toBeUndefined();
  });

  it('every district has a name to match and a point inside Nepal', async () => {
    const { default: names } = await import('@/lib/districts/news-names.json');
    expect(names.districts).toHaveLength(77);
    for (const d of names.districts) {
      expect(d.en.length, d.slug).toBeGreaterThan(0);
      expect(d.lat > 26.3 && d.lat < 30.5 && d.lon > 80 && d.lon < 88.3, d.slug).toBe(true);
    }
  });
});

import { describe, it, expect } from 'vitest';
import { newsPins } from '@/lib/map/news-pins';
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

  it('leaves out old, future-dated, non-web and district-only headlines, and repeats', () => {
    const pins = newsPins([
      item('Old news from Dharan', 49),
      item('Dharan news from the future', -2),
      item('Dharan story with a bad link', 1, { link: 'javascript:alert(1)' }),
      item('मुस्ताङमा ३३ केभी प्रसारणलाइन विस्तार सम्पन्न', 1, { lang: 'np' }),
      item('बागलुङमा ‘नगरकी छोरी’ कार्यक्रम', 1, { lang: 'np', link: 'https://a.example/1' }),
      item('बागलुङमा ‘नगरकी छोरी’ कार्यक्रम', 2, { lang: 'np', link: 'https://b.example/2' }),
    ], NOW);
    expect(pins.map((p) => [p.slug, p.items.length])).toEqual([['baglung', 1]]);
  });

  it('goes to the town when a district is named first, and counts past what it keeps', () => {
    expect(newsPins([item('Chitwan farmers sell crops in Pokhara', 1)], NOW).map((p) => p.slug)).toEqual(['pokhara']);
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

import { describe, test, expect } from 'vitest';
import { buildSpotlights, clusterFires, nearestTown, nextSpot, placeInHeadline, timeAgo, type Spotlight } from '@/lib/map/spotlight';

const NOW = Date.UTC(2026, 11, 11, 6, 0, 0);
const H = 3_600_000;

describe('placeInHeadline', () => {
  test('a town named in an English headline', () => {
    expect(placeInHeadline('Cold wave shuts schools in Janakpur for a week')?.slug).toBe('janakpur');
    expect(placeInHeadline('Pokhara’s new airport sees first winter charter')?.slug).toBe('pokhara');
    expect(placeInHeadline('Flights to Lukla resume after three days')?.name).toBe('Lukla');
    expect(placeInHeadline('Trekkers stranded near Namche Bazaar airlifted')?.slug).toBe('namche-bazaar');
  });
  test('the first town when there are several; the capital only when nothing else is named', () => {
    expect(placeInHeadline('Biratnagar and Dharan to share a water project')?.slug).toBe('biratnagar');
    expect(placeInHeadline('Kathmandu firm wins contract for Butwal ring road')?.slug).toBe('butwal');
    expect(placeInHeadline('Kathmandu air turns unhealthy again')?.slug).toBe('kathmandu');
    // institutions named after a town are not the town
    expect(placeInHeadline('A tribute to the man who built Kathmandu University')).toBeNull();
    expect(placeInHeadline('Kathmandu Post wins press award')).toBeNull();
    expect(placeInHeadline('Pokhara University opens a campus in Butwal')?.slug).toBe('butwal');
  });
  test('whole words only, and not names that are usually something else', () => {
    expect(placeInHeadline('Gorkhas honoured at London ceremony')).toBeNull();
    expect(placeInHeadline('Dangerous overtaking blamed for highway crash')).toBeNull();
    expect(placeInHeadline('Lekhnath Dahal elected party chair')).toBeNull(); // a person
    expect(placeInHeadline('Bidur Sharma named to the board')).toBeNull(); // a person
    expect(placeInHeadline('Tatopani border point reopens')).toBeNull(); // the border Tatopani is not the one on our map
    expect(placeInHeadline('Lumbini Province passes its budget')).toBeNull(); // the province, not the town
    expect(placeInHeadline('Rupee slips against the dollar')).toBeNull();
    expect(placeInHeadline('')).toBeNull();
  });
  test('a town named in a Nepali headline, with its ending attached', () => {
    expect(placeInHeadline('पोखरामा पर्यटक आगमन बढ्यो')?.slug).toBe('pokhara');
    expect(placeInHeadline('काठमाडौँको वायु प्रदूषण बढ्दो')?.slug).toBe('kathmandu');
    expect(placeInHeadline('चिसोले जनकपुरका विद्यालय बन्द')?.slug).toBe('janakpur');
    expect(placeInHeadline('गोरखापत्रको नयाँ संस्करण')).toBeNull(); // the newspaper
    expect(placeInHeadline('दमकलले आगो नियन्त्रणमा लियो')).toBeNull(); // a fire engine
  });
});

describe('nearestTown', () => {
  test('the closest town and how far it is', () => {
    const t = nearestTown(28.21, 83.99);
    expect(t?.name).toBe('Pokhara');
    expect(t!.km).toBeLessThan(8);
    expect(nearestTown(28.05, 81.62)?.name).toBe('Nepalgunj');
  });
});

describe('clusterFires', () => {
  const spot = (lat: number, lon: number, hoursAgo: number, frp = 5) => ({ lat, lon, timeMs: NOW - hoursAgo * H, frp, confidence: 'nominal' });
  test('hotspots of the last day, grouped by area, biggest group first', () => {
    const groups = clusterFires([
      spot(28.05, 81.62, 2), spot(28.06, 81.63, 3), spot(28.07, 81.61, 4),
      spot(27.50, 85.00, 5),
      spot(27.00, 84.00, 30), // yesterday's: left out
    ], NOW);
    expect(groups.map((g) => g.count)).toEqual([3, 1]);
    expect(groups[0].lat).toBeCloseTo(28.06, 1);
    expect(groups[0].lon).toBeCloseTo(81.62, 1);
    expect(groups[0].latestMs).toBe(NOW - 2 * H);
  });
  test('none, no groups', () => {
    expect(clusterFires([], NOW)).toEqual([]);
  });
});

describe('timeAgo', () => {
  test('in the words people use', () => {
    expect(timeAgo(NOW - 20_000, NOW)).toBe('just now');
    expect(timeAgo(NOW - 5 * 60_000, NOW)).toBe('5 min ago');
    expect(timeAgo(NOW - 1 * H, NOW)).toBe('1 hour ago');
    expect(timeAgo(NOW - 7 * H, NOW)).toBe('7 hours ago');
    expect(timeAgo(NOW - 30 * H, NOW)).toBe('yesterday');
    expect(timeAgo(NOW - 4 * 24 * H, NOW)).toBe('4 days ago');
    expect(timeAgo(NOW + 5 * 60_000, NOW)).toBe('just now'); // a clock a little ahead
  });
});

describe('buildSpotlights', () => {
  const input = {
    quakes: [
      { id: 'q1', mag: 4.6, place: '12 km NE of Lobujya, Nepal', timeMs: NOW - 5 * H, depthKm: 10, url: 'https://earthquake.usgs.gov/x', lat: 27.99, lon: 86.9 },
      { id: 'q2', mag: 4.1, place: 'Old one', timeMs: NOW - 40 * 24 * H, depthKm: 10, url: '', lat: 28, lon: 84 },
    ],
    hotspots: [
      { lat: 28.05, lon: 81.62, timeMs: NOW - 2 * H, frp: 9, confidence: 'high' },
      { lat: 28.06, lon: 81.63, timeMs: NOW - 3 * H, frp: 4, confidence: 'nominal' },
    ],
    news: [
      { link: 'https://example.com/a', source: 's', sourceName: 'The Post', lang: 'en' as const, title: 'Cold wave shuts schools in Janakpur', excerpt: null, category: null, publishedAt: NOW - 2 * H },
      { link: 'https://example.com/b', source: 's', sourceName: 'The Post', lang: 'en' as const, title: 'Janakpur temple fair begins', excerpt: null, category: null, publishedAt: NOW - 3 * H },
      { link: 'https://example.com/c', source: 's', sourceName: 'Setopati', lang: 'np' as const, title: 'पोखरामा पर्यटक आगमन बढ्यो', excerpt: null, category: null, publishedAt: NOW - 4 * H },
      { link: 'https://example.com/d', source: 's', sourceName: 'The Post', lang: 'en' as const, title: 'Rupee slips against the dollar', excerpt: null, category: null, publishedAt: NOW - 1 * H },
      { link: 'https://example.com/e', source: 's', sourceName: 'The Post', lang: 'en' as const, title: 'Old news from Butwal', excerpt: null, category: null, publishedAt: NOW - 5 * 24 * H },
      { link: 'javascript:alert(1)', source: 's', sourceName: 'Bad', lang: 'en' as const, title: 'Dharan hosts a fair', excerpt: null, category: null, publishedAt: NOW - 1 * H },
    ],
    voices: [
      { id: 'v1', slug: 'first-winter-in-pokhara', title: 'My first winter in Pokhara', excerpt: null, coverImageUrl: null, city: 'Pokhara', category: 'Story', publishedAt: NOW - 3 * 24 * H, isFeatured: false, authorName: 'Asha Rai', authorUsername: 'asha' },
      { id: 'v2', slug: 'doha-notes', title: 'Notes from Doha', excerpt: null, coverImageUrl: null, city: 'Doha', category: 'Story', publishedAt: NOW - 24 * H, isFeatured: false, authorName: null, authorUsername: null },
      { id: 'v3', slug: 'no-city', title: 'On remittances', excerpt: null, coverImageUrl: null, city: null, category: 'Opinion', publishedAt: NOW - 24 * H, isFeatured: false, authorName: null, authorUsername: null },
    ],
  };
  const spots = buildSpotlights(input, NOW);
  const of = (kind: Spotlight['kind']) => spots.filter((s) => s.kind === kind);

  test('a recent earthquake where it struck', () => {
    expect(of('quake')).toHaveLength(1);
    expect(of('quake')[0]).toMatchObject({ id: 'quake:q1', title: 'Magnitude 4.6 earthquake', detail: '12 km NE of Lobujya, Nepal', lat: 27.99, lon: 86.9, href: '/data/earthquakes', external: false, timeMs: NOW - 5 * H });
  });
  test('fires as one card for the area, named by the nearest town', () => {
    expect(of('fire')).toHaveLength(1);
    expect(of('fire')[0]).toMatchObject({ title: '2 fire hotspots near Nepalgunj', href: '/data/fires', external: false });
    expect(of('fire')[0].detail).toMatch(/satellite/i);
  });
  test('headlines that name a town, one per town, recent ones only, with safe links', () => {
    expect(of('news').map((s) => s.title)).toEqual(['Cold wave shuts schools in Janakpur', 'पोखरामा पर्यटक आगमन बढ्यो']);
    expect(of('news')[0]).toMatchObject({ label: 'In the news · Janakpur', detail: 'The Post', href: 'https://example.com/a', external: true });
    expect(of('news')[1].lang).toBe('ne');
  });
  test('voices from towns in Nepal', () => {
    expect(of('voice')).toHaveLength(1);
    expect(of('voice')[0]).toMatchObject({ label: 'Voice from Pokhara', title: 'My first winter in Pokhara', detail: 'By Asha Rai', href: '/voices/first-winter-in-pokhara', external: false });
  });
  test('kinds take turns, and two cards at one town do not sit on top of each other', () => {
    expect(spots.map((s) => s.kind).slice(0, 4)).toEqual(['quake', 'news', 'fire', 'voice']);
    const pokhara = spots.filter((s) => s.label.endsWith('Pokhara'));
    expect(pokhara.map((s) => s.stack).sort()).toEqual([0, 1]);
    expect(new Set(spots.map((s) => s.id)).size).toBe(spots.length);
  });
  test('nothing to show, nothing shown', () => {
    expect(buildSpotlights({ quakes: [], hotspots: [], news: [], voices: [] }, NOW)).toEqual([]);
  });
});

describe('nextSpot', () => {
  const s = (id: string): Spotlight => ({ id, kind: 'news', lon: 0, lat: 0, label: '', title: id, detail: null, timeMs: null, href: '/', external: false, linkLabel: '', stack: 0 });
  const list = [s('a'), s('b'), s('c'), s('d')];
  test('the next one in view, going round', () => {
    expect(nextSpot(list, 'a', () => true)?.id).toBe('b');
    expect(nextSpot(list, 'd', () => true)?.id).toBe('a');
    expect(nextSpot(list, 'a', (x) => x.id === 'd')?.id).toBe('d');
    expect(nextSpot(list, null, () => true)?.id).toBe('a');
    expect(nextSpot(list, 'gone', () => true)?.id).toBe('a');
  });
  test('backwards too', () => {
    expect(nextSpot(list, 'a', () => true, -1)?.id).toBe('d');
    expect(nextSpot(list, 'c', (x) => x.id !== 'b', -1)?.id).toBe('a');
  });
  test('only the current one in view: stay; none in view: nothing', () => {
    expect(nextSpot(list, 'b', (x) => x.id === 'b')?.id).toBe('b');
    expect(nextSpot(list, 'b', () => false)).toBeNull();
    expect(nextSpot([], null, () => true)).toBeNull();
  });
});

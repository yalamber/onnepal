import { placeHeadline } from '@/lib/map/news-pins';
import { describe, test, expect } from 'vitest';
import { buildSpotlights, clusterFires, nearestTown, nextSpot, placeInHeadline, timeAgo, cycleStep, type Spotlight, type CycleState, type RiverIn } from '@/lib/map/spotlight';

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
  test('the province, a team, a person or a bus from a town is not news at the town', () => {
    for (const t of [
      'Lumbini province budget passed', 'Lumbini provincial assembly meets', 'Lumbini Pradesh government falls',
      "Lumbini's chief minister resigns", 'Gandaki Province to build ring road in Pokhara Province', // second: still a province
      'Kathmandu-bound bus falls into Trishuli in Dhading, 5 dead', 'Ilam-born climber summits K2', 'Pokhara man dies in Malaysia',
      'Gorkha Janmukti Morcha protests in Darjeeling', 'British Gorkha veterans march', 'Janakpur Bolts beat Lumbini Lions',
      'Biratnagar Kings lose final',
    ]) expect(placeInHeadline(t), t).toBeNull();
    expect(placeInHeadline('Kathmandu-bound bus falls into Trishuli near Butwal')?.slug).toBe('butwal');
  });
  test('a town named in a Nepali headline, with its ending attached', () => {
    expect(placeInHeadline('पोखरामा पर्यटक आगमन बढ्यो')?.slug).toBe('pokhara');
    expect(placeInHeadline('काठमाडौँको वायु प्रदूषण बढ्दो')?.slug).toBe('kathmandu');
    expect(placeInHeadline('चिसोले जनकपुरका विद्यालय बन्द')?.slug).toBe('janakpur');
    expect(placeInHeadline('गोरखापत्रको नयाँ संस्करण')).toBeNull(); // the newspaper
    expect(placeInHeadline('दमकलले आगो नियन्त्रणमा लियो')).toBeNull(); // a fire engine
    expect(placeInHeadline('धरानमा खानेपानी अभाव')?.slug).toBe('dharan');
    expect(placeInHeadline('बुटवलबाट काठमाडौं जाने बस')?.slug).toBe('butwal');
  });
  test('Nepali adjectives and the province are not the town', () => {
    for (const t of ['धराने कालो बंगुरमा संतृप्त बोसो घटाउन अनुसन्धान', 'इलामे चियाको निर्यात बढ्यो', 'पाल्पाली ढाका टोपी', 'मनाङे व्यापारी', 'लुम्बिनीका मुख्यमन्त्री', 'लुम्बिनी प्रदेश सरकार']) {
      expect(placeInHeadline(t), t).toBeNull();
    }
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
  test('named the way the fires page names them: the most common nearby place on the hotspots', () => {
    const near = (name: string, km: number) => ({ name, km });
    const [g] = clusterFires([
      { ...spot(27.70, 85.30, 2), near: near('Lalitpur', 3) }, { ...spot(27.67, 85.32, 2), near: near('Lalitpur', 2) },
      { ...spot(27.71, 85.31, 2), near: near('Kathmandu', 4) },
    ], NOW);
    expect(g.near).toEqual({ name: 'Lalitpur', km: 3 });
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
      { id: 'v0', slug: 'old', title: 'An old one from Butwal', excerpt: null, coverImageUrl: null, city: 'Butwal', category: 'Story', publishedAt: NOW - 400 * 24 * H, isFeatured: false, authorName: null, authorUsername: null },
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
    expect(of('voice')[0]).toMatchObject({ label: 'Voice from Pokhara', title: 'My first winter in Pokhara', detail: 'By Asha Rai', href: '/voices/first-winter-in-pokhara', external: false, timeMs: NOW - 3 * 24 * H });
  });
  test('kinds take turns, and two cards at one town do not sit on top of each other', () => {
    expect(spots.map((s) => s.kind).slice(0, 4)).toEqual(['quake', 'news', 'fire', 'voice']);
    const pokhara = spots.filter((s) => s.label.endsWith('Pokhara'));
    expect(pokhara.map((s) => s.stack).sort()).toEqual([0, 1]);
    expect(new Set(spots.map((s) => s.id)).size).toBe(spots.length);
  });
  test('fire wording: one hotspot, and a cluster far from any town', () => {
    const one = buildSpotlights({ quakes: [], news: [], voices: [], hotspots: [{ lat: 29.5, lon: 82.5, timeMs: NOW - H, frp: 3, near: { name: 'Jumla', km: 47 } }] }, NOW);
    expect(one[0].title).toBe('A fire hotspot 45 km from Jumla');
  });
  test('at most two earthquakes, five headlines, three fire areas and three voices', () => {
    const many = buildSpotlights({
      quakes: Array.from({ length: 5 }, (_, i) => ({ id: `q${i}`, mag: 4, place: 'x', timeMs: NOW - i * H, lat: 28, lon: 84 + i })),
      hotspots: Array.from({ length: 6 }, (_, i) => ({ lat: 27 + i, lon: 81 + i * 0.5, timeMs: NOW - H, frp: 3 })),
      news: ['Pokhara', 'Butwal', 'Dharan', 'Hetauda', 'Janakpur', 'Ilam', 'Jumla'].map((t, i) => ({ link: `https://e.com/${i}`, sourceName: 's', lang: 'en' as const, title: `Story from ${t} today`, publishedAt: NOW - H })),
      voices: ['Pokhara', 'Butwal', 'Dharan', 'Hetauda'].map((c, i) => ({ id: `v${i}`, slug: `v${i}`, title: 't', city: c, authorName: null, publishedAt: NOW - 24 * H })),
    }, NOW);
    const n = (k: string) => many.filter((s) => s.kind === k).length;
    expect([n('quake'), n('news'), n('fire'), n('voice')]).toEqual([2, 5, 3, 3]);
  });
  test('only recent voices, and they say how old they are', () => {
    const v = (days: number) => ({ id: `v${days}`, slug: `v${days}`, title: 't', city: 'Pokhara', authorName: null, publishedAt: NOW - days * 24 * H });
    expect(buildSpotlights({ quakes: [], hotspots: [], news: [], voices: [v(200)] }, NOW)).toEqual([]);
    expect(buildSpotlights({ quakes: [], hotspots: [], news: [], voices: [v(5)] }, NOW)[0].timeMs).toBe(NOW - 5 * 24 * H);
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

describe('cycleStep', () => {
  const base: CycleState = {
    mode: 'playing', blocked: false, hidden: false, holding: false, now: 100_000, quietUntil: 0,
    hasCurrent: true, currentInView: true, shownAt: 95_000, dwellMs: 7000, shownBefore: true,
  };
  test('a card stays its time, then the next comes', () => {
    expect(cycleStep(base)).toBe('wait');
    expect(cycleStep({ ...base, shownAt: 92_000 })).toBe('advance');
    expect(cycleStep({ ...base, currentInView: false })).toBe('advance');
    expect(cycleStep({ ...base, hasCurrent: false })).toBe('advance');
  });
  test('nothing changes while the reader is busy, away or reading the card', () => {
    for (const k of ['blocked', 'hidden', 'holding'] as const) expect(cycleStep({ ...base, shownAt: 0, [k]: true }), k).toBe('wait');
    expect(cycleStep({ ...base, shownAt: 0, quietUntil: 101_000 })).toBe('wait');
    expect(cycleStep({ ...base, shownAt: 0, mode: 'off' })).toBe('wait');
  });
  test('paused: one card is shown to start with, then nothing moves on its own', () => {
    expect(cycleStep({ ...base, mode: 'paused', hasCurrent: false, shownBefore: false })).toBe('advance');
    expect(cycleStep({ ...base, mode: 'paused', hasCurrent: false, shownBefore: true })).toBe('wait');
    expect(cycleStep({ ...base, mode: 'paused', shownAt: 0 })).toBe('wait');
  });
});

describe('air and weather cards', () => {
  type F = { day: string; code: number; maxC: number; minC: number; rainPct: number | null; rainMm?: number; snowCm?: number };
  const place = (slug: string, name: string, over: Record<string, unknown> = {}) => ({
    slug, name, lat: 27.7, lon: 85.3, tempC: 15, weatherCode: 1, aqi: 40, pm25: 10, forecast: [] as F[], ...over,
  });
  const day = (offset: number) => new Date(NOW + (5 * 60 + 45) * 60_000 + offset * 24 * H).toISOString().slice(0, 10);
  const build = (places: ReturnType<typeof place>[], fetchedAt = NOW - H, now = NOW) =>
    buildSpotlights({ quakes: [], hotspots: [], news: [], voices: [], weather: { places, fetchedAt } }, now);

  test('the two towns with the worst air, if it is unhealthy for anyone', () => {
    const spots = build([
      place('kathmandu', 'Kathmandu', { aqi: 185, pm25: 92.4 }),
      place('birgunj', 'Birgunj', { aqi: 230, pm25: 140 }),
      place('janakpur', 'Janakpur', { aqi: 160 }),
      place('pokhara', 'Pokhara', { aqi: 120 }),
      place('jumla', 'Jumla', { aqi: 30 }),
    ]).filter((s) => s.kind === 'air');
    expect(spots.map((s) => s.title)).toEqual(['Very unhealthy air in Birgunj', 'Unhealthy air in Kathmandu']);
    expect(spots[0]).toMatchObject({ label: 'Air quality', href: '/data/air', timeMs: NOW - H });
    // The other unhealthy towns are named once, on the first card, the second card's town included.
    expect(spots[0].detail).toBe('US AQI 230, a modelled estimate. Also unhealthy: Kathmandu, Janakpur.');
    expect(spots[1].detail).toBe('US AQI 185, a modelled estimate.');
  });
  test('air that only troubles sensitive groups is named so; clean air makes no card', () => {
    expect(build([place('pokhara', 'Pokhara', { aqi: 120, pm25: null })])[0]).toMatchObject({
      title: 'Air unhealthy for sensitive groups in Pokhara', detail: 'US AQI 120, a modelled estimate.',
    });
    expect(build([place('pokhara', 'Pokhara', { aqi: 90 })])).toEqual([]);
  });
  test('the US AQI categories at their edges', () => {
    const title = (aqi: number) => build([place('pokhara', 'Pokhara', { aqi })])[0]?.title ?? null;
    expect([title(100), title(101), title(150), title(151), title(200), title(201), title(300), title(301)]).toEqual([
      null, 'Air unhealthy for sensitive groups in Pokhara', 'Air unhealthy for sensitive groups in Pokhara',
      'Unhealthy air in Pokhara', 'Unhealthy air in Pokhara', 'Very unhealthy air in Pokhara', 'Very unhealthy air in Pokhara', 'Hazardous air in Pokhara',
    ]);
  });
  test('"and N more" when many towns are unhealthy', () => {
    const towns = ['kathmandu', 'pokhara', 'birgunj', 'janakpur', 'nepalgunj', 'ilam', 'butwal'];
    const [first] = build(towns.map((t, i) => place(t, t, { aqi: 200 - i })));
    expect(first.detail).toBe('US AQI 200, a modelled estimate. Also unhealthy: pokhara, birgunj, janakpur and 3 more.');
  });
  test('old readings are not "now"', () => {
    expect(build([place('kathmandu', 'Kathmandu', { aqi: 185 })], NOW - 7 * H)).toEqual([]);
  });
  test('the most severe weather of the next three days at each town, as a forecast', () => {
    const spots = build([
      place('pokhara', 'Pokhara', { forecast: [{ day: day(0), code: 3, maxC: 20, minC: 9, rainPct: 10 }, { day: day(1), code: 65, maxC: 18, minC: 10, rainPct: 80, rainMm: 70 }, { day: day(2), code: 95, maxC: 22, minC: 12, rainPct: 70 }] }),
      place('namche-bazaar', 'Namche Bazaar', { forecast: [{ day: day(0), code: 75, maxC: -2, minC: -12, rainPct: 60, snowCm: 25 }] }),
      place('janakpur', 'Janakpur', { forecast: [{ day: day(0), code: 45, maxC: 13, minC: 8, rainPct: 0 }] }),
      place('kathmandu', 'Kathmandu', { forecast: [{ day: day(0), code: 45, maxC: 13, minC: 3, rainPct: 0 }] }), // not lowland: no cold card
      place('nepalgunj', 'Nepalgunj', { forecast: [{ day: day(3), code: 99, maxC: 30, minC: 20, rainPct: 90 }] }), // too far ahead
    ]).filter((s) => s.kind === 'weather');
    // Most severe first; between equals, the sooner one.
    expect(spots.map((s) => s.title)).toEqual([
      'Heavy snow likely in Namche Bazaar today',
      'Heavy rain likely in Pokhara tomorrow',
      'Cold day in Janakpur today: a high of only 13°C',
    ]);
    expect(spots[1]).toMatchObject({ label: 'Weather forecast', href: '/data/weather', detail: 'About 70 mm of rain expected (80% chance). A forecast, not an official warning.' });
    expect(spots[0].detail).toBe('About 25 cm of snow expected (60% chance). A forecast, not an official warning.');
    expect(spots[2].detail).toBe('A forecast, not an official warning.');
  });
  test('heat, hail and the day named after tomorrow', () => {
    const [hot] = build([place('nepalgunj', 'Nepalgunj', { forecast: [{ day: day(0), code: 0, maxC: 42, minC: 28, rainPct: 0 }] })]);
    expect(hot.title).toBe('Very hot in Nepalgunj today: up to 42°C');
    const [hail] = build([place('ilam', 'Ilam', { forecast: [{ day: day(0), code: 1, maxC: 20, minC: 10, rainPct: 0 }, { day: day(1), code: 1, maxC: 20, minC: 10, rainPct: 0 }, { day: day(2), code: 96, maxC: 20, minC: 10, rainPct: 70 }] })]);
    const weekday = new Date(`${day(2)}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });
    expect(hail.title).toBe(`Thunderstorms with hail likely in Ilam on ${weekday}`);
  });
  test('rain the forecast is unsure of makes no card; an old forecast makes none', () => {
    expect(build([place('pokhara', 'Pokhara', { forecast: [{ day: day(0), code: 65, maxC: 18, minC: 10, rainPct: 30 }] })])).toEqual([]);
    expect(build([place('pokhara', 'Pokhara', { forecast: [{ day: day(0), code: 65, maxC: 18, minC: 10, rainPct: 90, rainMm: 80 }] })], NOW - 31 * H)).toEqual([]);
  });
  test('"heavy" needs the amount, not just the weather code; "likely" needs a known chance', () => {
    expect(build([place('dhangadhi', 'Dhangadhi', { forecast: [{ day: day(0), code: 82, maxC: 24, minC: 12, rainPct: 73, rainMm: 6 }] })])).toEqual([]);
    expect(build([place('pokhara', 'Pokhara', { forecast: [{ day: day(0), code: 95, maxC: 24, minC: 12, rainPct: null, rainMm: 80 }] })])).toEqual([]);
  });
  test('plain snow where snow is routine makes no card', () => {
    expect(build([place('namche-bazaar', 'Namche Bazaar', { forecast: [{ day: day(0), code: 73, maxC: -2, minC: -12, rainPct: 80, snowCm: 5 }] })])).toEqual([]);
    expect(build([place('jumla', 'Jumla', { forecast: [{ day: day(0), code: 73, maxC: 2, minC: -6, rainPct: 80, snowCm: 5 }] })])[0].title).toBe('Snow likely in Jumla today');
  });
  test('from 6 pm in Nepal, "today" is left out', () => {
    const wet = (d: number) => ({ day: day(d), code: 65, maxC: 18, minC: 10, rainPct: 90, rainMm: 80 });
    const evening = Date.UTC(2026, 11, 11, 12, 30); // 18:15 in Kathmandu
    const dayOf = (ms: number, off: number) => new Date(ms + (5 * 60 + 45) * 60_000 + off * 24 * H).toISOString().slice(0, 10);
    const p = place('pokhara', 'Pokhara', { forecast: [{ ...wet(0), day: dayOf(evening, 0) }] });
    expect(build([p], evening - H, evening)).toEqual([]);
    const q = place('pokhara', 'Pokhara', { forecast: [{ ...wet(0), day: dayOf(evening, 0) }, { ...wet(1), day: dayOf(evening, 1) }] });
    expect(build([q], evening - H, evening)[0].title).toBe('Heavy rain likely in Pokhara tomorrow');
  });
  test('broken weather data costs only the air and weather cards', () => {
    const quake = { id: 'q', mag: 4.5, place: 'x', timeMs: NOW - H, lat: 28, lon: 84 };
    const spots = buildSpotlights({ quakes: [quake], hotspots: [], news: [], voices: [], weather: { places: [{ slug: 'x', name: 'X', lat: 27, lon: 85, aqi: null, pm25: null } as never], fetchedAt: NOW } }, NOW);
    expect(spots.map((s) => s.kind)).toEqual(['quake']);
    expect(buildSpotlights({ quakes: [quake], hotspots: [], news: [], voices: [], weather: { places: undefined as never, fetchedAt: NOW } }, NOW)).toHaveLength(1);
  });
  test('at most two air cards and three weather cards', () => {
    const many = Array.from({ length: 6 }, (_, i) => place(['kathmandu', 'pokhara', 'birgunj', 'janakpur', 'nepalgunj', 'ilam'][i], `T${i}`, {
      aqi: 200 - i, forecast: [{ day: day(0), code: 95, maxC: 25, minC: 15, rainPct: 80 }],
    }));
    const spots = build(many);
    expect(spots.filter((s) => s.kind === 'air')).toHaveLength(2);
    expect(spots.filter((s) => s.kind === 'weather')).toHaveLength(3);
  });
});

describe('river cards', () => {
  const NOW_R = Date.parse('2026-07-14T06:00:00Z');
  const river = (over: Partial<RiverIn>): RiverIn => ({ id: 'koshi', river: 'Koshi', place: 'Chatara', lat: 26.875, lon: 87.125, date: '2026-07-14', level: 'high', text: 'Forecast to reach about 9,200 m³/s on 16 July: at or above this stretch\'s typical yearly peak (8,820 m³/s).', ...over });
  const build = (rivers: unknown) => buildSpotlights({ quakes: [], hotspots: [], news: [], voices: [], rivers: rivers as RiverIn[] }, NOW_R);

  test('a river whose forecast reaches its typical yearly peak gets a card that says it is a model, not a warning', () => {
    const [card] = build([river({})]);
    expect(card).toMatchObject({
      kind: 'river', lat: 26.875, lon: 87.125, label: 'River flow, modelled',
      title: 'Koshi near Chatara: a high flow in the forecast', href: '/data/rivers', linkLabel: 'All rivers', external: false, timeMs: null,
    });
    expect(card.detail).toBe('Forecast to reach about 9,200 m³/s on 16 July: at or above this stretch\'s typical yearly peak (8,820 m³/s). A model\'s forecast, not a flood warning.');
  });
  test('a rise that is only large for the season, or nothing unusual, is not a card', () => {
    expect(build([river({ level: 'rise' }), river({ id: 'b', level: 'quiet' }), river({ id: 'c', level: null, text: null })])).toEqual([]);
  });
  test('the most serious first, and no more than three', () => {
    const cards = build([
      river({ id: 'a', river: 'Arun', level: 'watch' }), river({ id: 'b', river: 'Bagmati', level: 'very-high' }),
      river({ id: 'k', river: 'Karnali', level: 'high' }), river({ id: 'n', river: 'Narayani', level: 'watch' }),
    ]);
    expect(cards.map((c) => c.title.split(' near')[0])).toEqual(['Bagmati', 'Karnali', 'Arun']);
    expect(cards[0].title).toContain('a very high flow in the forecast');
    expect(cards[2].title).toContain('a high flow is possible');
  });
  test('a flow more than two days old is not "happening now"', () => {
    expect(build([river({ date: '2026-07-10' })])).toEqual([]);
    expect(build([river({ date: '2026-07-12' })])).toHaveLength(1);
  });
  test('broken river data costs only the river cards', () => {
    const quake = { id: 'q', mag: 4.5, place: 'x', timeMs: NOW_R - 3_600_000, lat: 28, lon: 84 };
    expect(buildSpotlights({ quakes: [quake], hotspots: [], news: [], voices: [], rivers: [null, { level: 'high' }, 7] as never }, NOW_R).map((s) => s.kind)).toEqual(['quake']);
    expect(buildSpotlights({ quakes: [quake], hotspots: [], news: [], voices: [], rivers: 'x' as never }, NOW_R)).toHaveLength(1);
    expect(buildSpotlights({ quakes: [quake], hotspots: [], news: [], voices: [] }, NOW_R)).toHaveLength(1);
  });
});

describe('headlines placed by the News layer rule', () => {
  test('a headline naming only a district becomes a card at the district, and a town still wins', () => {
    const news = [
      { link: 'https://e.com/1', sourceName: 'Setopati', lang: 'np' as const, title: 'रसुवा बाढीपछि पुनर्निर्माण सुस्त', publishedAt: NOW - H },
      { link: 'https://e.com/2', sourceName: 'The Post', lang: 'en' as const, title: 'Chitwan farmers sell crops in Pokhara', publishedAt: NOW - 2 * H },
      { link: 'https://e.com/3', sourceName: 'The Post', lang: 'en' as const, title: 'Rasuwa flood victims protest in Kathmandu', publishedAt: NOW - 3 * H },
    ];
    const cards = buildSpotlights({ quakes: [], hotspots: [], news, voices: [], placeNews: placeHeadline }, NOW).filter((s) => s.kind === 'news');
    expect(cards.map((c) => c.label)).toEqual(['In the news · Rasuwa district', 'In the news · Pokhara']);
    // Without the rule, the town table alone: Rasuwa has no card, Chitwan takes Pokhara's story, the capital Rasuwa's.
    const towns = buildSpotlights({ quakes: [], hotspots: [], news, voices: [] }, NOW).filter((s) => s.kind === 'news');
    expect(towns.map((c) => c.label)).toEqual(['In the news · Chitwan', 'In the news · Kathmandu']);
  });
});

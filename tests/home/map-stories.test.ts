import { describe, test, expect } from 'vitest';
import { buildMapStories, placeInText, timeAgo, storyTime, slotOffset, fanOut, nextVisible, type MapStory } from '@/lib/home/map-stories';

const NOW = Date.UTC(2026, 11, 11, 6, 0, 0);
const H = 3_600_000;
const quake = (over = {}) => ({ id: 'us1', mag: 4.6, place: '12 km NE of Jumla, Nepal', timeMs: NOW - 3 * H, depthKm: 10.4, url: 'https://earthquake.usgs.gov/x', lat: 29.35, lon: 82.25, ...over });
const spot = (slug: string, name: string, lat: number, lon: number, over: Record<string, unknown> = {}) => ({ lat, lon, timeMs: NOW - 5 * H, frp: 4, confidence: 'nominal', night: false, near: { slug, name, km: 6 }, ...over });
const news = (title: string, over = {}) => ({ link: `https://news.example/${encodeURIComponent(title)}`, source: 'kp', sourceName: 'The Kathmandu Post', lang: 'en' as const, title, excerpt: null, category: null, publishedAt: NOW - 2 * H, ...over });
const voice = (slug: string, title: string, city: string | null, over = {}) => ({ id: slug, slug, title, excerpt: null, coverImageUrl: null, city, category: 'Guide', publishedAt: NOW - 30 * H, isFeatured: false, authorName: 'Asha Rai', authorUsername: 'asha', ...over });
const build = (over: Partial<Parameters<typeof buildMapStories>[0]> = {}) => buildMapStories({ now: NOW, quakes: [], hotspots: [], news: [], voices: [], ...over });

describe('placeInText', () => {
  test('a Nepal place named in a headline', () => {
    expect(placeInText('Flood warning issued for Pokhara valley', 'en')?.slug).toBe('pokhara');
    expect(placeInText('Two held in Birgunj with smuggled gold', 'en')?.slug).toBe('birgunj');
    expect(placeInText('पोखरामा पर्यटकको चहलपहल बढ्यो', 'np')?.slug).toBe('pokhara');
    expect(placeInText('वीरगञ्ज नाकामा कडाइ', 'np')?.slug).toBe('birgunj');
  });
  test('the first place named wins; a word that merely contains a name does not count', () => {
    expect(placeInText('Dharan to Biratnagar road reopens', 'en')?.slug).toBe('dharan');
    expect(placeInText('Kathmandus and Pokharas of the world', 'en')).toBeNull();
    expect(placeInText('Mustangs gallop', 'en')).toBeNull();
  });
  test('a team, an institution or a province that carries a town\'s name is not the town', () => {
    for (const t of [
      'Janakpur Bolts beat Biratnagar Kings by six wickets', 'Kathmandu Gurkhas sign new captain', 'Lumbini Lions name squad', 'Manang Marshyangdi Club wins the league',
      'The man who built Kathmandu University', 'Lumbini Province budget passed', 'The Kathmandu Post wins award', 'Gorkha Brewery expands', 'Ford Mustang launched',
    ]) expect(placeInText(t, 'en'), t).toBeNull();
    for (const t of ['पोखरा एभेन्जर्स फाइनलमा', 'लुम्बिनी प्रदेश सभाको बैठक', 'ब्रिटिस गोरखा भर्ती खुला', 'गोरखा भर्तीको नतिजा']) expect(placeInText(t, 'np'), t).toBeNull();
  });
  test('a Nepali word that only contains or begins with a town\'s name is not the town', () => {
    for (const t of ['दमकल ढिलो आइपुग्यो', 'चमकदमक बढ्यो', 'गोरखापत्र संस्थानको निर्णय', 'गोरखाली सेनाको इतिहास', 'सलहानको विरोध']) expect(placeInText(t, 'np'), t).toBeNull();
    expect(placeInText('दमकमा आगलागी', 'np')?.slug).toBe('damak');
    expect(placeInText('गोरखामा भूकम्पको धक्का', 'np')?.slug).toBe('gorkha');
    expect(placeInText('इस्लाम धर्मावलम्बीको पर्व', 'np')).toBeNull();
    expect(placeInText('पोखरा लेकसाइडमा भीड', 'np')?.slug).toBe('pokhara');
  });
  test('names that are more often a person or an animal are not looked for', () => {
    expect(placeInText('Bidur Khadka appointed secretary', 'en')).toBeNull();
    expect(placeInText('Gaur population rises in Chitwan', 'en')?.slug).toBe('chitwan');
    expect(placeInText('Daman and Diu tourism', 'en')).toBeNull();
  });
  test('a town named after one that is skipped still counts', () => {
    expect(placeInText('Janakpur Bolts fans gather in Janakpur', 'en')?.slug).toBe('janakpur');
    expect(placeInText('Pokhara airport sees record arrivals', 'en')?.slug).toBe('pokhara');
  });
  test('no place, no pin', () => {
    expect(placeInText('Parliament passes the budget', 'en')).toBeNull();
    expect(placeInText('', 'en')).toBeNull();
  });
});

describe('buildMapStories', () => {
  test('recent earthquakes, newest first, at most three', () => {
    const s = build({ quakes: [quake({ id: 'a', timeMs: NOW - 1 * H }), quake({ id: 'b', timeMs: NOW - 30 * H, mag: 5, lat: 28.2, lon: 84.7 }), quake({ id: 'c', timeMs: NOW - 50 * H }), quake({ id: 'd', timeMs: NOW - 60 * H }), quake({ id: 'old', timeMs: NOW - 40 * 24 * H })] });
    expect(s.map((x) => x.id)).toEqual(['quake:a', 'quake:b', 'quake:c']);
    expect(s[1]).toMatchObject({ kind: 'quake', title: 'Magnitude 5.0 earthquake', detail: '12 km NE of Jumla, Nepal, 10 km deep', href: '/data/earthquakes', lat: 28.2, lon: 84.7 });
  });
  test('a quiet fortnight still shows the last earthquake of the month, but nothing older', () => {
    expect(build({ quakes: [quake({ id: 'm', timeMs: NOW - 20 * 24 * H })] }).map((x) => x.id)).toEqual(['quake:m']);
    expect(build({ quakes: [quake({ id: 'x', timeMs: NOW - 50 * 24 * H })] })).toEqual([]);
  });
  test('fire hotspots of the last day are gathered by the town they are nearest', () => {
    const s = build({ hotspots: [
      spot('bharatpur', 'Bharatpur', 27.60, 84.40), spot('bharatpur', 'Bharatpur', 27.64, 84.44), spot('bharatpur', 'Bharatpur', 27.62, 84.42, { timeMs: NOW - 1 * H }),
      spot('dhangadhi', 'Dhangadhi', 28.70, 80.60), spot('dhangadhi', 'Dhangadhi', 28.72, 80.62),
      spot('ilam', 'Ilam', 26.9, 87.9), // one alone is not a story
      spot('butwal', 'Butwal', 27.7, 83.45, { timeMs: NOW - 30 * H }), spot('butwal', 'Butwal', 27.7, 83.46, { timeMs: NOW - 31 * H }), // yesterday's
      spot('surkhet', 'Surkhet', 28.6, 81.6, { confidence: 'low' }), spot('surkhet', 'Surkhet', 28.6, 81.61, { confidence: 'low' }), // doubtful
      spot('jumla', 'Jumla', 29.9, 82.9, { near: { slug: 'jumla', name: 'Jumla', km: 95 } }), spot('jumla', 'Jumla', 29.91, 82.9, { near: { slug: 'jumla', name: 'Jumla', km: 96 } }), // too far to call "near"

    ] });
    expect(s.map((x) => x.title)).toEqual(['3 fire hotspots near Bharatpur', '2 fire hotspots near Dhangadhi']);
    expect(s[0].lat).toBeCloseTo(27.62, 2);
    expect(s[0].lon).toBeCloseTo(84.42, 2);
    expect(s[0]).toMatchObject({ kind: 'fire', href: '/data/fires', whenMs: NOW - 1 * H });
  });
  test('headlines that name a place are pinned there, one per place, and open the publisher', () => {
    const s = build({ news: [news('Pokhara airport sees record arrivals'), news('Pokhara lakeside cleanup begins'), news('Budget debate continues'), news('धरानमा खानेपानी अभाव', { lang: 'np', sourceName: 'Onlinekhabar' })] });
    expect(s.map((x) => x.title)).toEqual(['Pokhara airport sees record arrivals', 'धरानमा खानेपानी अभाव']);
    expect(s[0]).toMatchObject({ kind: 'news', detail: 'The Kathmandu Post', place: 'Pokhara', external: true, lang: 'en' });
    expect(s[1]).toMatchObject({ place: 'Dharan', lang: 'np' });
    expect(s[0].href).toMatch(/^https:\/\/news\.example\//);
  });
  test('only the last two days\' headlines', () => {
    expect(build({ news: [news('Pokhara story from last week', { publishedAt: NOW - 60 * H }), news('Dharan story today')] }).map((x) => x.place)).toEqual(['Dharan']);
  });
  test('a headline with an unsafe address is not linked from the map', () => {
    expect(build({ news: [news('Pokhara story', { link: 'javascript:alert(1)' })] })).toEqual([]);
  });
  test('voices are pinned to their city in Nepal', () => {
    const s = build({ voices: [voice('life-in-pokhara', 'A year in Pokhara', 'Pokhara'), voice('doha-guide', 'Renewing a passport in Doha', 'Doha'), voice('no-city', 'On the budget', null)] });
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ kind: 'voice', title: 'A year in Pokhara', detail: 'A voice from Pokhara, by Asha Rai', href: '/voices/life-in-pokhara' });
  });
  test('kinds take turns', () => {
    const s = build({
      quakes: [quake({ id: 'a' }), quake({ id: 'b', timeMs: NOW - 5 * H, lat: 28.2, lon: 84.7 })],
      news: [news('Kathmandu traffic plan'), news('Pokhara airport sees record arrivals')],
      voices: [voice('ktm', 'Kathmandu on foot', 'Kathmandu')],
      hotspots: [spot('bharatpur', 'Bharatpur', 27.6, 84.4), spot('bharatpur', 'Bharatpur', 27.62, 84.42)],
    });
    expect(s.map((x) => x.kind)).toEqual(['quake', 'news', 'fire', 'voice', 'quake', 'news']);
  });
  test('never more than ten, and nothing outside the map of Nepal', () => {
    const many = Array.from({ length: 30 }, (_, i) => quake({ id: `q${i}`, timeMs: NOW - i * H }));
    const fires = ['bharatpur', 'butwal', 'dharan', 'ilam'].flatMap((t, i) => [spot(t, t, 27 + i * 0.3, 84 + i * 0.5), spot(t, t, 27.01 + i * 0.3, 84 + i * 0.5)]);
    const full = build({ quakes: many, hotspots: fires, news: ['Pokhara', 'Dharan', 'Butwal', 'Ilam', 'Jumla', 'Gorkha'].map((p) => news(`${p} news`)), voices: ['Pokhara', 'Dharan', 'Butwal', 'Ilam'].map((c, i) => voice(`v${i}`, `From ${c}`, c)) });
    // 3 earthquakes + 4 headlines + 3 fire groups + 3 voices would be 13
    expect(full).toHaveLength(10);
    expect(full.slice(0, 4).map((x) => x.kind)).toEqual(['quake', 'news', 'fire', 'voice']);
    expect(build({ quakes: [quake({ lat: 35.7, lon: 139.7 }), quake({ id: 'nan', lat: Number.NaN })] })).toEqual([]);
  });
});

describe('timeAgo', () => {
  test('in the words people use', () => {
    expect(timeAgo(NOW - 20_000, NOW)).toBe('just now');
    expect(timeAgo(NOW - 5 * 60_000, NOW)).toBe('5 minutes ago');
    expect(timeAgo(NOW - 59.6 * 60_000, NOW)).toBe('59 minutes ago');
    expect(timeAgo(NOW - 60 * 60_000, NOW)).toBe('1 hour ago');
    expect(timeAgo(NOW - 5 * H, NOW)).toBe('5 hours ago');
    expect(timeAgo(NOW - 26 * H, NOW)).toBe('yesterday');
    expect(timeAgo(NOW - 4 * 24 * H, NOW)).toBe('4 days ago');
    expect(timeAgo(NOW + 60_000, NOW)).toBe('just now');
  });
});

describe('slotOffset', () => {
  test('the first pin sits on the spot; the others stand around it, none on top of another', () => {
    expect(slotOffset(0)).toEqual([0, 0]);
    const others = [1, 2, 3, 4, 5, 6].map(slotOffset);
    for (const [x, y] of others) expect(Math.hypot(x, y)).toBeGreaterThanOrEqual(16);
    for (let i = 0; i < others.length; i++) for (let j = i + 1; j < others.length; j++) {
      expect(Math.hypot(others[i][0] - others[j][0], others[i][1] - others[j][1]), `${i},${j}`).toBeGreaterThanOrEqual(18); // a pin is 14 px wide, 18 when active
    }
  });
});

describe('fanOut', () => {
  const gapBetween = (pts: Array<[number, number]>, off: Array<[number, number]>) => {
    let min = Infinity;
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      min = Math.min(min, Math.hypot(pts[i][0] + off[i][0] - pts[j][0] - off[j][0], pts[i][1] + off[i][1] - pts[j][1] - off[j][1]));
    }
    return min;
  };
  test('pins far apart stay where they are', () => {
    expect(fanOut([[100, 100], [300, 120], [100, 400]])).toEqual([[0, 0], [0, 0], [0, 0]]);
  });
  test('pins that would overlap are stood around the first, clear of each other', () => {
    // Kathmandu, Bhaktapur, Lalitpur and three more on Kathmandu itself, on a map of the whole country
    const pts: Array<[number, number]> = [[700, 440], [704, 441], [700, 444], [700, 440], [700, 440], [698, 438]];
    const off = fanOut(pts);
    expect(off[0]).toEqual([0, 0]);
    expect(gapBetween(pts, off)).toBeGreaterThanOrEqual(18);
    // and none strays far from where it belongs
    for (const [dx, dy] of off) expect(Math.hypot(dx, dy)).toBeLessThanOrEqual(36);
  });
  test('zoomed in, the same towns are apart and nothing moves', () => {
    expect(fanOut([[700, 440], [820, 450], [690, 560]])).toEqual([[0, 0], [0, 0], [0, 0]]);
  });
});

describe('storyTime', () => {
  test('recent stories say when; a story from months ago says nothing', () => {
    expect(storyTime(NOW - 3 * H, NOW)).toBe('3 hours ago');
    expect(storyTime(NOW - 217 * 24 * H, NOW)).toBeNull();
    expect(storyTime(null, NOW)).toBeNull();
  });
});

describe('nextVisible', () => {
  const stories = ['a', 'b', 'c', 'd'].map((id) => ({ id })) as MapStory[];
  test('the next story that is in view, going round', () => {
    expect(nextVisible(stories, 0, () => true)).toBe(1);
    expect(nextVisible(stories, 3, () => true)).toBe(0);
    expect(nextVisible(stories, 0, (s) => s.id === 'd' || s.id === 'a')).toBe(3);
    expect(nextVisible(stories, 1, (s) => s.id === 'b')).toBe(1);
  });
  test('none in view', () => {
    expect(nextVisible(stories, 0, () => false)).toBe(-1);
    expect(nextVisible([], 0, () => true)).toBe(-1);
    expect(nextVisible(stories, -1, () => true)).toBe(0);
  });
});

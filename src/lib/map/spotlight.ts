/**
 * "Happening now" on the homepage map: a few recent things that have a
 * place (an earthquake, fire hotspots, a headline that names a town, a
 * voice from a town), each shown as a card that pops up where it is.
 *
 * Everything here is pure: the page builds the list on the server from
 * cached data and the map only shows it. Earthquakes and fires carry their
 * own coordinates. A headline is placed at a town only when it names one;
 * that is a guess from the words, and the card says "In the news", not
 * "happened here".
 */
import { NEPAL_CITIES, cityCoords } from '../nepal-cities';

export type SpotKind = 'quake' | 'fire' | 'news' | 'voice';

export interface Spotlight {
  id: string;
  kind: SpotKind;
  lon: number;
  lat: number;
  /** The small line above the title: "Earthquake", "In the news · Pokhara". */
  label: string;
  title: string;
  /** Set for a Nepali headline, so it is read and set in the right script. */
  lang?: 'ne';
  detail: string | null;
  timeMs: number | null;
  href: string;
  /** Leads off the site (a news article). */
  external: boolean;
  linkLabel: string;
  /** 0 for the first card at a spot, 1 for the next…: their dots are nudged apart. */
  stack: number;
}

interface QuakeIn { id: string; mag: number; place: string; timeMs: number; lat: number; lon: number }
interface HotspotIn { lat: number; lon: number; timeMs: number; frp: number }
interface NewsIn { link: string; sourceName: string; lang: 'en' | 'np'; title: string; publishedAt: number }
interface VoiceIn { id: string; slug: string; title: string; city: string | null; authorName: string | null }

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** English names that are usually something else in a headline: a person, another country's town, the wrong Tatopani. */
const SKIP = new Set(['gaur', 'daman', 'tatopani', 'lekhnath', 'bidur']);

/** Other spellings the papers use. */
const ALIASES: Record<string, string> = {
  Namche: 'namche-bazaar', Bhairahawa: 'siddharthanagar', Birganj: 'birgunj', Nepalganj: 'nepalgunj',
  Hetaunda: 'hetauda', Dhangadi: 'dhangadhi', Janakpurdham: 'janakpur',
};

/** Towns as Nepali headlines write them. Left out where the word is usually something else (गोरखापत्र, दमकल). */
const NEPALI: Record<string, string[]> = {
  kathmandu: ['काठमाडौं', 'काठमाडौँ', 'काठमाण्डौ'], pokhara: ['पोखरा'], lalitpur: ['ललितपुर'], bhaktapur: ['भक्तपुर'],
  biratnagar: ['विराटनगर'], birgunj: ['वीरगञ्ज', 'वीरगन्ज'], bharatpur: ['भरतपुर'], butwal: ['बुटवल'], dharan: ['धरान'],
  hetauda: ['हेटौंडा', 'हेटौँडा'], janakpur: ['जनकपुर'], nepalgunj: ['नेपालगञ्ज', 'नेपालगन्ज'], dhangadhi: ['धनगढी'],
  itahari: ['इटहरी'], chitwan: ['चितवन'], ilam: ['इलाम'], dhankuta: ['धनकुटा'], jumla: ['जुम्ला'], surkhet: ['सुर्खेत'],
  dang: ['दाङ'], bardiya: ['बर्दिया'], mustang: ['मुस्ताङ'], manang: ['मनाङ'], solukhumbu: ['सोलुखुम्बु'], palpa: ['पाल्पा'],
  kapilvastu: ['कपिलवस्तु'], darchula: ['दार्चुला'], baglung: ['बागलुङ'], kirtipur: ['कीर्तिपुर'], dhulikhel: ['धुलिखेल'],
  banepa: ['बनेपा'], rajbiraj: ['राजविराज'], lahan: ['लहान'], jomsom: ['जोमसोम'], lukla: ['लुक्ला'], tansen: ['तानसेन'],
  dailekh: ['दैलेख'], mahendranagar: ['महेन्द्रनगर'], birtamod: ['बिर्तामोड'], bhadrapur: ['भद्रपुर'], damauli: ['दमौली'],
  besisahar: ['बेसीशहर'], nagarkot: ['नगरकोट'], bandipur: ['बन्दीपुर'], tikapur: ['टीकापुर'], ghorahi: ['घोराही'],
  tulsipur: ['तुलसीपुर'], inaruwa: ['इनरुवा'], charikot: ['चरिकोट'], waling: ['वालिङ'], kalaiya: ['कलैया'],
  lumbini: ['लुम्बिनी'],
};

const BY_SLUG = new Map(NEPAL_CITIES.map((c) => [c.slug, c]));
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Every way a town can be named, with the pattern that finds it as a whole word. */
const PATTERNS: Array<{ slug: string; re: RegExp }> = [
  ...NEPAL_CITIES.filter((c) => !SKIP.has(c.slug)).map((c) => ({ slug: c.slug, name: c.name })),
  ...Object.entries(ALIASES).map(([name, slug]) => ({ slug, name })),
].map(({ slug, name }) => ({
  slug,
  // Case matters ("Dang", not "dang"); not inside a longer word ("Gorkhas"); not the province of the same
  // name, nor a university or paper named after the town.
  re: new RegExp(`(?<![A-Za-z])${escapeRe(name)}(?![A-Za-z])(?!\\s+(Province|University|Post)\\b)`),
})).concat(
  Object.entries(NEPALI).flatMap(([slug, names]) => names.map((name) => ({
    slug,
    // Nepali attaches endings (पोखरामा, पोखराको), so only the start of the word is checked.
    re: new RegExp(`(?<![\\u0900-\\u097F])${escapeRe(name)}(?!\\s+प्रदेश)`),
  }))),
);

/**
 * The town a headline names, if any: the first one mentioned, and the
 * capital only when no other town is (it is in half the headlines as the
 * place they were written).
 */
export function placeInHeadline(title: string): { slug: string; name: string } | null {
  let best: { slug: string; at: number } | null = null;
  let capital = false;
  for (const { slug, re } of PATTERNS) {
    const m = re.exec(title);
    if (!m) continue;
    if (slug === 'kathmandu') { capital = true; continue; }
    if (!best || m.index < best.at) best = { slug, at: m.index };
  }
  const slug = best?.slug ?? (capital ? 'kathmandu' : null);
  const city = slug ? BY_SLUG.get(slug) : null;
  return city ? { slug: city.slug, name: city.name } : null;
}

function km(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLon = (bLon - aLon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/** The nearest of the towns the site knows, for naming a spot that has only coordinates. */
export function nearestTown(lat: number, lon: number): { name: string; km: number } | null {
  let best: { name: string; km: number } | null = null;
  for (const c of NEPAL_CITIES) {
    const at = cityCoords(c.slug);
    if (!at) continue;
    const d = km(lat, lon, at.lat, at.lon);
    if (!best || d < best.km) best = { name: c.name, km: d };
  }
  return best;
}

export interface FireGroup { lat: number; lon: number; count: number; latestMs: number; maxFrp: number }

/** Hotspots of the last 24 hours grouped into areas about 20 km across, the biggest group first. */
export function clusterFires(hotspots: HotspotIn[], now: number): FireGroup[] {
  const CELL = 0.2;
  const cells = new Map<string, { lat: number; lon: number; count: number; latestMs: number; maxFrp: number }>();
  for (const h of hotspots) {
    if (!(now - h.timeMs < DAY) || !Number.isFinite(h.lat) || !Number.isFinite(h.lon)) continue;
    const key = `${Math.floor(h.lat / CELL)}:${Math.floor(h.lon / CELL)}`;
    const c = cells.get(key) ?? { lat: 0, lon: 0, count: 0, latestMs: 0, maxFrp: 0 };
    c.lat += h.lat; c.lon += h.lon; c.count += 1;
    c.latestMs = Math.max(c.latestMs, h.timeMs);
    c.maxFrp = Math.max(c.maxFrp, h.frp || 0);
    cells.set(key, c);
  }
  return [...cells.values()]
    .map((c) => ({ ...c, lat: c.lat / c.count, lon: c.lon / c.count }))
    .sort((a, b) => b.count - a.count || b.maxFrp - a.maxFrp);
}

/** "5 min ago", "yesterday": how long since something happened. */
export function timeAgo(ms: number, now: number): string {
  const d = now - ms;
  if (d < 90_000) return 'just now';
  if (d < HOUR) return `${Math.round(d / 60_000)} min ago`;
  if (d < DAY) { const h = Math.round(d / HOUR); return `${h} hour${h === 1 ? '' : 's'} ago`; }
  if (d < 2 * DAY) return 'yesterday';
  return `${Math.floor(d / DAY)} days ago`;
}

const isWebLink = (href: string) => /^https:\/\/[^\s]+$/i.test(href);

export interface SpotlightInput { quakes: QuakeIn[]; hotspots: HotspotIn[]; news: NewsIn[]; voices: VoiceIn[] }

/** The cards for the map, kinds taking turns. Empty when nothing recent has a place. */
export function buildSpotlights(input: SpotlightInput, now: number): Spotlight[] {
  type Draft = Omit<Spotlight, 'stack'>;

  const quakes: Draft[] = input.quakes
    .filter((q) => now - q.timeMs < 14 * DAY && Number.isFinite(q.lat) && Number.isFinite(q.lon))
    .sort((a, b) => b.timeMs - a.timeMs)
    .slice(0, 2)
    .map((q) => ({
      id: `quake:${q.id}`, kind: 'quake', lon: q.lon, lat: q.lat, label: 'Earthquake',
      title: `Magnitude ${q.mag.toFixed(1)} earthquake`, detail: q.place || null, timeMs: q.timeMs,
      href: '/data/earthquakes', external: false, linkLabel: 'Recent earthquakes',
    }));

  const fires: Draft[] = clusterFires(input.hotspots, now).slice(0, 3).map((g, i) => {
    const town = nearestTown(g.lat, g.lon);
    const where = !town ? 'in Nepal' : town.km <= 30 ? `near ${town.name}` : `${Math.round(town.km / 5) * 5} km from ${town.name}`;
    return {
      id: `fire:${i}:${g.lat.toFixed(2)},${g.lon.toFixed(2)}`, kind: 'fire', lon: g.lon, lat: g.lat, label: 'Fire hotspots',
      title: g.count === 1 ? `A fire hotspot ${where}` : `${g.count} fire hotspots ${where}`,
      detail: 'Heat seen by satellite in the last 24 hours. Not every hotspot is a wildfire.',
      timeMs: g.latestMs, href: '/data/fires', external: false, linkLabel: 'Fire map and data',
    };
  });

  const newsTowns = new Set<string>();
  const news: Draft[] = [];
  for (const n of [...input.news].sort((a, b) => b.publishedAt - a.publishedAt)) {
    if (news.length >= 5) break;
    if (now - n.publishedAt > 2 * DAY || !isWebLink(n.link)) continue;
    const place = placeInHeadline(n.title);
    const at = place ? cityCoords(place.slug) : null;
    if (!place || !at || newsTowns.has(place.slug)) continue;
    newsTowns.add(place.slug);
    news.push({
      id: `news:${place.slug}`, kind: 'news', lon: at.lon, lat: at.lat, label: `In the news · ${place.name}`,
      title: n.title, ...(n.lang === 'np' ? { lang: 'ne' as const } : {}), detail: n.sourceName || null, timeMs: n.publishedAt,
      href: n.link, external: true, linkLabel: n.sourceName ? `Read at ${n.sourceName}` : 'Read the story',
    });
  }

  const voiceTowns = new Set<string>();
  const voices: Draft[] = [];
  for (const v of input.voices) {
    if (voices.length >= 3) break;
    const city = v.city ? NEPAL_CITIES.find((c) => c.name.toLowerCase() === v.city!.trim().toLowerCase()) : null;
    const at = city ? cityCoords(city.slug) : null;
    if (!city || !at || voiceTowns.has(city.slug)) continue;
    voiceTowns.add(city.slug);
    voices.push({
      id: `voice:${v.id}`, kind: 'voice', lon: at.lon, lat: at.lat, label: `Voice from ${city.name}`,
      title: v.title, detail: v.authorName ? `By ${v.authorName}` : null, timeMs: null,
      href: `/voices/${v.slug}`, external: false, linkLabel: 'Read it',
    });
  }

  // Kinds take turns, so three headlines in a row do not hide the earthquake.
  const queues = [quakes, news, fires, voices];
  const out: Spotlight[] = [];
  const seen = new Map<string, number>();
  for (let round = 0; queues.some((q) => q.length > round); round++) {
    for (const q of queues) {
      const d = q[round];
      if (!d) continue;
      const spot = `${d.lat.toFixed(3)},${d.lon.toFixed(3)}`;
      const stack = seen.get(spot) ?? 0;
      seen.set(spot, stack + 1);
      out.push({ ...d, stack });
    }
  }
  return out;
}

/**
 * The card to show after the current one: the next (or previous) in the
 * list that is on screen, going round; the current one again if it is the
 * only one on screen; null if none are.
 */
export function nextSpot(list: Spotlight[], currentId: string | null, inView: (s: Spotlight) => boolean, dir: 1 | -1 = 1): Spotlight | null {
  const n = list.length;
  if (n === 0) return null;
  const idx = list.findIndex((s) => s.id === currentId);
  const from = idx === -1 ? (dir === 1 ? -1 : 0) : idx;
  for (let i = 1; i <= n; i++) {
    const cand = list[(((from + dir * i) % n) + n) % n];
    if (inView(cand)) return cand;
  }
  return null;
}

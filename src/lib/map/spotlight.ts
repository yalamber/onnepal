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
import { cityFacts } from '../city-facts';
import type { Spotlight } from './spotlight-cycle';

export { cycleStep, nextSpot, timeAgo } from './spotlight-cycle';
export type { CycleState, SpotKind, Spotlight } from './spotlight-cycle';

interface QuakeIn { id: string; mag: number; place: string; timeMs: number; lat: number; lon: number }
interface HotspotIn { lat: number; lon: number; timeMs: number; frp: number; near?: { name: string; km: number } | null }
interface NewsIn { link: string; sourceName: string; lang: 'en' | 'np'; title: string; publishedAt: number }
interface ForecastIn { day: string; code: number; maxC: number; minC: number; rainPct: number | null; rainMm?: number; snowCm?: number }
interface PlaceWeatherIn { slug: string; name: string; lat: number; lon: number; aqi: number | null; pm25: number | null; forecast: ForecastIn[] }
interface VoiceIn { id: string; slug: string; title: string; city: string | null; authorName: string | null; publishedAt: number | null }

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/**
 * English names that are usually something else in a headline: a person, another country's town, the wrong
 * Tatopani, the Gurkhas, and Lumbini, which in the news is nearly always the province.
 */
const SKIP = new Set(['gaur', 'daman', 'tatopani', 'lekhnath', 'bidur', 'gorkha', 'lumbini']);

/** Other spellings the papers use. */
export const ALIASES: Record<string, string> = {
  Namche: 'namche-bazaar', Bhairahawa: 'siddharthanagar', Birganj: 'birgunj', Nepalganj: 'nepalgunj',
  Hetaunda: 'hetauda', Dhangadi: 'dhangadhi', Janakpurdham: 'janakpur',
};

/** Towns as Nepali headlines write them. Left out where the word is usually something else (गोरखापत्र, दमकल). */
export const NEPALI: Record<string, string[]> = {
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
};

/** Words after a town's name that make it something else: the province, an institution, a team, a person from there. */
const NOT_THE_TOWN = [
  'provinc\\w*', 'pradesh', 'university', 'post', 'man', 'woman', 'youth', 'boy', 'girl', 'native', 'resident',
  'bolts', 'lions', 'rhinos', 'avengers', 'kings', 'gurkhas', 'royals', 'yaks',
].flatMap((w) => [w, w.charAt(0).toUpperCase() + w.slice(1)]).join('|');

/** Case endings a Nepali town name takes in a headline (पोखरामा, पोखराको, पोखराबाट). Anything else is another word. */
const NE_ENDINGS = 'मा|को|का|की|ले|लाई|बाट|देखि|सम्म|तर्फ|स्थित|भित्र|मै|कै';

const BY_SLUG = new Map(NEPAL_CITIES.map((c) => [c.slug, c]));
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * A place's English name as a whole word in a headline. Case matters ("Dang", not "dang"); not inside a
 * longer word ("Gorkhas"); not "Kathmandu-bound" or "Ilam-born"; not the province, a university, a team or
 * a person named after the place.
 */
export function englishNameRe(name: string): RegExp {
  return new RegExp(`(?<![A-Za-z])${escapeRe(name)}(?![A-Za-z])(?![-\\s](?:bound|born)\\b)(?!\\s+(?:${NOT_THE_TOWN})\\b)`, '');
}

/**
 * A place's Nepali name as a whole word in a headline. Nepali attaches case endings (पोखरामा, पोखराको); any
 * other letter after the name makes another word (धराने, इलामे: "of the Dharan kind"); the sentence marks । and ॥
 * end it. Not the province.
 */
export function nepaliNameRe(name: string): RegExp {
  return new RegExp(`(?<![\\u0900-\\u097F])${escapeRe(name)}(?:${NE_ENDINGS})?(?![\\u0900-\\u0963\\u0966-\\u097F])(?!\\s+प्रदेश)`);
}

/** Every way a town can be named, with the pattern that finds it as a whole word. */
const PATTERNS: Array<{ slug: string; re: RegExp }> = [
  ...NEPAL_CITIES.filter((c) => !SKIP.has(c.slug)).map((c) => ({ slug: c.slug, name: c.name })),
  ...Object.entries(ALIASES).map(([name, slug]) => ({ slug, name })),
].map(({ slug, name }) => ({ slug, re: englishNameRe(name) })).concat(
  Object.entries(NEPALI).flatMap(([slug, names]) => names.map((name) => ({ slug, re: nepaliNameRe(name) }))),
);

/**
 * The town a headline names, if any: the first one mentioned, and the
 * capital only when no other town is (it is in half the headlines as the
 * place they were written). With `allowed`, only those places count: a
 * headline that names a district first and a town after it goes to the town.
 */
export function placeInHeadline(title: string, allowed?: ReadonlySet<string>): { slug: string; name: string } | null {
  let best: { slug: string; at: number } | null = null;
  let capital = false;
  for (const { slug, re } of PATTERNS) {
    if (allowed && !allowed.has(slug)) continue;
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

export interface FireGroup {
  lat: number; lon: number; count: number; latestMs: number; maxFrp: number;
  /** The place the fires page names, most common among the group's hotspots; null when they carry none. */
  near: { name: string; km: number } | null;
}

/** Hotspots of the last 24 hours grouped into areas about 20 km across, the biggest group first. */
export function clusterFires(hotspots: HotspotIn[], now: number): FireGroup[] {
  const CELL = 0.2;
  const cells = new Map<string, { lat: number; lon: number; count: number; latestMs: number; maxFrp: number; nears: Map<string, number[]> }>();
  for (const h of hotspots) {
    if (!(now - h.timeMs < DAY) || !Number.isFinite(h.lat) || !Number.isFinite(h.lon)) continue;
    const key = `${Math.floor(h.lat / CELL)}:${Math.floor(h.lon / CELL)}`;
    const c = cells.get(key) ?? { lat: 0, lon: 0, count: 0, latestMs: 0, maxFrp: 0, nears: new Map<string, number[]>() };
    if (h.near?.name) c.nears.set(h.near.name, [...(c.nears.get(h.near.name) ?? []), h.near.km]);
    c.lat += h.lat; c.lon += h.lon; c.count += 1;
    c.latestMs = Math.max(c.latestMs, h.timeMs);
    c.maxFrp = Math.max(c.maxFrp, h.frp || 0);
    cells.set(key, c);
  }
  return [...cells.values()]
    .map(({ nears, ...c }) => {
      const top = [...nears.entries()].sort((a, b) => b[1].length - a[1].length)[0];
      const near = top ? { name: top[0], km: Math.round(top[1].reduce((x, y) => x + y, 0) / top[1].length) } : null;
      return { ...c, lat: c.lat / c.count, lon: c.lon / c.count, near };
    })
    .sort((a, b) => b.count - a.count || b.maxFrp - a.maxFrp);
}

const isWebLink = (href: string) => /^https:\/\/[^\s]+$/i.test(href);

export interface SpotlightInput {
  quakes: QuakeIn[];
  hotspots: HotspotIn[];
  news: NewsIn[];
  voices: VoiceIn[];
  /** The Nepal-wide weather and air board (17 towns), with when it was read. */
  weather?: { places: PlaceWeatherIn[]; fetchedAt: number } | null;
  /** The rivers as the rivers page words them (`riverRows`): only those with a high flow in the forecast become cards. */
  rivers?: RiverIn[] | null;
  /**
   * Where a headline goes: the News layer's rule (`placeHeadline` in news-pins.ts), which also places a
   * headline that names only a district. Without it, headlines are placed by the towns they name.
   */
  placeNews?: (title: string) => { key: string; name: string; lat: number; lon: number } | null;
}

export interface RiverIn {
  id: string;
  river: string;
  place: string;
  lat: number;
  lon: number;
  /** The model's day the flow is for, "2026-07-14". */
  date: string;
  /** The outlook's level and sentence, as `outlook` in src/lib/rivers gives them. */
  level: string | null;
  text: string | null;
}

const RIVER_WORDS: Record<string, string> = {
  'very-high': 'a very high flow in the forecast',
  high: 'a high flow in the forecast',
  watch: 'a high flow is possible',
};
const RIVER_ORDER = ['very-high', 'high', 'watch'];

/**
 * Rivers whose forecast reaches the stretch's typical yearly peak, most
 * serious first: at most three cards. A rise that is only large for the
 * season is not one: in winter that is a few cubic metres. The flows are a
 * model's, and every card says it is not a flood warning.
 */
function riverSpots(rivers: SpotlightInput['rivers'], now: number): Array<Omit<Spotlight, 'stack'>> {
  if (!Array.isArray(rivers)) return [];
  return rivers
    .filter((r) => r && typeof r.level === 'string' && RIVER_ORDER.includes(r.level) && typeof r.text === 'string' && r.text
      && Number.isFinite(r.lat) && Number.isFinite(r.lon)
      // The model runs daily: a flow more than two days old is not "now".
      && now - Date.parse(`${r.date}T00:00:00Z`) < 3 * DAY)
    .sort((a, b) => RIVER_ORDER.indexOf(a.level!) - RIVER_ORDER.indexOf(b.level!) || a.river.localeCompare(b.river))
    .slice(0, 3)
    .map((r) => ({
      id: `river:${r.id}:${r.date}`, kind: 'river' as const, lon: r.lon, lat: r.lat, label: 'River flow, modelled',
      title: `${r.river} near ${r.place}: ${RIVER_WORDS[r.level!]}`,
      detail: `${r.text} A model's forecast, not a flood warning.`,
      timeMs: null, href: '/data/rivers', external: false, linkLabel: 'All rivers',
    }));
}

/** US AQI categories, from "unhealthy for sensitive groups" up. */
function airWords(aqi: number): string {
  if (aqi > 300) return 'Hazardous air';
  if (aqi > 200) return 'Very unhealthy air';
  if (aqi > 150) return 'Unhealthy air';
  return 'Air unhealthy for sensitive groups';
}

/**
 * Towns whose air is unhealthy for sensitive groups or worse, worst first: at most two cards. The
 * readings are a model's (CAMS, via Open-Meteo), and the cards say so.
 */
function airSpots(w: SpotlightInput['weather'], now: number): Array<Omit<Spotlight, 'stack'>> {
  // Readings are "now" for a few hours; the cron refreshes them every 20 minutes.
  if (!w || !Array.isArray(w.places) || now - w.fetchedAt > 6 * HOUR) return [];
  const bad = w.places
    .filter((p): p is PlaceWeatherIn & { aqi: number } => p.aqi != null && p.aqi > 100 && Number.isFinite(p.lat) && Number.isFinite(p.lon))
    .sort((a, b) => b.aqi - a.aqi);
  return bad.slice(0, 2).map((p, i) => {
    // The first card names the other unhealthy towns, the second card's included.
    const others = i === 0 ? bad.slice(1).filter((o) => o.aqi > 150).map((o) => o.name) : [];
    const also = others.length === 0 ? '' : ` Also unhealthy: ${others.slice(0, 3).join(', ')}${others.length > 3 ? ` and ${others.length - 3} more` : ''}.`;
    return {
      id: `air:${p.slug}`, kind: 'air', lon: p.lon, lat: p.lat, label: 'Air quality',
      title: `${airWords(p.aqi)} in ${p.name}`,
      detail: `US AQI ${p.aqi}, a modelled estimate.${also}`,
      timeMs: w.fetchedAt, href: '/data/air', external: false, linkLabel: 'Air quality across Nepal',
    };
  });
}

interface WeatherAlert { severity: number; title: (town: string, when: string) => string; note: string }

/**
 * The notable weather in one day's forecast at a town, if any. "Heavy" only
 * on the forecast amount (50 mm of rain, 20 cm of snow), not on the
 * weather code, which is the worst single hour of the day. Rain, snow and
 * storms only when the forecast gives them 60% or more. High places
 * (Namche) get a card for heavy snow only: snow there is routine.
 */
function weatherAlert(f: ForecastIn, place: { lowland: boolean; high: boolean }): WeatherAlert | null {
  const pct = f.rainPct;
  const likely = pct != null && pct >= 60;
  const snowy = (f.code >= 71 && f.code <= 77) || f.code === 85 || f.code === 86;
  const chance = likely ? `${pct}% chance of ${snowy ? 'snow' : 'rain'}.` : '';
  const a = (severity: number, title: WeatherAlert['title'], note = chance) => ({ severity, title, note });
  if ((f.code === 96 || f.code === 99) && likely) return a(5, (t, w) => `Thunderstorms with hail likely in ${t} ${w}`);
  if (f.snowCm != null && f.snowCm >= 20 && likely) return a(4, (t, w) => `Heavy snow likely in ${t} ${w}`, `About ${f.snowCm} cm of snow expected (${pct}% chance).`);
  if (f.rainMm != null && f.rainMm >= 50 && likely) return a(4, (t, w) => `Heavy rain likely in ${t} ${w}`, `About ${f.rainMm} mm of rain expected (${pct}% chance).`);
  if (f.code === 95 && pct != null && pct >= 70) return a(3, (t, w) => `Thunderstorms likely in ${t} ${w}`);
  if (f.maxC >= 40) return a(3, (t, w) => `Very hot in ${t} ${w}: up to ${f.maxC}°C`, '');
  if (snowy && likely && !place.high) return a(2, (t, w) => `Snow likely in ${t} ${w}`);
  // A cold wave in the plains: a winter day that barely warms up.
  if (place.lowland && f.maxC <= 15) return a(2, (t, w) => `Cold day in ${t} ${w}: a high of only ${f.maxC}°C`, '');
  return null;
}

const dayNumber = (iso: string) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / DAY);

/** Notable weather in the next three days, the most severe first: at most three towns. */
function weatherSpots(w: SpotlightInput['weather'], now: number): Array<Omit<Spotlight, 'stack'>> {
  if (!w || !Array.isArray(w.places) || now - w.fetchedAt > 30 * HOUR) return [];
  const local = new Date(now + (5 * 60 + 45) * 60_000); // Kathmandu clock
  const today = dayNumber(local.toISOString().slice(0, 10));
  // From 6 pm a card about "today" is about a day that is nearly over.
  const firstDay = local.getUTCHours() >= 18 ? 1 : 0;
  const found: Array<{ p: PlaceWeatherIn; alert: WeatherAlert; day: string; offset: number }> = [];
  for (const p of w.places) {
    if (!Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue;
    const elev = cityFacts(p.slug)?.elevationM;
    const place = { lowland: elev != null && elev < 500, high: elev != null && elev >= 2500 };
    let best: { alert: WeatherAlert; day: string; offset: number } | null = null;
    for (const f of Array.isArray(p.forecast) ? p.forecast : []) {
      const offset = dayNumber(f.day) - today;
      if (!(offset >= firstDay && offset <= 2)) continue;
      const alert = weatherAlert(f, place);
      if (alert && (!best || alert.severity > best.alert.severity)) best = { alert, day: f.day, offset };
    }
    if (best) found.push({ p, ...best });
  }
  found.sort((a, b) => b.alert.severity - a.alert.severity || a.offset - b.offset);
  return found.slice(0, 3).map(({ p, alert, day, offset }) => {
    const when = offset === 0 ? 'today' : offset === 1 ? 'tomorrow'
      : `on ${new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' })}`;
    return {
      id: `weather:${p.slug}`, kind: 'weather', lon: p.lon, lat: p.lat, label: 'Weather forecast',
      title: alert.title(p.name, when),
      detail: `${alert.note ? `${alert.note} ` : ''}A forecast, not an official warning.`,
      timeMs: null, href: '/data/weather', external: false, linkLabel: 'Five-day forecast',
    };
  });
}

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
    // Named as the fires page names the same hotspots; the town list is only a fallback for old data.
    const town = g.near ?? nearestTown(g.lat, g.lon);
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
    let place: { key: string; name: string; lat: number; lon: number } | null;
    if (input.placeNews) place = input.placeNews(n.title);
    else {
      const town = placeInHeadline(n.title);
      const at = town ? cityCoords(town.slug) : null;
      place = town && at ? { key: town.slug, name: town.name, ...at } : null;
    }
    if (!place || newsTowns.has(place.key)) continue;
    newsTowns.add(place.key);
    news.push({
      id: `news:${place.key}`, kind: 'news', lon: place.lon, lat: place.lat, label: `In the news · ${place.name}`,
      title: n.title, ...(n.lang === 'np' ? { lang: 'ne' as const } : {}), detail: n.sourceName || null, timeMs: n.publishedAt,
      href: n.link, external: true, linkLabel: n.sourceName ? `Read at ${n.sourceName}` : 'Read the story',
    });
  }

  const voiceTowns = new Set<string>();
  const voices: Draft[] = [];
  for (const v of input.voices) {
    if (voices.length >= 3) break;
    // "Happening now": a voice from the last three months, not the archive.
    if (v.publishedAt == null || now - v.publishedAt > 90 * DAY) continue;
    const city = v.city ? NEPAL_CITIES.find((c) => c.name.toLowerCase() === v.city!.trim().toLowerCase()) : null;
    const at = city ? cityCoords(city.slug) : null;
    if (!city || !at || voiceTowns.has(city.slug)) continue;
    voiceTowns.add(city.slug);
    voices.push({
      id: `voice:${v.id}`, kind: 'voice', lon: at.lon, lat: at.lat, label: `Voice from ${city.name}`,
      title: v.title, detail: v.authorName ? `By ${v.authorName}` : null, timeMs: v.publishedAt,
      href: `/voices/${v.slug}`, external: false, linkLabel: 'Read it',
    });
  }

  // Kinds take turns, so three headlines in a row do not hide the earthquake.
  // Broken river data costs only the river cards.
  let rivers: Draft[] = [];
  try { rivers = riverSpots(input.rivers, now); } catch { rivers = []; }
  const queues = [quakes, rivers, airSpots(input.weather, now), news, weatherSpots(input.weather, now), fires, voices];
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

/**
 * What the homepage map points at: the latest earthquakes, where fire
 * hotspots are gathering, headlines that name a place, and voices from a
 * city. Built on the server from the same cached snapshots as the panel;
 * shown one at a time as cards on the map (components/home/map-stories).
 * Server only: the browser half is story-view.ts.
 */
import { NEPAL_CITIES, cityCoords } from '@/lib/nepal-cities';
import type { MapStory } from './story-view';

export * from './story-view';

interface QuakeIn { id: string; mag: number; place: string; timeMs: number; depthKm: number; lat: number; lon: number }
interface HotspotIn { lat: number; lon: number; timeMs: number; confidence: string; near: { slug: string; name: string; km: number } | null }
interface NewsIn { link: string; sourceName: string; lang: 'en' | 'np'; title: string; publishedAt: number }
interface VoiceIn { slug: string; title: string; city: string | null; publishedAt: number | null; authorName: string | null }

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const MAX_STORIES = 10;
/** A headline older than this is no longer "latest". */
const NEWS_MAX_AGE = 48 * HOUR;
/** Hotspots further than this from a town are not "near" it. */
const FIRE_NEAR_KM = 40;

/** Nepali spellings of the towns headlines name most. */
const NAMES_NE: Record<string, string[]> = {
  kathmandu: ['काठमाडौं', 'काठमाडौँ', 'काठमाण्डौ', 'काठमाण्डू'], pokhara: ['पोखरा'], lalitpur: ['ललितपुर'], bhaktapur: ['भक्तपुर'],
  biratnagar: ['विराटनगर', 'बिराटनगर'], birgunj: ['वीरगञ्ज', 'बीरगञ्ज', 'वीरगंज', 'वीरगन्ज'], bharatpur: ['भरतपुर'], chitwan: ['चितवन'],
  butwal: ['बुटवल'], dharan: ['धरान'], hetauda: ['हेटौंडा', 'हेटौँडा'], janakpur: ['जनकपुर'], nepalgunj: ['नेपालगञ्ज', 'नेपालगंज'],
  dhangadhi: ['धनगढी'], itahari: ['इटहरी'], damak: ['दमक'], lumbini: ['लुम्बिनी'], gorkha: ['गोरखा'], ilam: ['इलाम'],
  dhankuta: ['धनकुटा'], jumla: ['जुम्ला'], surkhet: ['सुर्खेत'], mustang: ['मुस्ताङ'], manang: ['मनाङ'], jomsom: ['जोमसोम'],
  baglung: ['बागलुङ'], palpa: ['पाल्पा'], dang: ['दाङ'], bardiya: ['बर्दिया'], solukhumbu: ['सोलुखुम्बु'], rajbiraj: ['राजविराज', 'राजबिराज'],
  lahan: ['लहान'], dailekh: ['दैलेख'], darchula: ['दार्चुला'], kapilvastu: ['कपिलवस्तु'], dhulikhel: ['धुलिखेल'], banepa: ['बनेपा'],
};

/** Town names that are more often something else in a headline: a surname, an animal, a place in India. */
const NOT_FROM_HEADLINES = new Set(['gaur', 'daman', 'bidur']);

/**
 * A name followed by one of these words is a team, an institution or a
 * province, not the town: "Janakpur Bolts", "Kathmandu University" (which
 * is in Dhulikhel), "Lumbini Province", "The Kathmandu Post".
 */
const NOT_BEFORE = [
  'Province', 'University', 'Post', 'Brewery', 'Club', 'FC', 'Bolts', 'Kings', 'Gurkhas', 'Gorkhas', 'Lions', 'Avengers', 'Rhinos', 'Royals', 'Yaks',
  'Marshyangdi', 'Medical College', 'Bank', 'Times', 'Today',
  'प्रदेश', 'विश्वविद्यालय', 'पोस्ट', 'ब्रुअरी', 'क्लब', 'बोल्ट्स', 'किङ्स', 'किंग्स', 'गोर्खाज', 'गोरखाज', 'लायन्स', 'एभेन्जर्स', 'राइनोज', 'रोयल्स', 'याक्स',
  'भर्ती', 'रेजिमेन्ट',
];
/** And after one of these: "Ford Mustang", "British Gurkha / ब्रिटिस गोरखा". */
const NOT_AFTER = ['Ford', 'British', 'ब्रिटिस', 'ब्रिटिश'];
/** Nepali words that merely begin with a town's name: दमकल (fire engine), गोरखापत्र (the newspaper), गोरखाली (Gorkhali). */
const NOT_JOINED: Record<string, string[]> = { 'दमक': ['ल'], 'गोरखा': ['पत्र', 'ली'] };

export interface StoryPlace { slug: string; name: string; lat: number; lon: number }

const PLACES: StoryPlace[] = NEPAL_CITIES.flatMap((c) => {
  const at = cityCoords(c.slug);
  return at && !NOT_FROM_HEADLINES.has(c.slug) ? [{ slug: c.slug, name: c.name, lat: at.lat, lon: at.lon }] : [];
});
const VOICE_PLACES: StoryPlace[] = NEPAL_CITIES.flatMap((c) => {
  const at = cityCoords(c.slug);
  return at ? [{ slug: c.slug, name: c.name, lat: at.lat, lon: at.lon }] : [];
});

const isWordChar = (ch: string | undefined) => !!ch && /[\p{L}\p{M}\p{N}]/u.test(ch);

/**
 * Where `name` stands in `text` as the town itself, or -1. An English name
 * is a whole word; a Nepali one starts a word and may carry an ending
 * (पोखरामा).
 */
function findName(text: string, name: string, nepali: boolean): number {
  for (let from = 0; ;) {
    const at = text.indexOf(name, from);
    if (at < 0) return -1;
    from = at + name.length;
    if (isWordChar(text[at - 1])) continue; // inside another word: चमकदमक, सलहान
    const after = text.slice(at + name.length);
    if (!nepali && isWordChar(after[0])) continue; // Mustangs, Kathmandus
    if (nepali && (NOT_JOINED[name] ?? []).some((w) => after.startsWith(w))) continue;
    const nextWord = after.replace(/^[\s\u00A0-]+/, '');
    if (NOT_BEFORE.some((w) => nextWord.startsWith(w) && (/[^\x00-\x7F]/.test(w) || !isWordChar(nextWord[w.length])))) continue;
    const before = text.slice(0, at).trimEnd();
    if (NOT_AFTER.some((w) => before.endsWith(w))) continue;
    return at;
  }
}

/** The first Nepal town a headline names, if any. */
export function placeInText(text: string, lang: 'en' | 'np'): StoryPlace | null {
  let best: { place: StoryPlace; at: number } | null = null;
  const consider = (place: StoryPlace, at: number) => { if (at >= 0 && (!best || at < best.at)) best = { place, at }; };
  for (const p of PLACES) {
    consider(p, findName(text, p.name, false));
    if (lang === 'np') for (const name of NAMES_NE[p.slug] ?? []) consider(p, findName(text, name, true));
  }
  return (best as { place: StoryPlace; at: number } | null)?.place ?? null;
}

/** On the map of Nepal (with a margin for earthquakes just over the border). */
const onMap = (lat: number, lon: number) => Number.isFinite(lat) && Number.isFinite(lon) && lat >= 25.5 && lat <= 31.2 && lon >= 79 && lon <= 89.2;

const safeWebLink = (href: string) => /^https?:\/\/[^\s]+$/i.test(href);

function quakeStories(quakes: QuakeIn[], now: number): MapStory[] {
  const sorted = quakes.filter((q) => onMap(q.lat, q.lon) && Number.isFinite(q.mag)).sort((a, b) => b.timeMs - a.timeMs);
  let recent = sorted.filter((q) => now - q.timeMs < 14 * DAY).slice(0, 3);
  // A quiet fortnight: still show the last one this month.
  if (recent.length === 0) recent = sorted.filter((q) => now - q.timeMs < 31 * DAY).slice(0, 1);
  return recent.map((q) => ({
    id: `quake:${q.id}`, kind: 'quake', lat: q.lat, lon: q.lon,
    title: `Magnitude ${q.mag.toFixed(1)} earthquake`,
    detail: `${q.place}${Number.isFinite(q.depthKm) ? `, ${Math.round(q.depthKm)} km deep` : ''}`,
    whenMs: q.timeMs, href: '/data/earthquakes',
  }));
}

function fireStories(hotspots: HotspotIn[], now: number): MapStory[] {
  const groups = new Map<string, { name: string; lat: number; lon: number; n: number; latest: number }>();
  for (const h of hotspots) {
    if (!h.near || h.near.km > FIRE_NEAR_KM || now - h.timeMs >= DAY || h.confidence === 'low' || !onMap(h.lat, h.lon)) continue;
    const g = groups.get(h.near.slug) ?? { name: h.near.name, lat: 0, lon: 0, n: 0, latest: 0 };
    g.lat += h.lat; g.lon += h.lon; g.n += 1; g.latest = Math.max(g.latest, h.timeMs);
    groups.set(h.near.slug, g);
  }
  return [...groups.entries()]
    .filter(([, g]) => g.n >= 2) // one hotspot alone is often a kiln or a flare
    .sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0]))
    .slice(0, 3)
    .map(([slug, g]) => ({
      id: `fire:${slug}`, kind: 'fire', lat: g.lat / g.n, lon: g.lon / g.n,
      title: `${g.n} fire hotspots near ${g.name}`,
      detail: 'Seen by satellite in the last 24 hours',
      whenMs: g.latest, href: '/data/fires', place: g.name,
    }));
}

function newsStories(news: NewsIn[], now: number): MapStory[] {
  const out: MapStory[] = [];
  const used = new Set<string>();
  for (const n of [...news].sort((a, b) => b.publishedAt - a.publishedAt)) {
    if (out.length >= 4) break;
    if (!safeWebLink(n.link) || now - n.publishedAt > NEWS_MAX_AGE) continue;
    const place = placeInText(n.title, n.lang);
    if (!place || used.has(place.slug)) continue;
    used.add(place.slug);
    const title = n.title.replace(/\s+/g, ' ').trim();
    out.push({
      id: `news:${n.link}`, kind: 'news', lat: place.lat, lon: place.lon,
      title: title.length > 140 ? `${title.slice(0, 139).trim()}…` : title,
      detail: n.sourceName, whenMs: n.publishedAt, href: n.link, external: true, place: place.name, lang: n.lang,
    });
  }
  return out;
}

function voiceStories(voices: VoiceIn[]): MapStory[] {
  const out: MapStory[] = [];
  for (const v of [...voices].sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0))) {
    if (out.length >= 3) break;
    const place = v.city ? VOICE_PLACES.find((p) => p.name.toLowerCase() === v.city!.trim().toLowerCase()) : undefined;
    if (!place) continue;
    out.push({
      id: `voice:${v.slug}`, kind: 'voice', lat: place.lat, lon: place.lon, title: v.title,
      detail: `A voice from ${place.name}${v.authorName ? `, by ${v.authorName}` : ''}`,
      whenMs: v.publishedAt, href: `/voices/${v.slug}`, place: place.name,
    });
  }
  return out;
}

export function buildMapStories(input: { now: number; quakes: QuakeIn[]; hotspots: HotspotIn[]; news: NewsIn[]; voices: VoiceIn[] }): MapStory[] {
  const lanes: MapStory[][] = [quakeStories(input.quakes, input.now), newsStories(input.news, input.now), fireStories(input.hotspots, input.now), voiceStories(input.voices)];
  const out: MapStory[] = [];
  // Take turns, so the map does not show three earthquakes in a row.
  for (let i = 0; out.length < MAX_STORIES && lanes.some((l) => i < l.length); i++) {
    for (const lane of lanes) if (i < lane.length && out.length < MAX_STORIES) out.push(lane[i]);
  }
  return out;
}


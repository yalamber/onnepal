/**
 * What the homepage map points at: the latest earthquakes, where fire
 * hotspots are gathering, headlines that name a place, and voices from a
 * city. Built on the server from the same cached snapshots as the panel;
 * shown one at a time as cards on the map (components/home/map-stories).
 */
import { NEPAL_CITIES, cityCoords } from '@/lib/nepal-cities';

export type StoryKind = 'quake' | 'fire' | 'news' | 'voice';

export interface MapStory {
  id: string;
  kind: StoryKind;
  lat: number;
  lon: number;
  title: string;
  detail: string;
  /** When it happened or was published (ms); null when unknown. */
  whenMs: number | null;
  href: string;
  /** Leaves the site (a publisher's page). */
  external?: boolean;
  /** The place it is pinned to, when that is a named town. */
  place?: string;
  /** Language of the title, for the right typeface. */
  lang?: 'en' | 'np';
}

export const STORY_LABEL: Record<StoryKind, string> = { quake: 'Earthquake', fire: 'Fires', news: 'News', voice: 'Voice' };

interface QuakeIn { id: string; mag: number; place: string; timeMs: number; depthKm: number; lat: number; lon: number }
interface HotspotIn { lat: number; lon: number; timeMs: number; confidence: string; near: { slug: string; name: string } | null }
interface NewsIn { link: string; sourceName: string; lang: 'en' | 'np'; title: string; publishedAt: number }
interface VoiceIn { slug: string; title: string; city: string | null; publishedAt: number | null; authorName: string | null }

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const MAX_STORIES = 10;

/** Nepali spellings of the towns headlines name most. */
const NAMES_NE: Record<string, string[]> = {
  kathmandu: ['काठमाडौं', 'काठमाडौँ', 'काठमाण्डौ'], pokhara: ['पोखरा'], lalitpur: ['ललितपुर'], bhaktapur: ['भक्तपुर'],
  biratnagar: ['विराटनगर', 'बिराटनगर'], birgunj: ['वीरगञ्ज', 'बीरगञ्ज', 'वीरगंज'], bharatpur: ['भरतपुर'], chitwan: ['चितवन'],
  butwal: ['बुटवल'], dharan: ['धरान'], hetauda: ['हेटौंडा', 'हेटौँडा'], janakpur: ['जनकपुर'], nepalgunj: ['नेपालगञ्ज', 'नेपालगंज'],
  dhangadhi: ['धनगढी'], itahari: ['इटहरी'], damak: ['दमक'], lumbini: ['लुम्बिनी'], gorkha: ['गोरखा'], ilam: ['इलाम'],
  dhankuta: ['धनकुटा'], jumla: ['जुम्ला'], surkhet: ['सुर्खेत'], mustang: ['मुस्ताङ'], manang: ['मनाङ'], jomsom: ['जोमसोम'],
  baglung: ['बागलुङ'], palpa: ['पाल्पा'], dang: ['दाङ'], bardiya: ['बर्दिया'], solukhumbu: ['सोलुखुम्बु'], rajbiraj: ['राजविराज'],
  lahan: ['लहान'], dailekh: ['दैलेख'], darchula: ['दार्चुला'], kapilvastu: ['कपिलवस्तु'], dhulikhel: ['धुलिखेल'], banepa: ['बनेपा'],
};

export interface StoryPlace { slug: string; name: string; lat: number; lon: number }

const PLACES: StoryPlace[] = NEPAL_CITIES.flatMap((c) => {
  const at = cityCoords(c.slug);
  return at ? [{ slug: c.slug, name: c.name, lat: at.lat, lon: at.lon }] : [];
});
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// English: the name as a whole word, as written (capitalised), so "Mustangs" and "dang" are not places.
const EN_MATCHERS = PLACES.map((p) => ({ place: p, re: new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(p.name)}(?![\\p{L}\\p{N}])`, 'u') }));

/** The first Nepal town a headline names, if any. */
export function placeInText(text: string, lang: 'en' | 'np'): StoryPlace | null {
  let best: { place: StoryPlace; at: number } | null = null;
  const consider = (place: StoryPlace, at: number) => { if (at >= 0 && (!best || at < best.at)) best = { place, at }; };
  if (lang === 'np') {
    for (const p of PLACES) for (const name of NAMES_NE[p.slug] ?? []) consider(p, text.indexOf(name));
  }
  for (const m of EN_MATCHERS) consider(m.place, text.search(m.re));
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
    if (!h.near || now - h.timeMs >= DAY || h.confidence === 'low' || !onMap(h.lat, h.lon)) continue;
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

function newsStories(news: NewsIn[]): MapStory[] {
  const out: MapStory[] = [];
  const used = new Set<string>();
  for (const n of [...news].sort((a, b) => b.publishedAt - a.publishedAt)) {
    if (out.length >= 4) break;
    if (!safeWebLink(n.link)) continue;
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
    const place = v.city ? PLACES.find((p) => p.name.toLowerCase() === v.city!.trim().toLowerCase()) : undefined;
    if (!place) continue;
    out.push({
      id: `voice:${v.slug}`, kind: 'voice', lat: place.lat, lon: place.lon, title: v.title,
      detail: `A voice from ${place.name}${v.authorName ? `, by ${v.authorName}` : ''}`,
      whenMs: v.publishedAt, href: `/voices/${v.slug}`, place: place.name,
    });
  }
  return out;
}

/** Where the nth pin at a spot sits, in pixels: the first on it, the rest in rings around it. */
export function slotOffset(slot: number): [number, number] {
  if (slot <= 0) return [0, 0];
  const ring = Math.floor((slot - 1) / 3);
  // Three to a ring; each ring is turned so its pins fall between those of the ring inside it.
  const angle = ((slot - 1) * 120 - 90 + 60 * ring) * (Math.PI / 180);
  const r = 20 + 8 * ring;
  return [Math.round(r * Math.cos(angle)), Math.round(r * Math.sin(angle))];
}

/**
 * Pins that would land on top of each other on screen are fanned out
 * around the first of them. Takes each pin's screen position and returns
 * how far to shift it, in pixels. Run again when the zoom changes: towns a
 * few kilometres apart overlap on a map of the whole country and separate
 * when the visitor zooms in.
 */
export function fanOut(points: Array<[number, number]>, gap = 20): Array<[number, number]> {
  const spots: Array<{ at: [number, number]; n: number }> = [];
  return points.map((p) => {
    const spot = spots.find((s) => Math.hypot(s.at[0] - p[0], s.at[1] - p[1]) < gap);
    if (!spot) { spots.push({ at: p, n: 1 }); return [0, 0]; }
    const [dx, dy] = slotOffset(spot.n++);
    return [Math.round(spot.at[0] - p[0]) + dx, Math.round(spot.at[1] - p[1]) + dy];
  });
}

/** The time to show on a card: nothing for a story more than a month old (a voice can be). */
export function storyTime(whenMs: number | null, now: number): string | null {
  return whenMs == null || now - whenMs > 31 * DAY ? null : timeAgo(whenMs, now);
}

export function buildMapStories(input: { now: number; quakes: QuakeIn[]; hotspots: HotspotIn[]; news: NewsIn[]; voices: VoiceIn[] }): MapStory[] {
  const lanes: MapStory[][] = [quakeStories(input.quakes, input.now), newsStories(input.news), fireStories(input.hotspots, input.now), voiceStories(input.voices)];
  const out: MapStory[] = [];
  // Take turns, so the map does not show three earthquakes in a row.
  for (let i = 0; out.length < MAX_STORIES && lanes.some((l) => i < l.length); i++) {
    for (const lane of lanes) if (i < lane.length && out.length < MAX_STORIES) out.push(lane[i]);
  }
  return out;
}

/** "3 hours ago", for the card's corner. */
export function timeAgo(whenMs: number, now: number): string {
  const d = Math.max(0, now - whenMs);
  if (d < 90_000) return 'just now';
  if (d < HOUR) return `${Math.round(d / 60_000)} minutes ago`;
  const h = Math.floor(d / HOUR);
  if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const days = Math.floor(d / DAY);
  return days <= 1 ? 'yesterday' : `${days} days ago`;
}

/** The next story after `from` that is in view, going round; `from` itself if it is the only one; -1 if none. */
export function nextVisible(stories: MapStory[], from: number, visible: (s: MapStory) => boolean): number {
  const n = stories.length;
  for (let step = 1; step <= n; step++) {
    const i = (((from + step) % n) + n) % n;
    if (visible(stories[i])) return i;
  }
  return -1;
}

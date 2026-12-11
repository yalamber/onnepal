/**
 * Finds photos on Wikimedia Commons that could head a trek or city page.
 *
 *   npx --yes tsx scripts/photos/find-candidates.ts [trek|city] [slug…]
 *
 * Treks: photos whose camera position, as recorded on Commons, is within
 * 1 km of the route. Cities: the picture Wikidata keeps for the city
 * (matched by name and a position within 10 km), then photos taken within 5 km of the
 * centre. Only files that pass `usablePhoto` (free licence, photographer
 * named, large landscape JPEG). Ranked, best first; a person then chooses
 * (scripts/photos/picks.json). Writes map-build/photos/candidates-trek.json
 * and candidates-city.json (not committed).
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { TREKS } from '../../src/lib/treks';
import { decodePolyline } from '../../src/lib/map/hash';
import { haversineMeters, type LngLat } from '../../src/lib/map/geo';
import { ALL_CITIES, cityCoords } from '../../src/lib/nepal-cities';
import { creditName, distanceToLineMeters, roughPosition, usablePhoto, type CommonsMeta } from '../../src/lib/photos/credit';

const UA = 'OnNepalBot/1.0 (+https://onnepal.com)';
const COMMONS = 'https://commons.wikimedia.org/w/api.php';
const WIKIDATA = 'https://www.wikidata.org/w/api.php';
const outFile = (kind: string) => `map-build/photos/candidates-${kind}.json`;
// Photos the Commons community has assessed. The pipe form needs underscores, not quoted names.
const ASSESSED = 'incategory:Quality_images|Featured_pictures_on_Wikimedia_Commons|Valued_images';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// The MediaWiki answers are read field by field with optional chaining; typing each shape would add nothing.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function api(base: string, params: Record<string, string>): Promise<any> {
  const url = `${base}?${new URLSearchParams({ format: 'json', formatversion: '2', ...params })}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(40_000) });
      if (res.status === 429 || res.status >= 500) { await sleep(3000 * (attempt + 1)); continue; }
      const data = await res.json();
      await sleep(120);
      return data;
    } catch { await sleep(2000 * (attempt + 1)); }
  }
  return null;
}

export interface Candidate extends CommonsMeta {
  /** Camera position on Commons, when recorded. */
  lat: number | null;
  lon: number | null;
  /** Metres from the route (treks) or the centre (cities); null when the file has no position. */
  distM: number | null;
  assessments: string;
  /** How it was found: 'wikidata' (the city's own picture), 'assessed', 'near'. */
  via: string;
  author: string;
  thumb: string;
  score: number;
}

/** Details of up to 40 files per request. */
async function details(titles: string[]): Promise<Map<string, Omit<Candidate, 'distM' | 'via' | 'score'>>> {
  const out = new Map<string, Omit<Candidate, 'distM' | 'via' | 'score'>>();
  for (let i = 0; i < titles.length; i += 40) {
    const data = await api(COMMONS, {
      action: 'query', titles: titles.slice(i, i + 40).join('|'), prop: 'imageinfo|coordinates', coprimary: 'primary',
      iiprop: 'url|size|mime|extmetadata', iiurlwidth: '330',
      iiextmetadatafilter: 'LicenseShortName|LicenseUrl|Artist|Attribution|ObjectName|Restrictions|Assessments',
    });
    for (const page of data?.query?.pages ?? []) {
      const ii = page.imageinfo?.[0];
      if (!ii) continue;
      const x = ii.extmetadata ?? {};
      const v = (k: string): string => (typeof x[k]?.value === 'string' ? x[k].value : '');
      const co = page.coordinates?.[0];
      out.set(page.title, {
        title: page.title, mime: ii.mime ?? '', width: ii.width ?? 0, height: ii.height ?? 0,
        licence: v('LicenseShortName'), licenceUrl: v('LicenseUrl'), artistHtml: v('Artist'), objectName: v('ObjectName'),
        restrictions: v('Restrictions'), assessments: v('Assessments'), attributionHtml: v('Attribution'),
        author: creditName({ artistHtml: v('Artist'), attributionHtml: v('Attribution'), licence: v('LicenseShortName') }),
        lat: co?.lat ?? null, lon: co?.lon ?? null, thumb: ii.thumburl ?? '',
      });
    }
  }
  return out;
}

async function geosearch(lat: number, lon: number, radius: number, limit: number): Promise<string[]> {
  const data = await api(COMMONS, { action: 'query', list: 'geosearch', gsnamespace: '6', gscoord: `${lat}|${lon}`, gsradius: String(radius), gslimit: String(limit), gsprimary: 'primary' });
  return (data?.query?.geosearch ?? []).map((g: { title: string }) => g.title);
}

async function assessedNear(lat: number, lon: number, km: number): Promise<string[]> {
  const data = await api(COMMONS, { action: 'query', list: 'search', srnamespace: '6', srlimit: '50', srsearch: `${ASSESSED} nearcoord:${km}km,${lat.toFixed(4)},${lon.toFixed(4)}` });
  return (data?.query?.search ?? []).map((s: { title: string }) => s.title);
}

// Titles that are rarely a view of the place: people, signs, food, rooms, animals, close-ups.
const UNLIKELY = /portrait|people|\bman\b|\bwoman\b|women|\bgirl|\bboy|child|porter|sherpa\b|selfie|group|\bme\b|\bus\b|\bsign|board|poster|menu|food|dal ?bhat|\broom\b|hotel|lodge|guest ?house|restaurant|shop|flower|\bbird|butterfl|insect|\bdog\b|\bcat\b|monkey|rabbit|close-?up|detail|statue|interior|inside|\bbus\b|\bjeep\b|\bcar\b|airport|plane|helicopter|toilet|rubbish|garbage|\bISS\d|view of earth|astronaut|satellite/i;
const looksLikePhoto = (title: string) => /\.jpe?g$/i.test(title) && !UNLIKELY.test(title);
// Titles that usually are one.
const LIKELY = /\bview|panoram|\bpeak|\bpass\b|\bla\b|lake|\btal\b|pokhari|valley|village|glacier|base ?camp|ridge|range|himal|mount|sunrise|sunset|skyline|landscape|stupa|durbar|temple|river|khola|bridge|trail|trek|town|city|bazaar|hill|forest/i;

/** How good a candidate looks on paper. Being near enough is the test for eligibility; it earns nothing here. */
function score(c: Omit<Candidate, 'score'>): number {
  let s = 0;
  if (/featured|potd/i.test(c.assessments)) s += 40;
  if (/quality/i.test(c.assessments)) s += 25;
  if (/valued/i.test(c.assessments)) s += 12;
  if (c.via === 'wikidata') s += 30;
  if (LIKELY.test(c.title)) s += 6;
  if (c.width >= 3000) s += 3;
  if (c.width >= 4500) s += 1;
  const aspect = c.width / c.height;
  if (aspect >= 1.4 && aspect <= 1.85) s += 3;
  return Math.round(s * 10) / 10;
}

/** Best first, with at most two from the same photographer so one series does not fill the list. */
function shortlist(all: Candidate[], n: number): Candidate[] {
  const perAuthor = new Map<string, number>();
  const out: Candidate[] = [];
  for (const c of all.sort((a, b) => b.score - a.score || b.width - a.width)) {
    const k = c.author || c.title;
    if ((perAuthor.get(k) ?? 0) >= 2) continue;
    perAuthor.set(k, (perAuthor.get(k) ?? 0) + 1);
    out.push(c);
    if (out.length === n) break;
  }
  return out;
}

/** Points along a line about `stepM` apart, at most `max` of them. */
function samplePoints(sections: LngLat[][], stepM: number, max: number): LngLat[] {
  const pts: LngLat[] = [];
  for (const line of sections) {
    let since = Infinity;
    for (let i = 0; i < line.length; i++) {
      if (i > 0) since += haversineMeters(line[i - 1], line[i]);
      if (since >= stepM) { pts.push(line[i]); since = 0; }
    }
    if (line.length) pts.push(line[line.length - 1]);
  }
  if (pts.length <= max) return pts;
  const every = pts.length / max;
  return Array.from({ length: max }, (_, i) => pts[Math.floor(i * every)]);
}

async function forTrek(slug: string): Promise<Candidate[]> {
  const geo = JSON.parse(readFileSync(`public/map-assets/treks/${slug}.json`, 'utf8')) as { sections: string[] };
  const sections = geo.sections.map((s) => decodePolyline(s));
  const found = new Map<string, string>(); // title → via
  for (const [lon, lat] of samplePoints(sections, 6000, 24)) {
    for (const t of await assessedNear(lat, lon, 6)) if (looksLikePhoto(t)) found.set(t, 'assessed');
    for (const t of await geosearch(lat, lon, 4000, 150)) if (looksLikePhoto(t) && !found.has(t)) found.set(t, 'near');
  }
  // Assessed photos first, then the rest, up to what a handful of requests can describe.
  const titles = [...found.keys()].sort((a, b) => Number(found.get(b) === 'assessed') - Number(found.get(a) === 'assessed'));
  const info = await details(titles.slice(0, 800));
  const out: Candidate[] = [];
  for (const [title, d] of info) {
    // A position typed to two decimals can be a kilometre or more out: not enough to say the photo is on the trail.
    if (d.lat == null || d.lon == null || roughPosition(d.lat, d.lon) || !usablePhoto(d)) continue;
    const distM = Math.round(Math.min(...sections.map((line) => distanceToLineMeters([d.lon!, d.lat!], line))));
    if (distM > 1000) continue; // not taken on the route
    const c = { ...d, distM, via: found.get(title) ?? 'near' };
    out.push({ ...c, score: score(c) });
  }
  return shortlist(out, 10);
}

/**
 * The pictures Wikidata keeps for the place with this name at this spot
 * (the city, and its municipality if that is a separate entry). The same
 * name and the same position: the place itself, not a namesake.
 */
async function wikidataPictures(name: string, at: { lat: number; lon: number }): Promise<string[]> {
  const search = await api(WIKIDATA, { action: 'wbsearchentities', search: name, language: 'en', type: 'item', limit: '8' });
  const ids: string[] = (search?.search ?? []).map((s: { id: string }) => s.id);
  if (!ids.length) return [];
  const got = await api(WIKIDATA, { action: 'wbgetentities', ids: ids.join('|'), props: 'claims' });
  const files: string[] = [];
  for (const id of ids) {
    const claims = got?.entities?.[id]?.claims ?? {};
    const co = claims.P625?.[0]?.mainsnak?.datavalue?.value;
    // Close enough to be the same place; 30 km reached across the border (Kapilvastu matched Piprahwa, India).
    if (!co || haversineMeters([at.lon, at.lat], [co.longitude, co.latitude]) > 10_000) continue;
    for (const claim of claims.P18 ?? []) {
      const file = claim?.mainsnak?.datavalue?.value;
      if (typeof file === 'string') files.push(`File:${file}`);
    }
  }
  return files;
}

async function forCity(slug: string, name: string): Promise<Candidate[]> {
  const at = cityCoords(slug);
  if (!at) return [];
  const found = new Map<string, string>();
  for (const own of await wikidataPictures(name, at)) found.set(own.replace(/_/g, ' '), 'wikidata');
  for (const t of await assessedNear(at.lat, at.lon, 5)) if (looksLikePhoto(t) && !found.has(t)) found.set(t, 'assessed');
  for (const t of await geosearch(at.lat, at.lon, 3000, 200)) if (looksLikePhoto(t) && !found.has(t)) found.set(t, 'near');
  const info = await details([...found.keys()].slice(0, 240));
  const out: Candidate[] = [];
  for (const [title, d] of info) {
    if (!usablePhoto(d)) continue;
    const via = found.get(title) ?? 'near';
    const placed = d.lat != null && d.lon != null && !roughPosition(d.lat, d.lon);
    const distM = placed ? Math.round(haversineMeters([at.lon, at.lat], [d.lon!, d.lat!])) : null;
    if (via !== 'wikidata' && (distM == null || distM > 5000)) continue;
    const c = { ...d, distM, via };
    out.push({ ...c, score: score(c) });
  }
  return shortlist(out, 10);
}

async function main() {
  const [kind, ...slugs] = process.argv.slice(2);
  mkdirSync('map-build/photos', { recursive: true });
  const load = (k: string): Record<string, Candidate[]> => (existsSync(outFile(k)) ? JSON.parse(readFileSync(outFile(k), 'utf8')) : {});
  const want = (k: string, slug: string) => (!kind || kind === k) && (slugs.length === 0 || slugs.includes(slug));
  if (!kind || kind === 'trek') {
    const all = load('trek');
    for (const t of TREKS) {
      if (!want('trek', t.slug)) continue;
      all[t.slug] = await forTrek(t.slug);
      console.log(`trek ${t.slug}: ${all[t.slug].length}${all[t.slug][0]?.assessments ? ' (assessed)' : ''}`);
      writeFileSync(outFile('trek'), JSON.stringify(all, null, 1));
    }
  }
  if (!kind || kind === 'city') {
    const all = load('city');
    for (const c of ALL_CITIES) {
      if (!want('city', c.slug)) continue;
      all[c.slug] = await forCity(c.slug, c.name);
      console.log(`city ${c.slug}: ${all[c.slug].length}${all[c.slug][0]?.via === 'wikidata' ? ' (wikidata)' : ''}`);
      writeFileSync(outFile('city'), JSON.stringify(all, null, 1));
    }
  }
}

main();

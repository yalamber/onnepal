/**
 * Finds photos on Wikimedia Commons that could head a trek or city page.
 *
 *   npx --yes tsx scripts/photos/find-candidates.ts [trek|city] [slug…]
 *
 * Treks: photos whose camera position, as recorded on Commons, is within
 * 1.5 km of the route. Cities: the picture Wikidata keeps for the city
 * (matched by name and position), then photos taken within 5 km of the
 * centre. Only files that pass `usablePhoto` (free licence, photographer
 * named, large landscape JPEG). Ranked, best first; a person then chooses
 * (scripts/photos/picks.json). Writes map-build/photos/candidates.json.
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { TREKS } from '../../src/lib/treks';
import { decodePolyline } from '../../src/lib/map/hash';
import { haversineMeters, type LngLat } from '../../src/lib/map/geo';
import { ALL_CITIES, cityCoords } from '../../src/lib/nepal-cities';
import { cleanAuthor, distanceToLineMeters, usablePhoto, type CommonsMeta } from '../../src/lib/photos/credit';

const UA = 'OnNepalBot/1.0 (+https://onnepal.com)';
const COMMONS = 'https://commons.wikimedia.org/w/api.php';
const WIKIDATA = 'https://www.wikidata.org/w/api.php';
const OUT = 'map-build/photos/candidates.json';
const ASSESSED = 'incategory:"Quality images"|"Featured pictures on Wikimedia Commons"|"Valued images"';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function api(base: string, params: Record<string, string>): Promise<any> {
  const url = `${base}?${new URLSearchParams({ format: 'json', formatversion: '2', maxlag: '5', ...params })}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(40_000) });
      if (res.status === 429 || res.status >= 500) { await sleep(3000 * (attempt + 1)); continue; }
      const data = await res.json();
      if (data?.error?.code === 'maxlag') { await sleep(4000); continue; }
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
      iiextmetadatafilter: 'LicenseShortName|LicenseUrl|Artist|ObjectName|Restrictions|Assessments',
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
        restrictions: v('Restrictions'), assessments: v('Assessments'), author: cleanAuthor(v('Artist')),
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
  const data = await api(COMMONS, { action: 'query', list: 'search', srnamespace: '6', srlimit: '50', srsearch: `${ASSESSED} nearcoord:${km}km,${lat.toFixed(4)},${lon.toFixed(4)} filemime:image/jpeg` });
  return (data?.query?.search ?? []).map((s: { title: string }) => s.title);
}

const looksLikePhoto = (title: string) => /\.jpe?g$/i.test(title);

function score(c: Omit<Candidate, 'score'>): number {
  let s = 0;
  if (/featured/i.test(c.assessments)) s += 30;
  if (/quality/i.test(c.assessments)) s += 20;
  if (/valued/i.test(c.assessments)) s += 8;
  if (c.via === 'wikidata') s += 25;
  if (c.distM != null) s += Math.max(0, 6 - c.distM / 250);
  if (c.width >= 3000) s += 3;
  const aspect = c.width / c.height;
  if (aspect >= 1.4 && aspect <= 1.85) s += 3;
  return Math.round(s * 10) / 10;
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
  for (const [lon, lat] of samplePoints(sections, 7000, 22)) {
    for (const t of await assessedNear(lat, lon, 8)) if (looksLikePhoto(t)) found.set(t, 'assessed');
    for (const t of await geosearch(lat, lon, 1500, 60)) if (looksLikePhoto(t) && !found.has(t)) found.set(t, 'near');
  }
  const info = await details([...found.keys()].slice(0, 600));
  const out: Candidate[] = [];
  for (const [title, d] of info) {
    if (d.lat == null || d.lon == null || !usablePhoto(d)) continue;
    const distM = Math.round(Math.min(...sections.map((line) => distanceToLineMeters([d.lon!, d.lat!], line))));
    if (distM > 1500) continue; // not taken on the route
    const c = { ...d, distM, via: found.get(title) ?? 'near' };
    out.push({ ...c, score: score(c) });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 8);
}

async function wikidataPicture(name: string, at: { lat: number; lon: number }): Promise<string | null> {
  const search = await api(WIKIDATA, { action: 'wbsearchentities', search: name, language: 'en', type: 'item', limit: '8' });
  const ids: string[] = (search?.search ?? []).map((s: { id: string }) => s.id);
  if (!ids.length) return null;
  const got = await api(WIKIDATA, { action: 'wbgetentities', ids: ids.join('|'), props: 'claims' });
  let best: { file: string; d: number } | null = null;
  for (const id of ids) {
    const claims = got?.entities?.[id]?.claims ?? {};
    const co = claims.P625?.[0]?.mainsnak?.datavalue?.value;
    const file = claims.P18?.[0]?.mainsnak?.datavalue?.value;
    if (!co || typeof file !== 'string') continue;
    const d = haversineMeters([at.lon, at.lat], [co.longitude, co.latitude]);
    // The same name and the same spot: this is the city, not a namesake.
    if (d < 30_000 && (!best || d < best.d)) best = { file: `File:${file}`, d };
  }
  return best?.file ?? null;
}

async function forCity(slug: string, name: string): Promise<Candidate[]> {
  const at = cityCoords(slug);
  if (!at) return [];
  const found = new Map<string, string>();
  const own = await wikidataPicture(name, at);
  if (own) found.set(own.replace(/_/g, ' '), 'wikidata');
  for (const t of await assessedNear(at.lat, at.lon, 5)) if (looksLikePhoto(t) && !found.has(t)) found.set(t, 'assessed');
  for (const t of await geosearch(at.lat, at.lon, 3000, 80)) if (looksLikePhoto(t) && !found.has(t)) found.set(t, 'near');
  const info = await details([...found.keys()].slice(0, 200));
  const out: Candidate[] = [];
  for (const [title, d] of info) {
    if (!usablePhoto(d)) continue;
    const via = found.get(title) ?? 'near';
    const distM = d.lat != null && d.lon != null ? Math.round(haversineMeters([at.lon, at.lat], [d.lon, d.lat])) : null;
    if (via !== 'wikidata' && (distM == null || distM > 5000)) continue;
    const c = { ...d, distM, via };
    out.push({ ...c, score: score(c) });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 8);
}

async function main() {
  const [kind, ...slugs] = process.argv.slice(2);
  mkdirSync('map-build/photos', { recursive: true });
  const all: Record<string, Candidate[]> = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
  const want = (k: string, slug: string) => (!kind || kind === k) && (slugs.length === 0 || slugs.includes(slug));
  for (const t of TREKS) {
    if (!want('trek', t.slug)) continue;
    all[`trek:${t.slug}`] = await forTrek(t.slug);
    console.log(`trek ${t.slug}: ${all[`trek:${t.slug}`].length}`);
    writeFileSync(OUT, JSON.stringify(all, null, 1));
  }
  for (const c of ALL_CITIES) {
    if (!want('city', c.slug)) continue;
    all[`city:${c.slug}`] = await forCity(c.slug, c.name);
    console.log(`city ${c.slug}: ${all[`city:${c.slug}`].length}${all[`city:${c.slug}`][0]?.via === 'wikidata' ? ' (wikidata)' : ''}`);
    writeFileSync(OUT, JSON.stringify(all, null, 1));
  }
}

main();

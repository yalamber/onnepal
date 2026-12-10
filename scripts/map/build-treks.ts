/**
 * Builds the trek pages' data from the hiking routes fetch-overlays.ts saved:
 *   src/lib/treks/index.json               facts and profile samples (imported by pages)
 *   public/map-assets/treks/<slug>.json    geometry (read by the map and the downloads)
 *   public/map-assets/places.json          trek entries gain `slug`
 *
 * Run after fetch-overlays.ts:  npx --yes tsx scripts/map/build-treks.ts
 * Both outputs are committed: deploying the code is all it takes.
 *
 * Source: OpenStreetMap hiking route relations (ODbL); heights from the AWS
 * terrain tiles (terrarium), cached under map-build/dem-cache/.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import type { Feature, FeatureCollection, MultiLineString, MultiPolygon, Polygon } from 'geojson';
import { haversineMeters, lineLengthMeters, type LngLat } from '../../src/lib/map/geo';
import { densify, profileStats, sampleElevations, type Raster } from '../../src/lib/map/elevation';
import { encodePolyline } from '../../src/lib/map/hash';
import { simplifyLine } from '../../src/lib/map/saved-routes';
import { DEM_TILES } from '../../src/lib/map/style';
import { pointInNepal } from '../../src/lib/open-data-extra';
import type { Place } from '../../src/lib/map/search';
import { completeness, joinPieces, shareInside } from '../../src/lib/treks/join';
import { assignSlugs, containing, passesThrough, sampleProfile, type NamedArea } from '../../src/lib/treks/facts';
import { decodePng } from '../../src/lib/treks/png';
import type { TrekEntry, TrekGeometry, TrekIndex } from '../../src/lib/treks/types';

const BUILD = new URL('../../map-build/', import.meta.url);
const GEOMETRY = new URL('../../public/map-assets/treks/', import.meta.url);
const INDEX = new URL('../../src/lib/treks/index.json', import.meta.url);
const IDS = new URL('../../src/lib/treks/ids.json', import.meta.url);
const PLACES = new URL('../../public/map-assets/places.json', import.meta.url);
const CURATION = new URL('./trek-curation.json', import.meta.url);
const UA = { 'User-Agent': 'OnNepalBot/1.0 (+https://onnepal.com/about)' };

const MIN_KM = 3;
const MIN_INSIDE = 0.9;
const DEM_ZOOM = 12;
const SAMPLE_STEP_M = 50;
const PROFILE_POINTS = 120;
const SIMPLIFY_DEG = 1.4e-5; // about 1.5 m: removes only redundant points, so lengths stay true to the mapped line

type Rule = { exclude?: string; name?: string; partial?: boolean };
type Curation = Record<string, Rule | string | Record<string, { name: string; members: number[] }>> & { superroutes?: Record<string, { name: string; members: number[] }> };

const readJson = <T,>(url: URL): T => JSON.parse(readFileSync(url, 'utf8')) as T;

function areas(file: string, nameOf: (p: Record<string, unknown>) => string): NamedArea[] {
  const fc = readJson<FeatureCollection<Polygon | MultiPolygon>>(new URL(file, BUILD));
  return fc.features.map((f) => ({
    name: nameOf((f.properties ?? {}) as Record<string, unknown>),
    rings: (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) as LngLat[][][],
  }));
}

// ---- terrain tiles: fetched once each, a few at a time, cached on disk ------
const cacheDir = new URL('dem-cache/', BUILD);
let running = 0;
const waiting: Array<() => void> = [];
async function limited<T>(task: () => Promise<T>): Promise<T> {
  if (running >= 4) await new Promise<void>((go) => waiting.push(go));
  running++;
  try {
    return await task();
  } finally {
    running--;
    waiting.shift()?.();
  }
}
const rasters = new Map<string, Promise<Raster>>();
function getTile(z: number, x: number, y: number): Promise<Raster> {
  const key = `${z}-${x}-${y}`;
  let hit = rasters.get(key);
  if (!hit) {
    hit = limited(async () => {
      const file = new URL(`${key}.png`, cacheDir);
      let bytes: Uint8Array | null = existsSync(file) ? new Uint8Array(readFileSync(file)) : null;
      for (let attempt = 0; !bytes && attempt < 2; attempt++) {
        try {
          const res = await fetch(DEM_TILES.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y)), { headers: UA, signal: AbortSignal.timeout(20_000) });
          if (res.ok) {
            bytes = new Uint8Array(await res.arrayBuffer());
            writeFileSync(file, bytes);
          }
        } catch {
          // try once more, then give up on this tile
        }
      }
      if (!bytes) throw new Error(`terrain tile ${key} unavailable`);
      const png = decodePng(bytes);
      return { width: png.width, height: png.height, data: new Uint8ClampedArray(png.data.buffer, png.data.byteOffset, png.data.length) };
    });
    rasters.set(key, hit);
  }
  return hit;
}

const r5 = (n: number) => Math.round(n * 1e5) / 1e5;
const km1 = (m: number) => Math.round(m / 100) / 10;

async function main() {
  mkdirSync(cacheDir, { recursive: true });
  mkdirSync(GEOMETRY, { recursive: true });

  const curation = readJson<Curation>(CURATION);
  const rule = (id: number) => {
    const c = curation[String(id)];
    return typeof c === 'object' ? (c as Rule) : {};
  };
  const previous: Record<number, string> = {};
  if (existsSync(INDEX)) for (const t of readJson<TrekIndex>(INDEX).treks) previous[t.osmId] = t.slug;

  const districts = areas('districts.geojson', (p) => String(p.name));
  const provinceOf = new Map(readJson<FeatureCollection>(new URL('districts.geojson', BUILD)).features.map((f) => [String(f.properties?.name), String(f.properties?.province)]));
  const parks = areas('protected.geojson', (p) => String(p.name));
  const locals = areas('locallevels.geojson', (p) => `${p.name} ${p.type}, ${p.district}`);

  const source = readJson<FeatureCollection<MultiLineString>>(new URL('treks.geojson', BUILD));
  const dropped: string[] = [];
  const kept: Array<{ osmId: number; name: string; nameNe?: string; memberIds?: number[]; sections: LngLat[][] }> = [];
  const byId = new Map(source.features.map((f) => [Number(f.properties?.osm_id), f as Feature<MultiLineString>]));
  // Named relations, then the hand-listed routes of routes (whose legs are unnamed relations).
  const candidates: Array<{ osmId: number; rawName: string; nameNe?: string; memberIds?: number[]; parts: LngLat[][] }> = [];
  for (const f of source.features) {
    const rawName = (f.properties?.name as string | null) ?? null;
    if (!rawName) continue; // an unnamed relation is at most a leg of a superroute
    candidates.push({ osmId: Number(f.properties?.osm_id), rawName, nameNe: (f.properties?.name_ne as string | null) ?? undefined, parts: f.geometry.coordinates as LngLat[][] });
  }
  for (const [id, sr] of Object.entries(curation.superroutes ?? {})) {
    const missing = sr.members.filter((m) => !byId.has(m));
    if (missing.length) { dropped.push(`${sr.name} (${id}): legs missing from treks.geojson: ${missing.join(', ')}`); continue; }
    candidates.push({ osmId: Number(id), rawName: sr.name, memberIds: sr.members, parts: sr.members.flatMap((m) => byId.get(m)!.geometry.coordinates as LngLat[][]) });
  }
  for (const { osmId, rawName, nameNe, memberIds, parts } of candidates) {
    const c = rule(osmId);
    if (c.exclude) { dropped.push(`${rawName} (${osmId}): ${c.exclude}`); continue; }
    // Simplified first: every figure on the page is then of the line that is shipped.
    const sections = joinPieces(parts).map((sec) => simplifyLine(sec, SIMPLIFY_DEG)).sort((a, b) => lineLengthMeters(b) - lineLengthMeters(a));
    const lengthM = sections.reduce((s, l) => s + lineLengthMeters(l), 0);
    if (lengthM < MIN_KM * 1000) { dropped.push(`${rawName} (${osmId}): only ${km1(lengthM)} km mapped`); continue; }
    const inside = shareInside(sections, pointInNepal);
    if (inside < MIN_INSIDE) { dropped.push(`${rawName} (${osmId}): ${Math.round(inside * 100)}% inside Nepal`); continue; }
    kept.push({ osmId, name: c.name ?? rawName, nameNe, memberIds, sections });
  }

  const slugs = assignSlugs(kept.map((k) => ({ osmId: k.osmId, name: k.name })), previous);
  const treks: TrekEntry[] = [];
  for (const k of kept) {
    const slug = slugs[k.osmId];
    const lengths = k.sections.map(lineLengthMeters);
    // Heights: every section sampled about every 50 m.
    let high: number | null = null;
    let low: number | null = null;
    let climb: number | null = 0;
    let descent: number | null = 0;
    let profile: Array<[number, number]> = [];
    for (const [i, original] of k.sections.entries()) {
      let section = original;
      let samples = densify(section, SAMPLE_STEP_M, 100_000);
      let elev = await sampleElevations(samples.map((s) => s.pt), getTile, DEM_ZOOM);
      // A single-line trek is stored from its lower end, the way most are
      // walked, so "climb" and the profile read the usual way round.
      const known = elev.filter((v) => !Number.isNaN(v));
      if (k.sections.length === 1 && known.length > 1 && known[0] > known[known.length - 1] + 50) {
        section = [...original].reverse();
        k.sections[i] = section;
        samples = densify(section, SAMPLE_STEP_M, 100_000);
        elev = await sampleElevations(samples.map((s) => s.pt), getTile, DEM_ZOOM);
      }
      if (elev.every((v) => Number.isNaN(v))) { climb = descent = null; continue; }
      const stats = profileStats(elev, 7);
      high = high == null ? stats.max : Math.max(high, stats.max);
      low = low == null ? stats.min : Math.min(low, stats.min);
      if (climb != null && descent != null) { climb += stats.ascent; descent += stats.descent; }
      if (i === 0) {
        const ok = samples.map((s, j) => ({ d: s.dist, e: elev[j] })).filter((p) => !Number.isNaN(p.e));
        profile = sampleProfile(ok.map((p) => p.d), ok.map((p) => p.e), PROFILE_POINTS);
      }
    }
    if (high == null) climb = descent = null;

    const longest = k.sections[0]; // read after the heights pass, which may have turned it round
    const passed = passesThrough(k.sections, districts);
    const mid = longest[Math.floor(longest.length / 2)];
    let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
    for (const sec of k.sections) for (const [x, y] of sec) { if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y; }

    const c = rule(k.osmId);
    treks.push({
      slug, osmId: k.osmId, name: k.name, ...(k.nameNe ? { nameNe: k.nameNe } : {}), ...(k.memberIds ? { memberIds: k.memberIds } : {}),
      lengthKm: km1(lengths.reduce((a, b) => a + b, 0)),
      sections: k.sections.length,
      longestKm: km1(lengths[0]),
      completeness: completeness(k.sections),
      ...(c.partial ? { partial: true } : {}),
      highM: high == null ? null : Math.round(high),
      lowM: low == null ? null : Math.round(low),
      climbM: climb == null ? null : Math.round(climb),
      descentM: descent == null ? null : Math.round(descent),
      districts: passed,
      provinces: [...new Set(passed.map((d) => provinceOf.get(d)).filter((p): p is string => !!p))],
      protectedAreas: passesThrough(k.sections, parks),
      start: containing(longest[0], locals),
      end: haversineMeters(longest[0], longest[longest.length - 1]) < 200 ? containing(longest[0], locals) : containing(longest[longest.length - 1], locals),
      bbox: [r5(w), r5(s), r5(e), r5(n)],
      mid: [r5(mid[0]), r5(mid[1])],
      profile,
    });

    const geometry: TrekGeometry = { sections: k.sections.map((sec) => encodePolyline(sec)) };
    writeFileSync(new URL(`${slug}.json`, GEOMETRY), JSON.stringify(geometry));
  }

  // Remove geometry files of treks that no longer have a page.
  const wanted = new Set(treks.map((t) => `${t.slug}.json`));
  for (const file of readdirSync(GEOMETRY)) if (file.endsWith('.json') && !wanted.has(file)) rmSync(new URL(file, GEOMETRY));

  treks.sort((a, b) => b.lengthKm - a.lengthKm);
  const index: TrekIndex = { built: new Date().toISOString().slice(0, 10), treks };
  writeFileSync(INDEX, JSON.stringify(index));

  // OpenStreetMap id → page, for the map's popups (small: the map does not load the whole index).
  const ids: Record<string, [string, string]> = {};
  // A shared leg goes to the trek with the lower relation id (Everest Base Camp before Three Passes).
  for (const t of [...treks].sort((a, b) => a.osmId - b.osmId)) for (const id of t.memberIds ?? []) ids[id] ??= [t.slug, t.name];
  for (const t of treks) ids[t.osmId] = [t.slug, t.name];
  writeFileSync(IDS, JSON.stringify(ids));

  // The search index: each trek entry learns its page.
  const superNames = new Set(treks.filter((t) => t.memberIds).map((t) => t.name));
  const places = readJson<Place[]>(PLACES).filter((p) => !(p.kind === 'trek' && superNames.has(p.name)));
  // Routes of routes are not in fetch-overlays' search entries: add them.
  for (const t of treks.filter((x) => x.memberIds)) {
    places.push({ name: t.name, kind: 'trek', lon: t.mid[0], lat: t.mid[1], bbox: t.bbox, detail: `Trek · ${t.lengthKm} km`, slug: t.slug });
  }
  for (const p of places) {
    if (p.kind !== 'trek' || superNames.has(p.name)) continue;
    delete p.slug;
    const same = treks.filter((t) => t.name === p.name || source.features.some((f) => f.properties?.name === p.name && Number(f.properties?.osm_id) === t.osmId));
    const best = same.sort((a, b) => haversineMeters(a.mid, [p.lon, p.lat]) - haversineMeters(b.mid, [p.lon, p.lat]))[0];
    if (best) p.slug = best.slug;
  }
  writeFileSync(PLACES, JSON.stringify(places));

  for (const t of treks) console.log(`  ${t.slug.padEnd(44)} ${String(t.lengthKm).padStart(6)} km  ${String(t.sections).padStart(2)} sec  ${t.completeness.padEnd(11)} high ${t.highM ?? '—'}`);
  console.log(`\n${treks.length} treks written; index ${Math.round(JSON.stringify(index).length / 1024)} KB`);
  console.log(`\nDropped (${dropped.length}):\n  ${dropped.join('\n  ')}`);
}

void main();

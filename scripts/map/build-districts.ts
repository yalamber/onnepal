/**
 * Facts for each district page, from the same files the map is built from:
 *   - its local levels (Open Knowledge Nepal boundaries, MIT)
 *   - how many hospitals, clinics, pharmacies, banks, cash machines, petrol
 *     pumps and police posts OpenStreetMap has inside it (ODbL; not a
 *     complete count of any of them)
 *   - its extent and a simplified outline for the page's map
 * Writes src/lib/districts/index.json (committed; imported by pages),
 * src/lib/hospitals/index.json (the hospitals by name and district),
 * public/map-assets/provinces/<slug>.json (province outlines) and
 * public/map-assets/districts/<slug>.json (the outline; fetched by the
 * browser, never imported). Population and area are not here: they are in
 * src/lib/population (UNFPA). Treks and towns are joined on the page.
 * Protected areas are not listed: the boundary files hold only the parts of
 * some parks that lie outside any local level (no Sagarmatha, no Annapurna),
 * so a list from them would say most districts have none. Nor is a highest
 * summit named: borders follow ridges, and the peak data lacks some summits
 * on the international border (Kangchenjunga), so the answer would be wrong
 * for the very districts where it matters most.
 *
 * Run after fetch-overlays.ts:  npx --yes tsx scripts/map/build-districts.ts
 */
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import type { FeatureCollection, MultiPolygon, Point, Polygon } from 'geojson';
import { encodePolyline } from '../../src/lib/map/hash';
import type { LngLat } from '../../src/lib/map/geo';
import { districtSlug, LOCAL_LEVEL_TYPES, type DistrictFacts } from '../../src/lib/districts/rules';

const BUILD = new URL('../../map-build/', import.meta.url);
const OUT = new URL('../../src/lib/districts/index.json', import.meta.url);
const OUTLINES = new URL('../../public/map-assets/districts/', import.meta.url);
const HOSPITALS = new URL('../../src/lib/hospitals/index.json', import.meta.url);
const PROVINCE_OUTLINES = new URL('../../public/map-assets/provinces/', import.meta.url);

type Area = FeatureCollection<Polygon | MultiPolygon>['features'][number];
const read = <T,>(name: string): T => JSON.parse(readFileSync(new URL(name, BUILD), 'utf8')) as T;
const rings = (f: Area) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) as LngLat[][][];

function inRing(pt: LngLat, ring: LngLat[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const within = (f: Area, pt: LngLat) => rings(f).some((poly) => inRing(pt, poly[0]) && !poly.slice(1).some((hole) => inRing(pt, hole)));

/** Douglas–Peucker, in degrees: enough for an outline drawn a few hundred pixels wide. */
function simplify(line: LngLat[], tolerance: number): LngLat[] {
  if (line.length < 3) return line;
  const keep = new Uint8Array(line.length);
  keep[0] = keep[line.length - 1] = 1;
  const stack: Array<[number, number]> = [[0, line.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = line[a];
    const [bx, by] = line[b];
    const len = Math.hypot(bx - ax, by - ay) || 1e-12;
    let far = -1;
    let most = tolerance;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((by - ay) * line[i][0] - (bx - ax) * line[i][1] + bx * ay - by * ax) / len;
      if (d > most) { most = d; far = i; }
    }
    if (far > 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return line.filter((_, i) => keep[i]);
}

/** A closed ring has no first-to-last line to measure from: simplified as two halves, split at its farthest point. */
function simplifyRing(ring: LngLat[], tolerance: number): LngLat[] {
  if (ring.length < 8) return ring;
  let far = 1;
  for (let i = 1; i < ring.length - 1; i++) if (Math.hypot(ring[i][0] - ring[0][0], ring[i][1] - ring[0][1]) > Math.hypot(ring[far][0] - ring[0][0], ring[far][1] - ring[0][1])) far = i;
  return [...simplify(ring.slice(0, far + 1), tolerance), ...simplify(ring.slice(far), tolerance).slice(1)];
}

function main() {
  const districts = read<FeatureCollection<Polygon | MultiPolygon>>('districts.geojson').features;
  const locals = read<FeatureCollection<Polygon | MultiPolygon>>('locallevels.geojson').features;
  const points = (name: string) => read<FeatureCollection<Point>>(name).features.map((f) => ({ at: f.geometry.coordinates as LngLat, p: (f.properties ?? {}) as Record<string, unknown> }));
  const health = points('health.geojson');
  const essentials = points('essentials.geojson');

  mkdirSync(OUTLINES, { recursive: true });
  for (const old of readdirSync(OUTLINES)) if (old.endsWith('.json')) rmSync(new URL(old, OUTLINES));

  const typeRank = (t: string) => { const i = LOCAL_LEVEL_TYPES.indexOf(t as (typeof LOCAL_LEVEL_TYPES)[number]); return i < 0 ? LOCAL_LEVEL_TYPES.length : i; };
  const out: DistrictFacts[] = [];
  const hospitals: Array<{ name: string; nameNe?: string; lat: number; lon: number; district: string }> = [];
  for (const d of districts) {
    const { name, province } = d.properties as { name: string; province: string };
    const outer = rings(d).map((poly) => poly[0]);
    const all = outer.flat();
    const bbox: [number, number, number, number] = [Math.min(...all.map((c) => c[0])), Math.min(...all.map((c) => c[1])), Math.max(...all.map((c) => c[0])), Math.max(...all.map((c) => c[1]))];
    const round5 = (n: number) => Math.round(n * 1e5) / 1e5;

    const localLevels = locals
      .filter((l) => (l.properties as { district?: string }).district === name)
      .map((l) => l.properties as { name: string; type: string })
      .map((l) => ({ name: l.name, type: l.type }))
      // Two local levels (Bansagadhi, Binayee Tribeni) are drawn in two pieces: listed once.
      .filter((l, i, list) => list.findIndex((o) => o.name === l.name && o.type === l.type) === i)
      .sort((a, b) => typeRank(a.type) - typeRank(b.type) || a.name.localeCompare(b.name));
    const odd = localLevels.find((l) => !LOCAL_LEVEL_TYPES.includes(l.type as (typeof LOCAL_LEVEL_TYPES)[number]));
    if (odd) throw new Error(`${name}: ${odd.name} is a "${odd.type}", not one of the four kinds of local level`);
    if (localLevels.length === 0) throw new Error(`${name} has no local levels: the names in the two boundary files do not match`);

    const inBox = (at: LngLat) => at[0] >= bbox[0] && at[0] <= bbox[2] && at[1] >= bbox[1] && at[1] <= bbox[3];
    const here = <T extends { at: LngLat }>(list: T[]) => list.filter((x) => inBox(x.at) && within(d, x.at));
    const count = (list: Array<{ p: Record<string, unknown> }>, type: string) => list.filter((x) => x.p.type === type).length;
    const h = here(health);
    const e = here(essentials);

    // The hospitals by name, for the directory (src/lib/hospitals). What makes one a hospital is `healthType`'s rule.
    for (const x of h) {
      if (x.p.type !== 'hospital') continue;
      const called = typeof x.p.name === 'string' && x.p.name.trim() ? x.p.name.trim() : typeof x.p.name_ne === 'string' ? x.p.name_ne.trim() : '';
      if (!called) continue;
      const ne = typeof x.p.name_ne === 'string' && x.p.name_ne.trim() && x.p.name_ne.trim() !== called ? x.p.name_ne.trim() : undefined;
      hospitals.push({ name: called.slice(0, 120), ...(ne ? { nameNe: ne.slice(0, 120) } : {}), lat: Math.round(x.at[1] * 1e5) / 1e5, lon: Math.round(x.at[0] * 1e5) / 1e5, district: name });
    }

    const slug = districtSlug(name);
    out.push({
      slug, name, province,
      bbox: bbox.map(round5) as DistrictFacts['bbox'],
      localLevels,
      mapped: { hospitals: count(h, 'hospital'), clinics: count(h, 'clinic'), pharmacies: count(e, 'pharmacy'), banks: count(e, 'bank'), atms: count(e, 'atm'), fuel: count(e, 'fuel'), police: count(e, 'police') },
    });
    // About 100 m: a few hundred points for the largest district.
    writeFileSync(new URL(`${slug}.json`, OUTLINES), JSON.stringify({ sections: outer.map((ring) => encodePolyline(simplifyRing(ring, 0.001))) }));
  }
  out.sort((a, b) => a.name.localeCompare(b.name));
  if (out.length !== 77 || new Set(out.map((d) => d.slug)).size !== 77) throw new Error(`Expected 77 districts with distinct addresses, got ${out.length}`);
  const levels = out.reduce((a, d) => a + d.localLevels.length, 0);
  if (levels !== 753) throw new Error(`Expected Nepal's 753 local levels, got ${levels}`);
  mkdirSync(new URL('.', OUT), { recursive: true });
  writeFileSync(OUT, `${JSON.stringify({ built: new Date().toISOString().slice(0, 10), districts: out })}\n`);
  // The provinces' outlines, for their pages' maps (about 300 m: a province is drawn smaller than a district).
  mkdirSync(PROVINCE_OUTLINES, { recursive: true });
  const provinces = read<FeatureCollection<Polygon | MultiPolygon>>('provinces.geojson').features;
  if (provinces.length !== 7) throw new Error(`Expected 7 provinces, got ${provinces.length}`);
  for (const p of provinces) {
    const name = (p.properties as { name: string }).name;
    if (!out.some((d) => d.province === name)) throw new Error(`No district says it is in ${name}: the province names in the two files do not match`);
    writeFileSync(new URL(`${districtSlug(name)}.json`, PROVINCE_OUTLINES), JSON.stringify({ sections: rings(p).map((poly) => encodePolyline(simplifyRing(poly[0], 0.003))) }));
  }

  hospitals.sort((a, b) => a.district.localeCompare(b.district) || a.name.localeCompare(b.name));
  if (hospitals.length < 500) throw new Error(`Only ${hospitals.length} named hospitals: the health file looks wrong, nothing written for them`);
  mkdirSync(new URL('.', HOSPITALS), { recursive: true });
  writeFileSync(HOSPITALS, `${JSON.stringify({ built: new Date().toISOString().slice(0, 10), hospitals })}\n`);
  console.log(`77 districts, ${levels} local levels, ${hospitals.length} named hospitals`);
}

main();

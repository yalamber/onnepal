/**
 * Facts for each Nepal city page, from where the city is (CITY_COORDS in
 * src/lib/nepal-cities.ts, placed by hand):
 *   - municipality, district, province (local-level boundaries)
 *   - elevation at that point (terrain tiles)
 *   - the treks whose mapped line comes within 40 km (trek geometry files)
 * Writes src/lib/city-facts.json, which is committed.
 *
 * Run after fetch-overlays.ts and build-treks.ts:
 *   npx --yes tsx scripts/map/build-city-facts.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import type { FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import { sampleElevations } from '../../src/lib/map/elevation';
import { haversineMeters, type LngLat } from '../../src/lib/map/geo';
import { decodePolyline } from '../../src/lib/map/hash';
import { NEPAL_CITIES, cityCoords } from '../../src/lib/nepal-cities';
import type { TrekGeometry, TrekIndex } from '../../src/lib/treks/types';
import { getTile } from './dem-tiles';

const BUILD = new URL('../../map-build/', import.meta.url);
const OUT = new URL('../../src/lib/city-facts.json', import.meta.url);
const TREK_INDEX = new URL('../../src/lib/treks/index.json', import.meta.url);
const TREK_GEOMETRY = new URL('../../public/map-assets/treks/', import.meta.url);
const NEAR_KM = 40;

type Area = FeatureCollection<Polygon | MultiPolygon>['features'][number];

function inRing(pt: LngLat, ring: LngLat[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function within(f: Area, pt: LngLat): boolean {
  const polys = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) as LngLat[][][];
  return polys.some((poly) => inRing(pt, poly[0]) && !poly.slice(1).some((hole) => inRing(pt, hole)));
}

/** Metres from a point to the nearest part of a line (segments, not just corners). */
function distanceToLine(pt: LngLat, line: LngLat[]): number {
  const kx = 111_320 * Math.cos((pt[1] * Math.PI) / 180);
  const ky = 110_540;
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const ax = (line[i - 1][0] - pt[0]) * kx;
    const ay = (line[i - 1][1] - pt[1]) * ky;
    const bx = (line[i][0] - pt[0]) * kx;
    const by = (line[i][1] - pt[1]) * ky;
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
    const d = Math.hypot(ax + t * dx, ay + t * dy);
    if (d < best) best = d;
  }
  return best;
}

async function main() {
  const read = <T,>(url: URL): T => JSON.parse(readFileSync(url, 'utf8')) as T;
  const districts = read<FeatureCollection<Polygon | MultiPolygon>>(new URL('districts.geojson', BUILD)).features;
  const locals = read<FeatureCollection<Polygon | MultiPolygon>>(new URL('locallevels.geojson', BUILD)).features;
  const treks = read<TrekIndex>(TREK_INDEX).treks.map((t) => ({
    slug: t.slug,
    bbox: t.bbox,
    sections: read<TrekGeometry>(new URL(`${t.slug}.json`, TREK_GEOMETRY)).sections.map((s) => decodePolyline(s)),
  }));

  const out: Record<string, { municipality: string | null; district: string; province: string; elevationM: number | null; near: Array<[string, number]> }> = {};
  for (const city of NEPAL_CITIES) {
    const c = cityCoords(city.slug);
    if (!c) throw new Error(`${city.slug} has no entry in CITY_COORDS (src/lib/nepal-cities.ts): place it by hand`);
    const pt: LngLat = [c.lon, c.lat];
    const hit = locals.find((f) => within(f, pt));
    // A few places (Lumbini's development area) are in no local level: fall back to the district.
    const inDistrict = hit ? null : districts.find((f) => within(f, pt));
    if (!hit && !inDistrict) throw new Error(`${city.slug} at ${c.lat}, ${c.lon} is not inside Nepal's boundaries: check its coordinates`);
    const [elev] = await sampleElevations([pt], getTile, 12);
    const elevationM = Number.isNaN(elev) ? null : Math.round(elev);

    // Treks whose line (not just its bounding box) comes within NEAR_KM.
    const near: Array<[string, number]> = [];
    for (const t of treks) {
      const [w, s, e, n] = t.bbox;
      const boxKm = haversineMeters(pt, [Math.min(e, Math.max(w, pt[0])), Math.min(n, Math.max(s, pt[1]))]) / 1000;
      if (boxKm > NEAR_KM) continue; // the line cannot be nearer than its box
      const km = Math.min(...t.sections.map((sec) => distanceToLine(pt, sec))) / 1000;
      if (km <= NEAR_KM) near.push([t.slug, Math.round(km)]);
    }
    near.sort((a, b) => a[1] - b[1]);

    const p = (hit ?? inDistrict)!.properties as { name: string; type?: string; district?: string; province: string };
    out[city.slug] = hit
      ? { municipality: `${p.name} ${p.type}`, district: String(p.district), province: p.province, elevationM, near: near.slice(0, 8) }
      : { municipality: null, district: p.name, province: p.province, elevationM, near: near.slice(0, 8) };
  }
  writeFileSync(OUT, JSON.stringify(out));
  console.log(`${Object.keys(out).length} of ${NEPAL_CITIES.length} cities written`);
}

void main();

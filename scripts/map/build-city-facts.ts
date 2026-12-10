/**
 * Where each Nepal city is and how high: municipality, district, province
 * (from the local-level boundaries) and elevation (from the terrain tiles).
 * Writes src/lib/city-facts.json, which is committed.
 *
 * Run after fetch-overlays.ts:  npx --yes tsx scripts/map/build-city-facts.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import type { FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import { sampleElevations } from '../../src/lib/map/elevation';
import type { LngLat } from '../../src/lib/map/geo';
import { NEPAL_CITIES, cityCoords } from '../../src/lib/nepal-cities';
import { getTile } from './dem-tiles';

const BUILD = new URL('../../map-build/', import.meta.url);
const OUT = new URL('../../src/lib/city-facts.json', import.meta.url);

function inRing(pt: LngLat, ring: LngLat[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

type Area = FeatureCollection<Polygon | MultiPolygon>['features'][number];
function within(f: Area, pt: LngLat): boolean {
  const polys = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) as LngLat[][][];
  return polys.some((poly) => inRing(pt, poly[0]) && !poly.slice(1).some((hole) => inRing(pt, hole)));
}

/** A point inside the area near its middle: the mean of the outline, or a vertex if that falls outside. */
function middleOf(f: Area): LngLat {
  const ring = ((f.geometry.type === 'Polygon' ? f.geometry.coordinates : f.geometry.coordinates[0])[0]) as LngLat[];
  const mean: LngLat = [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length];
  return within(f, mean) ? mean : ring[0];
}

async function main() {
  const districts = (JSON.parse(readFileSync(new URL('districts.geojson', BUILD), 'utf8')) as FeatureCollection<Polygon | MultiPolygon>).features;
  const locals = (JSON.parse(readFileSync(new URL('locallevels.geojson', BUILD), 'utf8')) as FeatureCollection<Polygon | MultiPolygon>).features;
  const out: Record<string, { municipality: string | null; district: string; province: string; elevationM: number | null; at?: [number, number] }> = {};
  const hand = readFileSync(new URL('../../src/lib/nepal-cities.ts', import.meta.url), 'utf8');
  for (const city of NEPAL_CITIES) {
    // Hand-placed in nepal-cities.ts, or the middle of the municipality of the same name.
    const placed = hand.includes(`'${city.slug}': { lat:`) ? cityCoords(city.slug) : null;
    let derivedAt: LngLat | null = null;
    if (!placed) {
      const name = city.name.toLowerCase();
      const exact = locals.filter((f) => String(f.properties?.name).toLowerCase() === name);
      const named = exact.length ? exact : locals.filter((f) => String(f.properties?.name).toLowerCase().startsWith(name));
      if (named.length !== 1) { console.log(`  ${city.slug}: no single municipality of that name (${named.length}); add it to CITY_COORDS`); continue; }
      derivedAt = middleOf(named[0]);
    }
    const pt: LngLat = placed ? [placed.lon, placed.lat] : derivedAt!;
    const hit = locals.find((f) => within(f, pt));
    // A few places (Lumbini's development area) are in no local level: fall back to the district.
    const inDistrict = hit ? null : districts.find((f) => within(f, pt));
    if (!hit && !inDistrict) { console.log(`  ${city.slug}: not inside any local level or district`); continue; }
    const [elev] = await sampleElevations([pt], getTile, 12);
    const elevationM = Number.isNaN(elev) ? null : Math.round(elev);
    if (hit) {
      const p = hit.properties as { name: string; type: string; district: string; province: string };
      out[city.slug] = { municipality: `${p.name} ${p.type}`, district: p.district, province: p.province, elevationM, ...(derivedAt ? { at: [Math.round(derivedAt[0] * 1e4) / 1e4, Math.round(derivedAt[1] * 1e4) / 1e4] as [number, number] } : {}) };
    } else {
      const p = inDistrict!.properties as { name: string; province: string };
      out[city.slug] = { municipality: null, district: p.name, province: p.province, elevationM };
    }
  }
  writeFileSync(OUT, JSON.stringify(out));
  console.log(`${Object.keys(out).length} of ${NEPAL_CITIES.length} cities written`);
}

void main();

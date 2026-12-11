/**
 * Writes the index the map's clicked-spot card reads to say what is nearest:
 * hospitals (map-build/health.geojson) and petrol pumps, cash machines,
 * banks, pharmacies and police (map-build/essentials.geojson), sorted into
 * half-degree squares under public/map-assets/nearby/ (committed), with
 * index.json listing the squares that exist. Run after fetch-overlays.ts:
 *   npx --yes tsx scripts/map/build-nearby.ts
 * Data: OpenStreetMap contributors (ODbL).
 */
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { packNearby, NEARBY_KINDS, type NearbyFeature } from '../../src/lib/map/nearby';

const BUILD = new URL('../../map-build/', import.meta.url);
const OUT = new URL('../../public/map-assets/nearby/', import.meta.url);

interface Point { geometry: { coordinates: [number, number] }; properties: { type?: string; name?: string | null; name_ne?: string | null } }
const read = (name: string): Point[] => (JSON.parse(readFileSync(new URL(name, BUILD), 'utf8')) as { features: Point[] }).features;

const features: NearbyFeature[] = [...read('health.geojson'), ...read('essentials.geojson')].map((f) => ({
  kind: f.properties.type ?? '',
  name: (f.properties.name ?? f.properties.name_ne ?? '').trim().slice(0, 80) || null,
  lng: f.geometry.coordinates[0],
  lat: f.geometry.coordinates[1],
}));

const cells = packNearby(features);
if (cells.size < 40) throw new Error(`Only ${cells.size} squares: the input looks wrong, nothing written.`);

mkdirSync(OUT, { recursive: true });
for (const old of readdirSync(OUT)) if (old.endsWith('.json')) rmSync(new URL(old, OUT));
let bytes = 0;
const counts = Object.fromEntries(NEARBY_KINDS.map((k) => [k, 0]));
for (const [id, cell] of cells) {
  const text = JSON.stringify(cell);
  bytes += text.length;
  for (const row of cell.f) counts[NEARBY_KINDS[row[0]]]++;
  writeFileSync(new URL(`${id}.json`, OUT), text);
}
writeFileSync(new URL('index.json', OUT), `${JSON.stringify({ built: new Date().toISOString().slice(0, 10), cells: [...cells.keys()].sort() })}\n`);
const biggest = [...cells].sort((a, b) => b[1].f.length - a[1].f.length)[0];
console.log(`${cells.size} squares, ${Math.round(bytes / 1024)} KB in all; the fullest (${biggest[0]}) has ${biggest[1].f.length} places.`, counts);

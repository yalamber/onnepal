/**
 * Downloads and prepares everything the map needs besides the basemap:
 *   map-build/{provinces,districts,locallevels,protected,labels,outline,
 *              treks,peaks,health,essentials}.geojson   → tippecanoe (build-tiles.sh)
 *   map-build/region.geojson                 → `pmtiles extract --region`
 *   public/map-assets/places.json            → the search index
 *
 * Sources: Open Knowledge Nepal local boundaries (MIT) and OpenStreetMap via
 * Overpass (ODbL). Run: npx --yes tsx scripts/map/fetch-overlays.ts
 * With `--only=essentials` or `--only=health` it fetches just that layer and
 * leaves the other files (and the search index) as they are.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { feature, merge } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, FeatureCollection, Geometry, MultiPolygon, Polygon, Position } from 'geojson';
import { overpassRoutesToGeoJSON, overpassPointsToGeoJSON, overpassEssentialsToGeoJSON } from '../../src/lib/map/overpass';
import { NEPAL_OUTLINE } from '../../src/lib/map/nepal-outline';
import { NEPAL_CITIES, cityCoords } from '../../src/lib/nepal-cities';
import type { Place } from '../../src/lib/map/search';

const OUT = new URL('../../map-build/', import.meta.url);
const PUBLIC = new URL('../../public/map-assets/', import.meta.url);
const UA = { 'User-Agent': 'OnNepalBot/1.0 (+https://onnepal.com/about)' };
const BOUNDARIES = 'https://raw.githubusercontent.com/openknowledgenp/localboundaries/HEAD/public/data';
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
const AREA = 'area["ISO3166-1"="NP"][admin_level=2]->.np;';

const PROVINCES: Record<number, string> = {
  1: 'Koshi', 2: 'Madhesh', 3: 'Bagmati', 4: 'Gandaki', 5: 'Lumbini', 6: 'Karnali', 7: 'Sudurpashchim',
};
const LOCAL_TYPES: Record<string, string> = {
  Gaunpalika: 'Rural Municipality',
  Nagarpalika: 'Municipality',
  Upamahanagarpalika: 'Sub-Metropolitan City',
  Mahanagarpalika: 'Metropolitan City',
};

const titleCase = (s: string) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
/** "NAWALPARASI_E" → "Nawalparasi East" (the 2015 split districts). */
const districtName = (raw: string) =>
  titleCase(raw.replace(/_E$/i, ' East').replace(/_W$/i, ' West'));
const r5 = (v: number) => Math.round(v * 1e5) / 1e5;

async function fetchTopo(level: string): Promise<FeatureCollection> {
  const res = await fetch(`${BOUNDARIES}/${level}/nepal.topojson`, { headers: UA });
  if (!res.ok) throw new Error(`${level} boundaries: ${res.status}`);
  const topo = (await res.json()) as Topology;
  const obj = Object.values(topo.objects)[0] as GeometryCollection;
  return feature(topo, obj) as FeatureCollection;
}

async function overpass(query: string): Promise<unknown> {
  let lastErr: unknown;
  for (const url of OVERPASS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { ...UA, 'Content-Type': 'application/x-www-form-urlencoded' },
          body: `data=${encodeURIComponent(query)}`,
          signal: AbortSignal.timeout(300_000),
        });
        if (!res.ok) throw new Error(`overpass ${res.status}`);
        return await res.json();
      } catch (err) {
        lastErr = err;
        await new Promise((r) => setTimeout(r, 5000));
      }
    }
  }
  throw lastErr;
}

function ringsOf(g: Geometry): Position[][] {
  if (g.type === 'Polygon') return [g.coordinates[0]];
  if (g.type === 'MultiPolygon') return g.coordinates.map((p) => p[0]);
  return [];
}

function ringArea(r: Position[]): number {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1];
  return a / 2;
}

/** Area-weighted centroid of the largest ring: a decent label point. */
function labelPoint(g: Geometry): [number, number] | null {
  const rings = ringsOf(g);
  if (rings.length === 0) return null;
  const ring = rings.sort((a, b) => Math.abs(ringArea(b)) - Math.abs(ringArea(a)))[0];
  const a = ringArea(ring);
  if (a === 0) return null;
  let cx = 0;
  let cy = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const f = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    cx += (ring[j][0] + ring[i][0]) * f;
    cy += (ring[j][1] + ring[i][1]) * f;
  }
  return [r5(cx / (6 * a)), r5(cy / (6 * a))];
}

function bboxOf(g: Geometry): [number, number, number, number] | undefined {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const ring of ringsOf(g)) {
    for (const [x, y] of ring) {
      if (x < w) w = x;
      if (x > e) e = x;
      if (y < s) s = y;
      if (y > n) n = y;
    }
  }
  return Number.isFinite(w) ? [r5(w), r5(s), r5(e), r5(n)] : undefined;
}

function pointInRing(lon: number, lat: number): boolean {
  let inside = false;
  for (let i = 0, j = NEPAL_OUTLINE.length - 1; i < NEPAL_OUTLINE.length; j = i++) {
    const [xi, yi] = NEPAL_OUTLINE[i];
    const [xj, yj] = NEPAL_OUTLINE[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Nepal plus a margin, as a union of 0.25° cells: keeps the basemap extract off most of India and Tibet. */
function buildRegion(): Feature<MultiPolygon> {
  const step = 0.25;
  const cells = new Set<string>();
  const key = (i: number, j: number) => `${i},${j}`;
  const mark = (lon: number, lat: number) => cells.add(key(Math.floor(lon / step), Math.floor(lat / step)));
  for (const [x, y] of NEPAL_OUTLINE) mark(x, y);
  for (let lon = 79.9; lon <= 88.3; lon += step / 2) {
    for (let lat = 26.2; lat <= 30.6; lat += step / 2) if (pointInRing(lon, lat)) mark(lon, lat);
  }
  // Cells touching the border already give up to ~25 km of context beyond it.
  const grown = cells;
  const coordinates = [...grown].map((c) => {
    const [i, j] = c.split(',').map(Number);
    const w = r5(i * step), s = r5(j * step), e = r5((i + 1) * step), n = r5((j + 1) * step);
    return [[[w, s], [e, s], [e, n], [w, n], [w, s]]];
  });
  return { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates } };
}

function write(name: string, data: unknown, dir = OUT) {
  writeFileSync(new URL(name, dir), JSON.stringify(data));
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  mkdirSync(PUBLIC, { recursive: true });
  const places: Place[] = [];
  const labels: Feature[] = [];
  const addLabel = (g: Geometry, level: string, name: string, extra: Record<string, unknown> = {}) => {
    const pt = labelPoint(g);
    if (pt) labels.push({ type: 'Feature', geometry: { type: 'Point', coordinates: pt }, properties: { level, name, ...extra } });
    return pt;
  };

  // ---- Boundaries ----------------------------------------------------------
  console.log('boundaries…');
  const [prov, dist, local] = await Promise.all([fetchTopo('province'), fetchTopo('district'), fetchTopo('local-level')]);

  const provinces = prov.features.map((f) => {
    const code = Number(f.properties?.PROVINCE);
    const name = PROVINCES[code] ?? String(f.properties?.PR_NAME ?? '').replace(/ Province$/, '');
    const pt = addLabel(f.geometry, 'province', name);
    if (pt) places.push({ name: `${name} Province`, kind: 'province', lon: pt[0], lat: pt[1], bbox: bboxOf(f.geometry) });
    return { ...f, properties: { name, code } };
  });

  const districts = dist.features.map((f) => {
    const name = districtName(String(f.properties?.DISTRICT ?? ''));
    const province = PROVINCES[Number(f.properties?.STATE_CODE)] ?? '';
    const pt = addLabel(f.geometry, 'district', name);
    if (pt) places.push({ name, kind: 'district', lon: pt[0], lat: pt[1], bbox: bboxOf(f.geometry), detail: `District · ${province}` });
    return { ...f, properties: { name, province } };
  });

  const locallevels: Feature[] = [];
  const protectedParts: Feature[] = [];
  const seenLocal = new Set<string>();
  for (const f of local.features) {
    const rawType = String(f.properties?.Type_GN ?? '');
    const name = String(f.properties?.GaPa_NaPa ?? '').trim();
    const district = districtName(String(f.properties?.DISTRICT ?? ''));
    const province = PROVINCES[Number(f.properties?.STATE_CODE)] ?? '';
    if (LOCAL_TYPES[rawType]) {
      const type = LOCAL_TYPES[rawType];
      locallevels.push({ ...f, properties: { name, type, district, province } });
      // A few local levels come as two pieces: label and index the first only.
      const id = `${name}|${district}`;
      if (seenLocal.has(id)) continue;
      seenLocal.add(id);
      const pt = addLabel(f.geometry, 'locallevel', name, { type });
      if (pt) places.push({ name, kind: 'locallevel', lon: pt[0], lat: pt[1], bbox: bboxOf(f.geometry), detail: `${type} · ${district}` });
    } else {
      protectedParts.push({ ...f, properties: { name, type: rawType, district } });
    }
  }
  // A park spanning several districts comes as several pieces: one label each park.
  const seenParks = new Set<string>();
  for (const f of protectedParts) {
    const name = String(f.properties?.name);
    if (seenParks.has(name)) continue;
    seenParks.add(name);
    const biggest = protectedParts
      .filter((p) => p.properties?.name === name)
      .sort((a, b) => Math.abs(ringArea(ringsOf(b.geometry)[0] ?? [])) - Math.abs(ringArea(ringsOf(a.geometry)[0] ?? [])))[0];
    addLabel(biggest.geometry, 'protected', name, { type: f.properties?.type });
  }

  // Precise national outline (the official 2020 map) as a line for all zooms.
  const res = await fetch(`${BOUNDARIES}/province/nepal.topojson`, { headers: UA });
  const topo = (await res.json()) as Topology;
  const merged = merge(topo, (Object.values(topo.objects)[0] as GeometryCollection).geometries as never);
  const outline: Feature = {
    type: 'Feature',
    properties: { name: 'Nepal' },
    geometry: { type: 'MultiLineString', coordinates: merged.coordinates.map((poly) => poly[0]) },
  };

  write('provinces.geojson', { type: 'FeatureCollection', features: provinces });
  write('districts.geojson', { type: 'FeatureCollection', features: districts });
  write('locallevels.geojson', { type: 'FeatureCollection', features: locallevels });
  write('protected.geojson', { type: 'FeatureCollection', features: protectedParts });
  write('labels.geojson', { type: 'FeatureCollection', features: labels });
  write('outline.geojson', { type: 'FeatureCollection', features: [outline] });
  write('region.geojson', buildRegion());
  console.log(`  ${provinces.length} provinces, ${districts.length} districts, ${locallevels.length} local levels, ${seenParks.size} protected areas`);

  // ---- OpenStreetMap ---------------------------------------------------------
  console.log('trekking routes…');
  const treks = overpassRoutesToGeoJSON(await overpass(`[out:json][timeout:240];${AREA}relation["route"="hiking"](area.np);out geom;`));
  for (const f of treks.features) {
    const name = f.properties?.name as string | null;
    if (!name) continue;
    const pts = f.geometry.coordinates.flat();
    const mid = pts[Math.floor(pts.length / 2)];
    const g: Polygon = { type: 'Polygon', coordinates: [pts] };
    places.push({
      name, nameNe: (f.properties?.name_ne as string | null) ?? undefined, kind: 'trek',
      lon: r5(mid[0]), lat: r5(mid[1]), bbox: bboxOf(g), detail: `Trek · ${f.properties?.length_km} km`,
    });
  }
  write('treks.geojson', treks);

  console.log('peaks…');
  const peaksAll = overpassPointsToGeoJSON(await overpass(`[out:json][timeout:240];${AREA}node["natural"="peak"](area.np);out;`), 'peak');
  const peaks = { ...peaksAll, features: peaksAll.features.filter((f) => f.properties?.name || f.properties?.ele != null) };
  for (const f of peaks.features) {
    const p = f.properties as { name: string | null; name_ne: string | null; ele: number | null };
    if (!p.name) continue;
    places.push({
      name: p.name, nameNe: p.name_ne ?? undefined, kind: 'peak',
      lon: r5(f.geometry.coordinates[0]), lat: r5(f.geometry.coordinates[1]),
      detail: p.ele != null ? `Peak · ${Math.round(p.ele).toLocaleString('en-US')} m` : 'Peak',
    });
  }
  write('peaks.geojson', peaks);

  const health = await fetchHealth();
  write('health.geojson', health);

  const essentials = await fetchEssentials();
  write('essentials.geojson', essentials);

  // ---- Cities (our own list) -------------------------------------------------
  for (const c of NEPAL_CITIES) {
    const at = cityCoords(c.slug);
    if (at) places.push({ name: c.name, kind: 'city', lon: at.lon, lat: at.lat, detail: 'City' });
  }

  write('places.json', places, PUBLIC);
  console.log(`  ${treks.features.length} treks, ${peaks.features.length} peaks, ${health.features.length} health facilities, ${essentials.features.length} essentials`);
  console.log(`places index: ${places.length} entries`);
}

/** Hospitals, clinics and health posts. What counts as a hospital is `healthType`'s to say. */
async function fetchHealth() {
  console.log('health facilities…');
  return overpassPointsToGeoJSON(
    await overpass(`[out:json][timeout:240];${AREA}nwr["amenity"~"^(hospital|clinic)$"](area.np);out center tags;`),
    'health',
  );
}

/** Petrol pumps, banks and cash machines, pharmacies, police, bus parks and airports. */
async function fetchEssentials() {
  console.log('essentials (fuel, banks, ATMs, pharmacies, police, bus parks, airports)…');
  return overpassEssentialsToGeoJSON(await overpass(
    `[out:json][timeout:300];${AREA}(nwr["amenity"~"^(fuel|atm|bank|pharmacy|police|bus_station)$"](area.np);nwr["aeroway"="aerodrome"](area.np););out center tags;`,
  ));
}

async function onlyEssentials() {
  mkdirSync(OUT, { recursive: true });
  const essentials = await fetchEssentials();
  writeFileSync(new URL('essentials.geojson', OUT), JSON.stringify(essentials));
  console.log(`  ${essentials.features.length} essentials`);
}

async function onlyHealth() {
  mkdirSync(OUT, { recursive: true });
  const health = await fetchHealth();
  writeFileSync(new URL('health.geojson', OUT), JSON.stringify(health));
  const hospitals = health.features.filter((f) => f.properties?.type === 'hospital').length;
  console.log(`  ${health.features.length} health facilities, ${hospitals} of them hospitals by name`);
}

const only = process.argv.includes('--only=essentials') ? onlyEssentials() : process.argv.includes('--only=health') ? onlyHealth() : main();
only.catch((e) => { console.error(e); process.exit(1); });

/**
 * Writes the map's layers as files to download: public/map-assets/downloads/<key>.geojson and .csv, and
 * src/lib/map-downloads.json (their counts and sizes, read by /data/map-layers). The catalogue (what each
 * layer is, its source, licence, notes) is src/lib/map-downloads.ts.
 *
 *   npx --yes tsx scripts/map/build-downloads.ts
 *
 * Reads what the site already holds: the outlines and facts in public/map-assets and src/lib, and the
 * OpenStreetMap extracts in map-build/ (peaks, health, essentials: run scripts/map/fetch-overlays.ts
 * first). Run it again after any of those change. Writes nothing unless every layer is built.
 */
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import { decodePolyline } from '../../src/lib/map/hash';
import { csvCell } from '../../src/lib/data-join';
import { DOWNLOAD_LAYERS, MIT_NOTICE, aboutRows, type DownloadLayer, type DownloadManifest } from '../../src/lib/map-downloads';
import { districtSlug } from '../../src/lib/districts/rules';
import population from '../../src/lib/population/districts.json';
import treks from '../../src/lib/treks/index.json';
import sights from '../../src/lib/sights/index.json';
import sightsCuration from './sights-curation.json';

const OUT = 'public/map-assets/downloads';
// Nepal's date, as the site's other dates are.
const built = new Date(Date.now() + 345 * 60_000).toISOString().slice(0, 10);
const read = <T>(f: string): T => JSON.parse(readFileSync(f, 'utf8')) as T;
const ring = (enc: string) => decodePolyline(enc).map(([x, y]) => [+x.toFixed(5), +y.toFixed(5)]);
const closed = (r: number[][]) => (r.length && (r[0][0] !== r[r.length - 1][0] || r[0][1] !== r[r.length - 1][1]) ? [...r, r[0]] : r);
/** Twice the signed area: positive when the ring runs counter-clockwise. */
const area2 = (r: number[][]) => r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0);
/** RFC 7946's right-hand rule: outer rings counter-clockwise, holes clockwise (d3-geo reads inside from it). */
const wound = (rings: number[][][]) => rings.map((r, i) => ((area2(r) > 0) === (i === 0) ? r : [...r].reverse()));
const polygon = (rings: string[]) => wound(rings.map((s) => closed(ring(s))));
const round = (n: number, d = 5) => +n.toFixed(d);

type Row = Record<string, string | number | null>;
interface Built { features: Feature[]; rows?: Row[] }

const OSM_TYPES: Record<string, string> = { fuel: 'petrol pump', bank: 'bank', atm: 'cash machine', pharmacy: 'pharmacy', police: 'police', bus: 'bus park', airport: 'airport' };

function osmPoints(file: string, kind: (p: Record<string, unknown>) => string): Built {
  const fc = read<FeatureCollection>(`map-build/${file}`);
  const features: Feature[] = [];
  const rows: Row[] = [];
  for (const f of fc.features) {
    if (f.geometry.type !== 'Point') continue;
    const p = (f.properties ?? {}) as Record<string, unknown>;
    const [lon, lat] = f.geometry.coordinates;
    const props = { name: (p.name as string) ?? null, name_ne: (p.name_ne as string) ?? null, type: kind(p) };
    features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [round(lon), round(lat)] }, properties: props });
    rows.push({ ...props, lat: round(lat), lon: round(lon) });
  }
  return { features, rows };
}

/** Where a sight's position comes from: Wikidata, or the source a hand correction names. */
function positionSource(id: string): string {
  const fix = (sightsCuration.fix as Record<string, { lat?: number; why?: string }>)[id];
  if (!fix || fix.lat === undefined) return 'Wikidata';
  return /OpenStreetMap/i.test(fix.why ?? '') ? 'OpenStreetMap' : 'corrected by OnNepal (see the source named on the place\'s page)';
}

const BUILDERS: Record<string, () => Built> = {
  provinces: () => ({
    features: ['koshi', 'madhesh', 'bagmati', 'gandaki', 'lumbini', 'karnali', 'sudurpashchim'].map((slug) => {
      const { sections } = read<{ sections: string[] }>(`public/map-assets/provinces/${slug}.json`);
      const name = slug === 'sudurpashchim' ? 'Sudurpashchim' : slug[0].toUpperCase() + slug.slice(1);
      return { type: 'Feature', properties: { name }, geometry: { type: 'MultiPolygon', coordinates: sections.map((s) => polygon([s])) } } as Feature;
    }),
  }),
  districts: () => {
    const { districts } = read<{ districts: Array<{ slug: string; name: string; province: string; sections: string[] }> }>('public/map-assets/districts-all.json');
    const people = new Map(population.districts.map((d) => [districtSlug(d.name), d]));
    const rows: Row[] = [];
    const features = districts.map((d) => {
      const pop = people.get(d.slug);
      if (!pop) throw new Error(`No population for ${d.name}`);
      const props = { name: d.name, slug: d.slug, province: d.province, people_unfpa_projection: pop.total, people_year: population.year, area_km2: pop.areaKm2, people_per_km2: round(pop.total / pop.areaKm2, 1) };
      rows.push(props);
      return { type: 'Feature', properties: props, geometry: { type: 'MultiPolygon', coordinates: d.sections.map((s) => polygon([s])) } } as Feature;
    });
    return { features, rows };
  },
  'local-levels': () => {
    const { levels } = read<{ levels: Array<{ name: string; type: string; district: string; province: string; polys: string[][] }> }>('public/map-assets/locallevels-all.json');
    // Two local levels come in two pieces: one feature each, of both parts.
    const byLevel = new Map<string, { props: Row; polys: string[][] }>();
    for (const l of levels) {
      const k = `${l.district}|${l.name}`;
      const at = byLevel.get(k) ?? { props: { name: l.name, type: l.type, district: l.district, province: l.province }, polys: [] };
      at.polys.push(...l.polys);
      byLevel.set(k, at);
    }
    const features = [...byLevel.values()].map(({ props, polys }) => ({ type: 'Feature', properties: props, geometry: { type: 'MultiPolygon', coordinates: polys.map(polygon) } }) as Feature);
    return { features, rows: [...byLevel.values()].map((x) => x.props) };
  },
  treks: () => {
    const rows: Row[] = [];
    const features = (treks as { treks: Array<Record<string, unknown>> }).treks.map((t) => {
      const { sections } = read<{ sections: string[] }>(`public/map-assets/treks/${t.slug as string}.json`);
      const props = {
        name: t.name as string, slug: t.slug as string, page: `https://onnepal.com/treks/${t.slug as string}`,
        osm_relation: (t.osmId as number) > 0 ? (t.osmId as number) : null, traced: t.traced ? 'yes' : 'no',
        length_km: t.lengthKm as number, highest_m: t.highM as number, lowest_m: t.lowM as number,
        climb_m: t.climbM as number, descent_m: t.descentM as number,
        districts: ((t.districts as string[]) ?? []).join('; '), provinces: ((t.provinces as string[]) ?? []).join('; '),
      };
      rows.push(props);
      return { type: 'Feature', properties: props, geometry: { type: 'MultiLineString', coordinates: sections.map(ring) } } as Feature;
    });
    return { features, rows };
  },
  peaks: () => {
    const fc = read<FeatureCollection>('map-build/peaks.geojson');
    const features: Feature[] = [];
    const rows: Row[] = [];
    for (const f of fc.features) {
      if (f.geometry.type !== 'Point') continue;
      const p = (f.properties ?? {}) as Record<string, unknown>;
      const [lon, lat] = f.geometry.coordinates;
      const props = { name: (p.name as string) ?? null, name_ne: (p.name_ne as string) ?? null, height_m: typeof p.ele === 'number' ? p.ele : null };
      features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [round(lon), round(lat)] }, properties: props });
      rows.push({ ...props, lat: round(lat), lon: round(lon) });
    }
    return { features, rows };
  },
  health: () => osmPoints('health.geojson', (p) => (p.type === 'hospital' ? 'hospital' : 'clinic or health post')),
  essentials: () => osmPoints('essentials.geojson', (p) => OSM_TYPES[p.type as string] ?? String(p.type)),
  sights: () => {
    const rows: Row[] = [];
    const features = (sights as { sights: Array<Record<string, unknown>> }).sights.map((s) => {
      const props = {
        name: s.name as string, kind: s.kind as string, wikidata: s.id as string,
        wikipedia: s.wiki ? `https://en.wikipedia.org/wiki/${s.wiki as string}` : null, rough: s.rough ? 'yes' : 'no',
        position_source: positionSource(s.id as string),
        near_town: (s.near as string) ?? null,
      };
      rows.push({ ...props, lat: s.lat as number, lon: s.lon as number });
      return { type: 'Feature', properties: props, geometry: { type: 'Point', coordinates: [s.lon as number, s.lat as number] } } as Feature;
    });
    return { features, rows };
  },
};

function geojson(layer: DownloadLayer, features: Feature[]): string {
  // Foreign members of the collection (RFC 7946 §6.1): the credit travels with the file.
  return JSON.stringify({
    type: 'FeatureCollection',
    name: `${layer.title} of Nepal`,
    built,
    source: layer.source, source_url: layer.sourceUrl,
    licence: layer.licence, licence_url: layer.licenceUrl,
    credit: layer.attribution,
    notes: layer.notes,
    ...(layer.licence.startsWith('MIT') ? { boundary_licence: MIT_NOTICE } : {}),
    from: 'https://onnepal.com/data/map-layers',
    features: features as Array<Feature<Geometry>>,
  });
}

function csv(layer: DownloadLayer, rows: Row[]): string {
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const lines = [...aboutRows(layer, built), cols, ...rows.map((r) => cols.map((c) => r[c] ?? ''))];
  return `﻿${lines.map((l) => l.map((c) => csvCell(c as string | number)).join(',')).join('\r\n')}\r\n`;
}

const outputs: Array<{ path: string; body: string }> = [];
const manifest: DownloadManifest = { built, files: {} };
for (const layer of DOWNLOAD_LAYERS) {
  const make = BUILDERS[layer.key];
  if (!make) throw new Error(`No builder for ${layer.key}`);
  const { features, rows } = make();
  if (!features.length) throw new Error(`${layer.key}: nothing built`);
  manifest.files[layer.key] = { features: rows?.length ?? features.length, bytes: {} };
  if (layer.formats.includes('geojson')) outputs.push({ path: `${OUT}/${layer.key}.geojson`, body: geojson(layer, features) });
  if (layer.formats.includes('csv')) {
    if (!rows) throw new Error(`${layer.key}: no table for CSV`);
    outputs.push({ path: `${OUT}/${layer.key}.csv`, body: csv(layer, rows) });
  }
}
mkdirSync(OUT, { recursive: true });
for (const o of outputs) writeFileSync(o.path, o.body);
for (const layer of DOWNLOAD_LAYERS) {
  for (const f of layer.formats) manifest.files[layer.key].bytes[f] = statSync(`${OUT}/${layer.key}.${f}`).size;
}
writeFileSync('src/lib/map-downloads.json', `${JSON.stringify(manifest, null, 1)}\n`);
for (const [k, v] of Object.entries(manifest.files)) console.log(k.padEnd(14), String(v.features).padStart(6), JSON.stringify(v.bytes));

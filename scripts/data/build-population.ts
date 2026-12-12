/**
 * Writes src/lib/population/districts.json: people per district from the
 * UN's Common Operational Dataset on Population Statistics for Nepal
 * (UNFPA, on the Humanitarian Data Exchange; CC BY 3.0 IGO), joined to the
 * map's own district shapes for area.
 *
 * The figures are a projection for the reference year, not census counts:
 * the page and the map say so. Areas are ours, not the official ones, and
 * the page says that too (only their sum is checked here, against Nepal's). Run after fetch-overlays.ts (it reads
 * map-build/districts.geojson):
 *   npx --yes tsx scripts/data/build-population.ts
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { polygonAreaSqMeters } from '../../src/lib/map/geo';

const YEAR = 2023;
const DATASET = 'https://data.humdata.org/dataset/cod-ps-npl';
const CSV = `https://data.humdata.org/dataset/e71f53d9-2339-4df5-b76e-397957ec65dc/resource/57161f46-c404-4784-a952-a6e5ba2ed625/download/npl_admpop_adm2_${YEAR}.csv`;
const BUILD = new URL('../../map-build/', import.meta.url);
const OUT = new URL('../../src/lib/population/districts.json', import.meta.url);

type Ring = Array<[number, number]>;
interface Shape { properties: { name: string; province: string }; geometry: { type: 'Polygon'; coordinates: Ring[] } | { type: 'MultiPolygon'; coordinates: Ring[][] } }

const key = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');
/** Outer ring less holes, for each part. */
const areaKm2 = (g: Shape['geometry']) => {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  return polys.reduce((sum, rings) => sum + rings.reduce((a, ring, i) => a + (i === 0 ? 1 : -1) * polygonAreaSqMeters(ring), 0), 0) / 1e6;
};

async function main() {
  mkdirSync(BUILD, { recursive: true });
  const cached = new URL(`npl_admpop_adm2_${YEAR}.csv`, BUILD);
  if (!existsSync(cached)) {
    const res = await fetch(CSV, { headers: { 'User-Agent': 'OnNepalBot/1.0 (+https://onnepal.com)' } });
    if (!res.ok) throw new Error(`Could not download the table: ${res.status}`);
    writeFileSync(cached, Buffer.from(await res.arrayBuffer()));
  }
  const [head, ...lines] = readFileSync(cached, 'utf8').replace(/^﻿/, '').trim().split(/\r?\n/).map((l) => l.split(','));
  const col = (name: string) => { const i = head.indexOf(name); if (i < 0) throw new Error(`No column ${name}`); return i; };
  const num = (row: string[], name: string) => {
    const cell = (row[col(name)] ?? '').trim();
    // An empty cell is not a zero.
    if (!/^\d+$/.test(cell)) throw new Error(`${name} is "${cell}" in ${row[col('ADM2_EN')]}: expected a whole number`);
    return Number(cell);
  };
  const ages = (row: string[], prefix: string, groups: string[]) => groups.reduce((a, g) => a + num(row, `${prefix}_${g}`), 0);

  const shapes = (JSON.parse(readFileSync(new URL('districts.geojson', BUILD), 'utf8')) as { features: Shape[] }).features;
  const byName = new Map(shapes.map((s) => [key(s.properties.name), s]));

  const districts = lines.map((row) => {
    const shape = byName.get(key(row[col('ADM2_EN')]));
    if (!shape) throw new Error(`No district on the map called ${row[col('ADM2_EN')]}`);
    const total = num(row, 'T_TL');
    const under15 = ages(row, 'T', ['00_04', '05_09', '10_14']);
    const working = ages(row, 'T', ['15_19', '20_24', '25_29', '30_34', '35_39', '40_44', '45_49', '50_54', '55_59', '60_64']);
    const over65 = ages(row, 'T', ['65_69', '70_74', '75_79', '80Plus']);
    const d = {
      name: shape.properties.name, province: shape.properties.province,
      total, female: num(row, 'F_TL'), male: num(row, 'M_TL'),
      under15, working, over65,
      areaKm2: Math.round(areaKm2(shape.geometry)),
    };
    if (d.female + d.male !== d.total) throw new Error(`${d.name}: women and men do not add up to the total`);
    if (under15 + working + over65 !== total) throw new Error(`${d.name}: the age groups do not add up to the total`);
    if (row.length !== head.length) throw new Error(`${d.name}: ${row.length} cells for ${head.length} columns (a quoted comma?)`);
    return d;
  }).sort((a, b) => a.name.localeCompare(b.name));

  if (districts.length !== 77 || new Set(districts.map((d) => d.name)).size !== 77) throw new Error(`Expected 77 districts, got ${districts.length}`);
  const people = districts.reduce((a, d) => a + d.total, 0);
  const area = districts.reduce((a, d) => a + d.areaKm2, 0);
  // Nepal is 147,516 km² by its official 2020 map; our shapes should come within a percent or two.
  if (Math.abs(area - 147_516) / 147_516 > 0.02) throw new Error(`District areas sum to ${area} km²: the shapes look wrong`);

  writeFileSync(OUT, `${JSON.stringify({ year: YEAR, source: DATASET, built: new Date().toISOString().slice(0, 10), districts }, null, 1)}\n`);
  console.log(`77 districts, ${people.toLocaleString('en-US')} people, ${area.toLocaleString('en-US')} km² written to ${OUT.pathname}`);
}

main().catch((e) => { console.error(e); process.exit(1); });

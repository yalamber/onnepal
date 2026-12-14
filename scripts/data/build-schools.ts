/**
 * Schools and students by province, year by year, and schools by district, from the tables transcribed from the
 * Center for Education and Human Resource Development's Flash I reports in scripts/data/schools/ (its README gives
 * the report, table and page of every figure).
 *
 *   npx --yes tsx scripts/data/build-schools.ts
 *
 * Writes src/lib/schools/data.json. Teachers are left out: the reports count them differently from year to year,
 * and the latest repeats other years' figures (see the README). It stops if the seven provinces do not add to the
 * country, or a district's name is not one of the 77: a transcription slip, not a figure to publish.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import index from '../../src/lib/districts/index.json';

const DIR = 'scripts/data/schools';
const OUT = 'src/lib/schools/data.json';

function csv(name: string): Array<Record<string, string>> {
  const rows: string[][] = [];
  for (const line of readFileSync(`${DIR}/${name}`, 'utf8').trim().split(/\r?\n/)) {
    const cells: string[] = [];
    let cur = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (quoted) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') quoted = false; else cur += c; }
      else if (c === '"') quoted = true;
      else if (c === ',') { cells.push(cur); cur = ''; } else cur += c;
    }
    cells.push(cur);
    rows.push(cells);
  }
  const [head, ...body] = rows;
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

/** The reports' district spellings that differ from the boundary files'. */
const DISTRICT: Record<string, string> = {
  Kavrepalanchok: 'Kabhrepalanchok', Makwanpur: 'Makawanpur', Chitwan: 'Chitawan',
  Nawalpur: 'Nawalparasi East', Nawalparasi: 'Nawalparasi West', 'Rukum Paschim': 'Rukum West', 'Rukum Purba': 'Rukum East',
};
const PROVINCES = ['Koshi', 'Madhesh', 'Bagmati', 'Gandaki', 'Lumbini', 'Karnali', 'Sudurpashchim'];
const LEVELS: Record<string, string> = { 'ECED/PPE': 'eced', 'basic 1-8': 'basic', 'secondary 9-12': 'secondary' };

interface Sexes { girls: number | null; boys: number | null; total: number | null }
interface Place {
  schools: { community: number | null; institutional: number | null; total: number | null };
  students: { eced: Sexes; basic: Sexes; secondary: Sexes };
}
const blank = (): Place => ({
  schools: { community: null, institutional: null, total: null },
  students: { eced: { girls: null, boys: null, total: null }, basic: { girls: null, boys: null, total: null }, secondary: { girls: null, boys: null, total: null } },
});

const years = new Map<string, { bs: number; ad: string; places: Record<string, Place> }>();
for (const r of csv('schools-by-province.csv')) {
  const y = years.get(r.school_year_bs) ?? { bs: Number(r.school_year_bs), ad: r.school_year_ad, places: {} };
  years.set(r.school_year_bs, y);
  const p = (y.places[r.province] ??= blank());
  const v = Number(r.value);
  if (r.measure === 'schools' && r.level === 'all') {
    if (r.school_type === 'community (incl. religious)') p.schools.community = v;
    else if (r.school_type === 'institutional') p.schools.institutional = v;
    else if (r.school_type === 'all') p.schools.total = v;
  } else if (r.measure === 'students' && r.school_type === 'all' && LEVELS[r.level]) {
    const s = p.students[LEVELS[r.level] as keyof Place['students']];
    if (r.sex === 'girls' || r.sex === 'boys' || r.sex === 'total') s[r.sex] = v;
  }
}

const problems: string[] = [];
const out = [...years.values()].sort((a, b) => a.bs - b.bs);
for (const y of out) {
  const nepal = y.places.Nepal;
  if (!nepal) { problems.push(`${y.bs}: no national row`); continue; }
  for (const prov of PROVINCES) if (!y.places[prov]) problems.push(`${y.bs}: no ${prov}`);
  const sum = (f: (p: Place) => number | null) => PROVINCES.reduce((s, prov) => s + (f(y.places[prov] ?? blank()) ?? 0), 0);
  const checks: Array<[string, (p: Place) => number | null]> = [
    ['schools', (p) => p.schools.total],
    ['basic students', (p) => p.students.basic.total],
    ['secondary students', (p) => p.students.secondary.total],
    ['eced', (p) => p.students.eced.total],
  ];
  for (const [what, f] of checks) if (f(nepal) != null && sum(f) !== f(nepal)) problems.push(`${y.bs}: provinces' ${what} ${sum(f)} ≠ Nepal ${f(nepal)}`);
}

const known = new Set((index as unknown as { districts: Array<{ name: string }> }).districts.map((d) => d.name));
const districts = csv('schools-by-district.csv').map((r) => {
  const name = DISTRICT[r.district_as_printed] ?? r.district_as_printed;
  if (!known.has(name)) problems.push(`district ${r.district_as_printed} is not one of the 77`);
  return {
    district: name, province: r.province, year: Number(r.school_year_bs), yearAd: r.school_year_ad,
    schools: Number(r.schools_total), community: Number(r.community_total), institutional: Number(r.institutional_total),
    basicOnly: Number(r.schools_basic_level), secondary: Number(r.schools_secondary_level),
  };
});
if (districts.length !== 77) problems.push(`${districts.length} districts, not 77`);
const nationalDistrictYear = out.find((y) => y.bs === districts[0]?.year)?.places.Nepal.schools.total;
if (nationalDistrictYear != null && districts.reduce((s, d) => s + d.schools, 0) !== nationalDistrictYear) problems.push('districts do not add to the country');

if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
writeFileSync(OUT, `${JSON.stringify({ built: new Date().toISOString().slice(0, 10), years: out, districts }, null, 1)}\n`);
console.log(`${out.length} school years (${out.map((y) => y.bs).join(', ')}), ${districts.length} districts → ${OUT}`);

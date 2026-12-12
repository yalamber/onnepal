/**
 * People by district: the UN's Common Operational Dataset on Population
 * Statistics for Nepal (UNFPA, published on the Humanitarian Data Exchange
 * under CC BY 3.0 IGO), with each district's area from the map's own
 * shapes. `districts.json` is written by scripts/data/build-population.ts.
 *
 * The figures are a PROJECTION for the reference year, not census counts,
 * and run a few percent above the 2021 census in every district. Whatever
 * shows them must say so: use `POPULATION_NOTE`, and round what is shown
 * (`roundPeople`) so a modelled number does not read as a head count.
 * Small (15 KB) and free of server imports: the map uses it too.
 */
import data from './districts.json';

export interface DistrictPopulation {
  name: string;
  province: string;
  total: number;
  female: number;
  male: number;
  under15: number;
  /** Aged 15 to 64. */
  working: number;
  over65: number;
  areaKm2: number;
}

export const POPULATION = data as { year: number; source: string; built: string; districts: DistrictPopulation[] };
export const POPULATION_YEAR = POPULATION.year;
export const POPULATION_NOTE = `A projection for ${POPULATION.year} published by UNFPA, not a census count. It runs 1% to 10% above the 2021 census in every district.`;

const BY_NAME = new Map(POPULATION.districts.map((d) => [d.name.toLowerCase(), d]));
/** By the name the map gives the district. */
export function districtPopulation(name: string | null | undefined): DistrictPopulation | undefined {
  return name ? BY_NAME.get(name.trim().toLowerCase()) : undefined;
}

/** People per square kilometre. */
export function density(d: Pick<DistrictPopulation, 'total' | 'areaKm2'>): number {
  return d.areaKm2 > 0 ? d.total / d.areaKm2 : 0;
}

/**
 * Density classes for the map, light to dark in one hue. Breaks double each
 * step because the districts do: from 3 people per km² in Manang to over
 * 5,000 in Kathmandu.
 */
export const DENSITY_CLASSES: Array<{ below: number; color: string; label: string }> = [
  { below: 50, color: '#e3f0f1', label: 'Under 50' },
  { below: 100, color: '#b8dade', label: '50 to 100' },
  { below: 200, color: '#85c0c8', label: '100 to 200' },
  { below: 400, color: '#4b9fad', label: '200 to 400' },
  { below: 800, color: '#1b7589', label: '400 to 800' },
  { below: Infinity, color: '#0a4a5e', label: '800 and over' },
];
export function densityClass(perKm2: number): number {
  const i = DENSITY_CLASSES.findIndex((c) => perKm2 < c.below);
  return i < 0 ? DENSITY_CLASSES.length - 1 : i;
}

/** A projected number to three figures: 645,341 → "645,000", 5,768 → "5,770", 30,899,443 → "30.9 million". */
export function roundPeople(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toPrecision(3).replace(/\.?0+$/, '')} million`;
  const step = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 2);
  return (Math.round(n / step) * step).toLocaleString('en-US');
}

/** 5,270 per km², 309, 57, 2.5. */
export function formatDensity(perKm2: number): string {
  if (perKm2 < 10) return (Math.round(perKm2 * 10) / 10).toFixed(1);
  return (perKm2 < 1000 ? Math.round(perKm2) : Math.round(perKm2 / 10) * 10).toLocaleString('en-US');
}

/** A share of the whole as a whole percent: "31%". */
export function share(part: number, whole: number): string {
  return whole > 0 ? `${Math.round((part / whole) * 100)}%` : '0%';
}

/** Women for every 100 men. */
export function womenPer100Men(d: Pick<DistrictPopulation, 'female' | 'male'>): number {
  return d.male > 0 ? Math.round((d.female / d.male) * 100) : 0;
}

export interface PopulationTotals { name: string; districts: number; total: number; female: number; male: number; under15: number; working: number; over65: number; areaKm2: number }

function sum(name: string, rows: DistrictPopulation[]): PopulationTotals {
  const t: PopulationTotals = { name, districts: rows.length, total: 0, female: 0, male: 0, under15: 0, working: 0, over65: 0, areaKm2: 0 };
  for (const d of rows) {
    t.total += d.total; t.female += d.female; t.male += d.male;
    t.under15 += d.under15; t.working += d.working; t.over65 += d.over65; t.areaKm2 += d.areaKm2;
  }
  return t;
}

export function nationalTotals(rows: DistrictPopulation[]): PopulationTotals {
  return sum('Nepal', rows);
}

/** One row per province, most people first. */
export function provinceTotals(rows: DistrictPopulation[]): PopulationTotals[] {
  const by = new Map<string, DistrictPopulation[]>();
  for (const d of rows) by.set(d.province, [...(by.get(d.province) ?? []), d]);
  return [...by].map(([name, list]) => sum(name, list)).sort((a, b) => b.total - a.total);
}

export const DISTRICT_SORTS = ['name', 'total', 'density', 'under15', 'over65', 'women'] as const;
export type DistrictSort = (typeof DISTRICT_SORTS)[number];

const VALUE: Record<Exclude<DistrictSort, 'name'>, (d: DistrictPopulation) => number> = {
  total: (d) => d.total,
  density,
  under15: (d) => d.under15 / d.total,
  over65: (d) => d.over65 / d.total,
  women: (d) => d.female / d.male,
};

/** A new list in the order asked for; ties and names go A to Z. */
export function sortDistricts(rows: DistrictPopulation[], by: DistrictSort, descending: boolean): DistrictPopulation[] {
  const byName = (a: DistrictPopulation, b: DistrictPopulation) => a.name.localeCompare(b.name);
  if (by === 'name') return [...rows].sort((a, b) => (descending ? -byName(a, b) : byName(a, b)));
  const v = VALUE[by];
  return [...rows].sort((a, b) => (descending ? v(b) - v(a) : v(a) - v(b)) || byName(a, b));
}

/**
 * The fill colour for the map's density layer: a MapLibre `match` on the
 * district's name, so the tiles need no population in them.
 */
export function densityFill(rows: DistrictPopulation[]): unknown[] {
  const out: unknown[] = ['match', ['get', 'name']];
  DENSITY_CLASSES.forEach((c, i) => {
    const names = rows.filter((d) => densityClass(density(d)) === i).map((d) => d.name);
    if (names.length) out.push(names, c.color);
  });
  out.push('rgba(0,0,0,0)');
  return out;
}

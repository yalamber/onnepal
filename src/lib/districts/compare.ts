/**
 * Two districts side by side, from the figures the district pages already
 * show. Pure, and tested. It says what each figure is and no more: people
 * are a projection (two figures, as on the population page), the mapped
 * counts are OpenStreetMap's and not a register, and a count of nothing is
 * "none mapped", never "0" (a place nobody has mapped is not a place that
 * does not exist). No row says which district is better.
 */
import type { DistrictFacts } from './rules';
import { localLevelSummary } from './rules';
import type { DistrictPopulation } from '../population';
import { density, formatDensity, roundPeople, share, womenPer100Men } from '../population';

export interface CompareSide {
  facts: DistrictFacts;
  people: DistrictPopulation | undefined;
  /** Hospitals listed by name (src/lib/hospitals). */
  hospitals: number;
  treks: number;
  towns: number;
}

export interface CompareRow {
  group: 'Where' | 'People' | 'Mapped in OpenStreetMap' | 'On OnNepal';
  label: string;
  a: string;
  b: string;
}

const none = 'none mapped';
const count = (n: number) => (n > 0 ? n.toLocaleString('en-US') : none);
const listed = (n: number, one: string, many: string) => (n > 0 ? `${n.toLocaleString('en-US')} ${n === 1 ? one : many}` : 'none');

export function compareRows(a: CompareSide, b: CompareSide): CompareRow[] {
  const both = <T,>(f: (s: CompareSide) => T) => [f(a), f(b)] as const;
  const row = (group: CompareRow['group'], label: string, f: (s: CompareSide) => string): CompareRow => {
    const [x, y] = both(f);
    return { group, label, a: x, b: y };
  };
  const people = (f: (p: DistrictPopulation) => string) => (s: CompareSide) => (s.people ? f(s.people) : '–');
  return [
    row('Where', 'Province', (s) => s.facts.province),
    row('Where', 'Local levels', (s) => `${s.facts.localLevels.length}: ${localLevelSummary(s.facts.localLevels)}`),
    row('People', 'People (projection)', people((p) => roundPeople(p.total))),
    row('People', 'Area', people((p) => `${p.areaKm2.toLocaleString('en-US')} km²`)),
    row('People', 'People per km²', people((p) => formatDensity(density(p)))),
    row('People', 'Under 15', people((p) => share(p.under15, p.total))),
    row('People', '65 and over', people((p) => share(p.over65, p.total))),
    row('People', 'Women per 100 men', people((p) => String(womenPer100Men(p)))),
    row('Mapped in OpenStreetMap', 'Health facilities', (s) => count(s.facts.mapped.hospitals + s.facts.mapped.clinics)),
    row('Mapped in OpenStreetMap', 'Of which named as hospitals', (s) => (s.hospitals > 0 ? s.hospitals.toLocaleString('en-US') : none)),
    row('Mapped in OpenStreetMap', 'Pharmacies', (s) => count(s.facts.mapped.pharmacies)),
    row('Mapped in OpenStreetMap', 'Banks', (s) => count(s.facts.mapped.banks)),
    row('Mapped in OpenStreetMap', 'Cash machines', (s) => count(s.facts.mapped.atms)),
    row('Mapped in OpenStreetMap', 'Petrol pumps', (s) => count(s.facts.mapped.fuel)),
    row('Mapped in OpenStreetMap', 'Police', (s) => count(s.facts.mapped.police)),
    row('On OnNepal', 'Treks crossing it', (s) => listed(s.treks, 'trek', 'treks')),
    row('On OnNepal', 'Town pages', (s) => listed(s.towns, 'town', 'towns')),
  ];
}

export const COMPARE_NOTE = 'People are UNFPA’s projection for the year shown on the population page, not census counts, given to two figures. Areas are measured from the map’s district shapes. The mapped counts are what OpenStreetMap volunteers have added, not a register: a district with few mapped may simply be less mapped. Nothing here says which district is better.';

/** The two districts asked for: known slugs (or another spelling), different from each other; the usual pair otherwise. */
export function comparePair(a: string | undefined, b: string | undefined, resolve: (s: string) => string | null): { a: string; b: string; asked: boolean } {
  const x = a ? resolve(a) : null;
  const y = b ? resolve(b) : null;
  if (x && y && x !== y) return { a: x, b: y, asked: true };
  if (x) return { a: x, b: x === 'kathmandu' ? 'kaski' : 'kathmandu', asked: true };
  if (y) return { a: y === 'kathmandu' ? 'kaski' : 'kathmandu', b: y, asked: true };
  return { a: 'kathmandu', b: 'kaski', asked: false };
}

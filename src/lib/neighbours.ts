/**
 * Nepal beside its two neighbours and the rest of South Asia, on a few of
 * the World Bank indicators the site already shows for Nepal (World
 * Development Indicators, CC BY 4.0). Pure, and tested.
 *
 * Each figure is the latest year the World Bank has for that country, so a
 * column can mix years: the page marks the ones that are older than the
 * rest. Nothing here says which way is better, only where Nepal stands by
 * the size of the figure.
 */
import { WB_INDICATORS, WB_SOCIETY, type IndicatorDef } from './open-data-extra';

/** Nepal, then the two countries it borders, then the rest of South Asia A to Z, Afghanistan last as the World Bank's data for it is the oldest. */
export const NEIGHBOUR_COUNTRIES = [
  { iso3: 'NPL', name: 'Nepal' },
  { iso3: 'IND', name: 'India' },
  { iso3: 'CHN', name: 'China' },
  { iso3: 'BGD', name: 'Bangladesh' },
  { iso3: 'BTN', name: 'Bhutan' },
  { iso3: 'LKA', name: 'Sri Lanka' },
  { iso3: 'MDV', name: 'Maldives' },
  { iso3: 'PAK', name: 'Pakistan' },
  { iso3: 'AFG', name: 'Afghanistan' },
] as const;

const IDS = ['SP.POP.TOTL', 'NY.GDP.PCAP.CD', 'NY.GDP.MKTP.KD.ZG', 'BX.TRF.PWKR.DT.GD.ZS', 'SP.DYN.LE00.IN', 'SH.DYN.MORT', 'EG.ELC.ACCS.ZS', 'IT.NET.USER.ZS'];
const KNOWN = new Map<string, IndicatorDef>([...WB_INDICATORS, ...WB_SOCIETY].map((d) => [d.id, d]));
/** The same names, units and notes as on the economy and society pages. */
export const NEIGHBOUR_INDICATORS: IndicatorDef[] = IDS.map((id) => KNOWN.get(id)!);

export const NEIGHBOURS_NOTE = 'Each figure is for the latest year the World Bank has for each country, which is not always the same year: a figure older than the rest of its column has its year beside it. Figures for the latest years are often estimates, and are revised. "Place" is only the order of the figures, largest first; it does not say which is better.';

/** One request for everything. Twelve years back, so a country whose latest figure is old still has one. */
export function neighboursUrl(now: Date = new Date()): string {
  const year = now.getUTCFullYear();
  return `https://api.worldbank.org/v2/country/${NEIGHBOUR_COUNTRIES.map((c) => c.iso3).join(';')}/indicator/${IDS.join(';')}?source=2&format=json&date=${year - 12}:${year}&per_page=2000`;
}

export interface NeighbourCell { value: number; year: number }
export interface NeighbourRow { iso3: string; name: string; cells: Record<string, NeighbourCell | null> }

/** The World Bank's answer as one row a country: the latest year with a value for each indicator. [] when the answer is not rows. */
export function parseNeighbours(payload: unknown): NeighbourRow[] {
  if (!Array.isArray(payload) || !Array.isArray(payload[1])) return [];
  const latest = new Map<string, NeighbourCell>();
  for (const r of payload[1] as unknown[]) {
    if (!r || typeof r !== 'object') continue;
    const row = r as { indicator?: { id?: unknown }; countryiso3code?: unknown; date?: unknown; value?: unknown };
    const id = row.indicator?.id;
    const iso3 = row.countryiso3code;
    const year = Number(row.date);
    if (typeof id !== 'string' || typeof iso3 !== 'string' || !Number.isInteger(year) || typeof row.value !== 'number' || !Number.isFinite(row.value)) continue;
    const key = `${iso3}:${id}`;
    const had = latest.get(key);
    if (!had || year > had.year) latest.set(key, { value: row.value, year });
  }
  return NEIGHBOUR_COUNTRIES.map((c) => ({
    iso3: c.iso3, name: c.name,
    cells: Object.fromEntries(IDS.map((id) => [id, latest.get(`${c.iso3}:${id}`) ?? null])),
  }));
}

const filled = (r: NeighbourRow) => Object.values(r.cells).filter(Boolean).length;

/** Worth keeping: Nepal has all but two of its figures at most, and so do all but two of the countries. The service sometimes answers with part. */
export function isWholeAnswer(rows: NeighbourRow[]): boolean {
  const nepal = rows.find((r) => r.iso3 === 'NPL');
  if (!nepal || filled(nepal) < IDS.length - 2) return false;
  return rows.filter((r) => filled(r) >= IDS.length - 2).length >= NEIGHBOUR_COUNTRIES.length - 2;
}

/** The year most of a column's figures are for (the later one on a tie); null for an empty column. */
export function columnYear(rows: NeighbourRow[], id: string): number | null {
  const counts = new Map<number, number>();
  for (const r of rows) { const c = r.cells[id]; if (c) counts.set(c.year, (counts.get(c.year) ?? 0) + 1); }
  let best: number | null = null;
  for (const [year, n] of counts) if (best == null || n > counts.get(best)! || (n === counts.get(best)! && year > best)) best = year;
  return best;
}

/** A country's place in a column, largest figure first, among the countries that have one. */
export function rankOf(rows: NeighbourRow[], id: string, iso3: string): { place: number; of: number } | null {
  const own = rows.find((r) => r.iso3 === iso3)?.cells[id];
  if (!own) return null;
  const values = rows.flatMap((r) => (r.cells[id] ? [r.cells[id]!.value] : []));
  return { place: values.filter((v) => v > own.value).length + 1, of: values.length };
}

/** A new list ordered by a column (blanks last either way), or in the page's own order when no column is named. */
export function sortNeighbours(rows: readonly NeighbourRow[], id: string | null, descending: boolean): NeighbourRow[] {
  if (id == null) return [...rows];
  const order = new Map(rows.map((r, i) => [r.iso3, i]));
  return [...rows].sort((a, b) => {
    const [x, y] = [a.cells[id]?.value, b.cells[id]?.value];
    if (x == null || y == null) return x == null && y == null ? order.get(a.iso3)! - order.get(b.iso3)! : x == null ? 1 : -1;
    return (descending ? y - x : x - y) || order.get(a.iso3)! - order.get(b.iso3)!;
  });
}

/** "the largest of 9", "the 3rd largest of 9", "the smallest of 9". */
export function placeWords(rank: { place: number; of: number }): string {
  if (rank.of <= 1) return 'the only figure';
  if (rank.place === 1) return `the largest of ${rank.of}`;
  if (rank.place === rank.of) return `the smallest of ${rank.of}`;
  return `the ${ordinal(rank.place)} largest of ${rank.of}`;
}

export function ordinal(n: number): string {
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
  return `${n}${suffix}`;
}

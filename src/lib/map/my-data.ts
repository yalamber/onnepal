/**
 * "Your data" on the map: a table pasted or dropped on the map, drawn on it. A table with coordinates becomes
 * points; a table of figures by district colours the districts. Everything happens in the browser; the rules
 * are those of the two pages that do the same off the map (`/coordinates-to-places`, `/map-your-data`), so a
 * table reads the same here as there.
 */
import { guessCoordColumns, readPoints, type CoordColumns, type PairColumn, type ReadPoints } from '@/lib/coords';
import {
  breaks, classLabels, classOf, decimalMark, guessColumns, isMatch, joinTable, matchDistrict, palette, parseNumber, parseTable,
  type BreakMethod, type JoinResult,
} from '@/lib/data-join';

/** The most rows drawn: more points than this slow a phone to a crawl, and a district table never has this many. */
export const MY_DATA_MAX_ROWS = 20_000;
/** The most columns a point's or district's card lists. */
export const DETAIL_MAX = 12;

export type MyDataKind = 'points' | 'districts';

export interface MyTable {
  rows: string[][];
  /** Rows past `MY_DATA_MAX_ROWS` that were left out. */
  cut: number;
  kind: MyDataKind | null;
  coords: CoordColumns | PairColumn | null;
  /** For districts: the column naming them, and the columns of figures. */
  nameCol: number;
  valueCols: number[];
}

/** What a table is: points if it has coordinates, districts if a column names them, or neither. */
export function readMyTable(text: string): MyTable {
  const all = parseTable(text);
  const rows = all.slice(0, MY_DATA_MAX_ROWS + 1);
  const cut = Math.max(0, all.length - rows.length);
  const base: MyTable = { rows, cut, kind: null, coords: null, nameCol: 0, valueCols: [] };
  if (rows.length < 2) return base;
  const coords = guessCoordColumns(rows);
  if (coords) {
    const read = readPoints(rows, coords);
    // Metres (UTM) are points too: the panel says to convert them, rather than that there are no coordinates.
    if (read.metres || (read.points.length > 0 && read.points.length >= (rows.length - 1) / 2)) {
      return { ...base, kind: 'points', coords, valueCols: numericColumns(rows, coordCols(coords)) };
    }
  }
  const g = guessColumns(rows);
  const named = rows.slice(1).filter((r) => isMatch(matchDistrict(r[g.name] ?? ''))).length;
  if (named >= 2 && g.values.length) return { ...base, kind: 'districts', nameCol: g.name, valueCols: g.values };
  return base;
}

const coordCols = (c: CoordColumns | PairColumn): number[] => (c.pair !== undefined ? [c.pair] : [c.lat, c.lon]);

/** Columns most of whose cells are numbers, leaving out the given ones. */
export function numericColumns(rows: string[][], skip: number[] = []): number[] {
  const body = rows.slice(1);
  const width = Math.max(0, ...rows.map((r) => r.length));
  const out: number[] = [];
  for (let c = 0; c < width; c++) {
    if (skip.includes(c)) continue;
    const mark = decimalMark(body.map((r) => r[c] ?? ''));
    const filled = body.filter((r) => (r[c] ?? '').trim() !== '');
    if (filled.length === 0) continue;
    const nums = filled.filter((r) => parseNumber(r[c] ?? '', mark) !== null).length;
    if (nums / filled.length >= 0.8) out.push(c);
  }
  return out;
}

/** The column that names each point: the first with words in most of its cells, not a coordinate or a number. */
export function labelColumn(rows: string[][], skip: number[]): number | null {
  const body = rows.slice(1);
  const width = Math.max(0, ...rows.map((r) => r.length));
  for (let c = 0; c < width; c++) {
    if (skip.includes(c)) continue;
    const words = body.filter((r) => /\p{L}/u.test(r[c] ?? '')).length;
    if (words / Math.max(1, body.length) >= 0.6) return c;
  }
  return null;
}

/** A heading for column `c`: its own, or "Column 3" where the table has none. */
export const columnName = (rows: string[][], c: number): string => (rows[0]?.[c] ?? '').trim() || `Column ${c + 1}`;

/** A row as label and value pairs for a card, empty cells left out, at most `DETAIL_MAX`. */
export function rowDetails(rows: string[][], line: number, skip: number[] = []): Array<[string, string]> {
  const row = rows[line - 1] ?? [];
  const out: Array<[string, string]> = [];
  row.forEach((v, c) => {
    if (skip.includes(c) || !v.trim() || out.length >= DETAIL_MAX) return;
    out.push([columnName(rows, c), v.trim().slice(0, 120)]);
  });
  return out;
}

// ---- classes -----------------------------------------------------------------

export interface Classes { bounds: number[]; colours: string[]; labels: string[]; counts: number[] }

/** Colour classes for a set of figures: bounds, a colour and a legend label each, and how many fall in each. */
export function classesFor(values: number[], k: number, method: BreakMethod): Classes {
  const bounds = breaks(values, k, method);
  const colours = palette(bounds.length + 1);
  const counts = colours.map(() => 0);
  for (const v of values) counts[classOf(v, bounds)]++;
  return { bounds, colours, labels: classLabels(bounds), counts };
}

// ---- districts ------------------------------------------------------------------

/**
 * A MapLibre `fill-color` for the district tiles (whose `name` is the boundary files' spelling, as `joinTable`
 * gives it): each district's class colour, and nothing for the rest.
 */
export function districtFill(join: JoinResult, classes: Classes): unknown[] {
  const out: unknown[] = ['match', ['get', 'name']];
  classes.colours.forEach((colour, i) => {
    const names = join.rows.filter((r) => classOf(r.value, classes.bounds) === i).map((r) => r.name);
    if (names.length) out.push(names, colour);
  });
  // A match needs at least one label: an empty table colours nothing.
  if (out.length === 2) return ['literal', 'rgba(0,0,0,0)'];
  out.push('rgba(0,0,0,0)');
  return out;
}

/** The table’s line for each district the join coloured: the row its figure came from. */
export function districtLines(join: JoinResult): Map<string, number> {
  return new Map(join.rows.map((r) => [r.name, r.line]));
}

export { joinTable };

// ---- points ---------------------------------------------------------------------

export interface PointFeature {
  type: 'Feature';
  properties: { line: number; label: string; v: number | null; c: number };
  geometry: { type: 'Point'; coordinates: [number, number] };
}

/**
 * The points as GeoJSON features: each with its line in the table (to find the row again), a label and, when a
 * column of figures is chosen, its value and class (`c`, -1 for none).
 */
export function pointFeatures(
  rows: string[][], read: ReadPoints, labelCol: number | null, valueCol: number | null, classes: Classes | null,
): PointFeature[] {
  const mark = valueCol === null ? '.' : decimalMark(rows.slice(1).map((r) => r[valueCol] ?? ''));
  return read.points.map((p) => {
    const row = rows[p.line - 1] ?? [];
    const v = valueCol === null ? null : parseNumber(row[valueCol] ?? '', mark);
    return {
      type: 'Feature',
      properties: {
        line: p.line,
        label: labelCol === null ? `Row ${p.line}` : (row[labelCol] ?? '').trim().slice(0, 60) || `Row ${p.line}`,
        v,
        c: v === null || !classes ? -1 : classOf(v, classes.bounds),
      },
      geometry: { type: 'Point', coordinates: [p.lon, p.lat] },
    };
  });
}

/** Figures of one column, for classes. */
export function columnValues(rows: string[][], col: number): number[] {
  const mark = decimalMark(rows.slice(1).map((r) => r[col] ?? ''));
  return rows.slice(1).map((r) => parseNumber(r[col] ?? '', mark)).filter((v): v is number => v !== null);
}

/** A MapLibre `circle-color` for the points: by class when there are classes, else one colour. */
export function pointColour(classes: Classes | null, plain: string, none = '#9aa1a8'): unknown {
  if (!classes) return plain;
  const out: unknown[] = ['match', ['get', 'c']];
  classes.colours.forEach((colour, i) => out.push(i, colour));
  out.push(none);
  return out;
}

/** [west, south, east, north] around the points, or null. */
export function pointsBox(features: PointFeature[]): [number, number, number, number] | null {
  if (!features.length) return null;
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const f of features) {
    const [x, y] = f.geometry.coordinates;
    w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y);
  }
  return [w, s, e, n];
}

// ---- a point's place ------------------------------------------------------------

/** Card rows saying where a point is, in the words the coordinates page uses: never a guess passed off as fact. */
export function placeRows(place: import('@/lib/coords').Place): Array<[string, string]> {
  if (place.kind === 'outside') return [['Where', 'Outside Nepal']];
  const l = place.level;
  const rows: Array<[string, string]> = [
    ['Local level', `${l.name}${l.type ? ` (${l.type})` : ''}`],
    ['District', l.district],
    ['Province', l.province],
  ];
  if (place.kind === 'hole') rows.push(['Note', `Inside ${l.name}’s outline, in an area the boundary data leaves out`]);
  else if (place.kind === 'gap') rows.push(['Note', `Between two outlines; ${l.name} is the nearest, ${place.edgeM} m away. Check it`]);
  else if (place.kind === 'between') rows.push(['Note', `Just outside Nepal’s outline, ${place.edgeM} m from ${l.name}. Check it`]);
  else if (place.edgeM <= 150) rows.push(['Note', `${place.edgeM} m from the edge of ${l.name}: check it`]);
  return rows;
}

/** A `line-color` that outlines the districts the table colours, so its lightest class still shows on a pale basemap. */
export function districtOutline(join: JoinResult, colour = '#0a4a5e'): unknown {
  const names = join.rows.map((r) => r.name);
  return names.length ? ['match', ['get', 'name'], names, colour, 'rgba(0,0,0,0)'] : 'rgba(0,0,0,0)';
}

/**
 * Whether a dropped or opened file is a table for "Your data" rather than a track: `.csv` and `.tsv` are; a
 * `.txt` is unless its opening reads as GPX, KML or GeoJSON (the track importer reads those whatever their name).
 */
export function isTableFile(name: string, head = ''): boolean {
  if (/\.(csv|tsv)$/i.test(name)) return true;
  if (!/\.txt$/i.test(name)) return false;
  const h = head.slice(0, 2000).toLowerCase();
  return !(h.trimStart().startsWith('{') || h.includes('<gpx') || h.includes('<kml'));
}

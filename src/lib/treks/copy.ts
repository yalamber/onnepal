/** Wording and chart geometry for the trek pages. Pure, so it is tested. */
import type { TrekEntry } from './types';

const num = (n: number) => n.toLocaleString('en-US');

/** "A", "A and B", "A, B and C". */
export function listNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** One line of plain facts under the title: only what is known. */
export function factLine(trek: TrekEntry): string {
  const parts = [`${trek.lengthKm} km`];
  if (trek.highM != null) parts.push(`highest point ${num(trek.highM)} m`);
  if (trek.districts.length) parts.push(`in ${listNames(trek.districts)}`);
  return parts.join(', ');
}

/** The page title: says "trek" once, whatever the route is called. */
export function trekTitle(name: string): string {
  return `${name}${/trek|trail/i.test(name) ? '' : ' trek'}: map, elevation profile and GPX`;
}

/** The short completeness mark used in the list. */
export function mappedAs(trek: TrekEntry): string {
  if (trek.traced) return 'Traced by OnNepal';
  if (trek.completeness === 'fragmentary' || trek.partial) return 'Partly mapped';
  return trek.sections === 1 ? 'One line' : `${trek.sections} sections`;
}

/** Where the two ends of the (longest) line are, as lines of text; null when unknown. */
export function endsOfLine(trek: TrekEntry): string[] | null {
  if (trek.traced && trek.traced.via.length >= 2) {
    // A traced line runs between named places: those say more than the municipality.
    const first = trek.traced.via[0];
    const last = trek.traced.via[trek.traced.via.length - 1];
    return first === last ? [`Starts and ends at ${first}`] : [first, last];
  }
  if (trek.start && trek.end) return trek.start === trek.end ? [`Both in ${trek.start}`] : [trek.start, trek.end];
  const known = trek.start ?? trek.end;
  return known ? [`One end in ${known}`] : null;
}

/** For a trek traced by OnNepal: who drew the line, through where, and what that means. Null otherwise. */
export function tracedNote(trek: TrekEntry): string | null {
  if (!trek.traced) return null;
  const road = trek.traced.roads ? ' Parts of it follow a motor road, because that is where the trek goes today.' : '';
  return `OpenStreetMap has no route for this trek, so this line was traced by OnNepal along paths mapped in OpenStreetMap, through ${listNames(trek.traced.via.filter((v, i, a) => a.indexOf(v) === i))}.${road} It is one reasonable line, not an official one: check it against a current trekking map.`;
}

/** What to tell the reader when the mapped line is not one whole trek; null when it is. */
export function completenessNote(trek: TrekEntry): string | null {
  if (trek.completeness === 'fragmentary') {
    return `Only parts of this trek are mapped in OpenStreetMap, in ${trek.sections} separate sections. The longest is ${trek.longestKm} km of the ${trek.lengthKm} km mapped. The downloads keep them as separate segments.`;
  }
  if (trek.partial) return 'Only part of this trek is mapped in OpenStreetMap so far.';
  if (trek.completeness === 'sections') {
    return `OpenStreetMap has this trek in ${trek.sections} separate sections. The downloads keep them as separate segments.`;
  }
  return null;
}

/**
 * SVG paths for an elevation profile drawn in a `width` × `height` box:
 * the line, and the same line closed along the bottom for a fill.
 * `profile` is [km from the start, metres] pairs.
 */
export function profilePath(profile: Array<[number, number]>, width: number, height: number): { line: string; area: string; min: number; max: number } {
  if (profile.length === 0) return { line: '', area: '', min: 0, max: 0 };
  const heights = profile.map((p) => p[1]);
  const min = Math.min(...heights);
  const max = Math.max(...heights);
  const total = profile[profile.length - 1][0] - profile[0][0];
  const r = (n: number) => Math.round(n * 10) / 10;
  const y = (m: number) => (max === min ? height / 2 : r(height - ((m - min) / (max - min)) * height));
  const x = (km: number) => (total > 0 ? r(((km - profile[0][0]) / total) * width) : 0);
  const pts = total > 0 ? profile.map(([km, m]) => [x(km), y(m)]) : [[0, y(heights[0])], [width, y(heights[0])]];
  const line = pts.map(([px, py], i) => `${i === 0 ? 'M' : 'L'}${px},${py}`).join('');
  return { line, area: `${line}L${width},${height}L0,${height}Z`, min, max };
}

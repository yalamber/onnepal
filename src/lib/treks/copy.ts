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

/** Pure helpers for building the trek index: slugs, area lookups, profiles. */
import { densify } from '@/lib/map/elevation';
import type { LngLat } from '@/lib/map/geo';

/** A URL-safe name: lowercase ASCII words joined by hyphens, at most 80 characters. */
export function trekSlug(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');
  return slug || 'trek';
}

/**
 * A slug for every relation. A relation keeps the slug it had in the
 * previous build (links must not break when OpenStreetMap renames a route);
 * a new relation whose slug is taken gets its relation id appended.
 */
export function assignSlugs(items: Array<{ osmId: number; name: string }>, previous: Record<number, string>): Record<number, string> {
  const out: Record<number, string> = {};
  const taken = new Set(Object.values(previous));
  const fresh: Array<{ osmId: number; name: string }> = [];
  for (const item of items) {
    if (previous[item.osmId]) out[item.osmId] = previous[item.osmId];
    else fresh.push(item);
  }
  for (const item of fresh.sort((a, b) => a.osmId - b.osmId)) {
    let slug = trekSlug(item.name);
    if (taken.has(slug)) slug = `${slug.slice(0, 80 - String(item.osmId).length - 1)}-${item.osmId}`;
    taken.add(slug);
    out[item.osmId] = slug;
  }
  return out;
}

/** A named area: `rings[polygon][ring]`, first ring the outline, the rest holes. */
export interface NamedArea {
  name: string;
  rings: LngLat[][][];
}

function inRing(pt: LngLat, ring: LngLat[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const boxes = new WeakMap<NamedArea, [number, number, number, number]>();
function boxOf(area: NamedArea): [number, number, number, number] {
  let box = boxes.get(area);
  if (!box) {
    box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const poly of area.rings) for (const [x, y] of poly[0] ?? []) {
      if (x < box[0]) box[0] = x;
      if (y < box[1]) box[1] = y;
      if (x > box[2]) box[2] = x;
      if (y > box[3]) box[3] = y;
    }
    boxes.set(area, box);
  }
  return box;
}

/** The name of the area a point is in, or null. */
export function containing(pt: LngLat, areas: NamedArea[]): string | null {
  for (const area of areas) {
    const [w, s, e, n] = boxOf(area);
    if (pt[0] < w || pt[0] > e || pt[1] < s || pt[1] > n) continue;
    for (const poly of area.rings) {
      if (poly.length && inRing(pt, poly[0]) && !poly.slice(1).some((hole) => inRing(pt, hole))) return area.name;
    }
  }
  return null;
}

/** Names of the areas the sections pass through, in the order first met. */
export function passesThrough(sections: LngLat[][], areas: NamedArea[], stepMeters = 400): string[] {
  const names: string[] = [];
  for (const section of sections) {
    for (const { pt } of densify(section, stepMeters, 100_000)) {
      const name = containing(pt, areas);
      if (name && !names.includes(name)) names.push(name);
    }
  }
  return names;
}

/**
 * A fixed number of evenly spaced [km, metres] points for the page's chart,
 * from parallel arrays of distance (metres from the start) and height.
 */
export function sampleProfile(dists: number[], elev: number[], count = 160): Array<[number, number]> {
  const n = Math.min(dists.length, elev.length);
  if (n === 0) return [];
  const round = (d: number, e: number): [number, number] => [Math.round(d / 100) / 10, Math.round(e)];
  if (n <= count) return Array.from({ length: n }, (_, i) => round(dists[i], elev[i]));
  const total = dists[n - 1];
  const out: Array<[number, number]> = [];
  let j = 0;
  for (let i = 0; i < count; i++) {
    const d = (total * i) / (count - 1);
    while (j < n - 2 && dists[j + 1] < d) j++;
    const span = dists[j + 1] - dists[j];
    const t = span > 0 ? Math.min(1, Math.max(0, (d - dists[j]) / span)) : 0;
    out.push(round(d, elev[j] + (elev[j + 1] - elev[j]) * t));
  }
  // Even spacing can step over a pass or a gorge: put the true highest and
  // lowest points back, each in place of the sample nearest to it.
  let hi = 0;
  let lo = 0;
  for (let i = 1; i < n; i++) {
    if (elev[i] > elev[hi]) hi = i;
    if (elev[i] < elev[lo]) lo = i;
  }
  for (const k of [hi, lo]) {
    const at = Math.min(count - 2, Math.max(1, Math.round((dists[k] / total) * (count - 1))));
    out[at] = [out[at][0], Math.round(elev[k])];
  }
  return out;
}

/**
 * "What is in this area?" for a shape closed with the map's Measure tool: which districts and local levels it
 * covers and how much of it lies in each, heights across it, the everyday places mapped inside it (from the
 * "nearest" index) and the places to see. Pure and tested; the panel fetches the files and runs these rules in
 * the browser.
 *
 * Shares are worked out by sampling: a regular grid of points across the shape, each placed in its local
 * level by `locate` (src/lib/coords.ts). With about 1,500 points a share is good to a percent or so; a local
 * level that holds none of the points is not listed, however small. People are never shared out by area:
 * the panel gives the districts' own figures and says so.
 */
import type { LngLat } from './geo';
import { NEARBY_CELL, NEARBY_KINDS, type NearbyFile } from './nearby';

export function inRing([x, y]: LngLat, ring: LngLat[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]; const [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function boxOf(ring: LngLat[]): [number, number, number, number] {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const [x, y] of ring) { if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y; }
  return [w, s, e, n];
}

/**
 * About `target` points on a regular grid inside the shape (cells square on the ground, so a share of points
 * is a share of area). A very thin shape may hold fewer; it always holds at least one, its middle if need be.
 */
export function sampleGrid(ring: LngLat[], target = 1500): LngLat[] {
  const [w, s, e, n] = boxOf(ring);
  const k = Math.cos((((s + n) / 2) * Math.PI) / 180);
  const boxArea = (e - w) * k * (n - s);
  if (!(boxArea > 0)) return [];
  // The shape fills part of its box: ask for more cells so about `target` fall inside, but never more than
  // MAX_CELLS in all, and the step never shrinks more than fourfold a try: a sliver drawn by three clicks along a
  // road fills almost none of its box, and an unbounded grid would freeze the page.
  const MAX_CELLS = 250_000;
  const minStep = Math.sqrt(boxArea / MAX_CELLS);
  let step = Math.sqrt(boxArea / target);
  let pts: LngLat[] = [];
  for (let tries = 0; tries < 4; tries++) {
    pts = [];
    for (let y = s + step / 2; y < n; y += step) for (let x = w + step / (2 * k); x < e; x += step / k) if (inRing([x, y], ring)) pts.push([x, y]);
    if (pts.length >= target * 0.6 || step <= minStep) break;
    step = Math.max(minStep, step * Math.max(0.25, Math.sqrt(Math.max(pts.length, 1) / target)));
  }
  if (!pts.length) {
    const mid: LngLat = [(w + e) / 2, (s + n) / 2];
    if (inRing(mid, ring)) pts.push(mid);
  }
  return pts;
}

/** Shares of the samples by a key (a district, a local level), largest first; samples with no key are left out of the list but count in the whole. */
export function shares(keys: Array<string | null>): Array<{ key: string; share: number }> {
  const counts = new Map<string, number>();
  for (const k of keys) if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
  return [...counts].map(([key, c]) => ({ key, share: c / keys.length })).sort((a, b) => b.share - a.share || a.key.localeCompare(b.key));
}

/** "62%", "under 1%". */
export function sharePct(share: number): string {
  if (share < 0.005) return 'under 1%';
  return `${Math.round(share * 100)}%`;
}

/** The half-degree squares of the "nearest" index that a box touches, as file names. */
export function cellsInBox([w, s, e, n]: [number, number, number, number]): string[] {
  const out: string[] = [];
  for (let r = Math.floor(s / NEARBY_CELL); r <= Math.floor(n / NEARBY_CELL); r++) {
    for (let c = Math.floor(w / NEARBY_CELL); c <= Math.floor(e / NEARBY_CELL); c++) out.push(`${c}_${r}`);
  }
  return out;
}

export type PlaceCounts = Record<(typeof NEARBY_KINDS)[number], number>;

/** How many of each kind of place in the index files fall inside the shape. */
export function countPlaces(files: NearbyFile[], ring: LngLat[]): PlaceCounts {
  const counts = Object.fromEntries(NEARBY_KINDS.map((k) => [k, 0])) as PlaceCounts;
  const [w, s, e, n] = boxOf(ring);
  for (const file of files) {
    for (const [kind, lng, lat] of file?.f ?? []) {
      if (lng < w || lng > e || lat < s || lat > n) continue;
      const k = NEARBY_KINDS[kind];
      if (k && inRing([lng, lat], ring)) counts[k]++;
    }
  }
  return counts;
}

/** Lowest, highest and middle of the heights read; NaN (a tile that failed) is left out. Null with none. */
export function heightSummary(heights: number[]): { min: number; max: number; median: number; count: number } | null {
  const h = heights.filter(Number.isFinite).sort((a, b) => a - b);
  if (!h.length) return null;
  const mid = h.length % 2 ? h[(h.length - 1) / 2] : (h[h.length / 2 - 1] + h[h.length / 2]) / 2;
  return { min: Math.round(h[0]), max: Math.round(h[h.length - 1]), median: Math.round(mid), count: h.length };
}

/** The share of its box a shape covers, from a 100 by 100 grid (for a shape that crosses itself, whose signed area means nothing). */
export function shareOfBox(ring: LngLat[]): number {
  const [w, s, e, n] = boxOf(ring);
  let inside = 0;
  for (let i = 0; i < 100; i++) for (let j = 0; j < 100; j++) if (inRing([w + ((i + 0.5) * (e - w)) / 100, s + ((j + 0.5) * (n - s)) / 100], ring)) inside++;
  return inside / 10_000;
}

/** Whether a ring crosses itself (a bowtie): its signed area then means nothing. */
export function selfIntersects(ring: LngLat[]): boolean {
  const n = ring.length;
  const cross = (a: LngLat, b: LngLat, c: LngLat) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // neighbours through the closing edge
      const c = ring[j], d = ring[(j + 1) % n];
      if (Math.sign(cross(a, b, c)) * Math.sign(cross(a, b, d)) < 0 && Math.sign(cross(c, d, a)) * Math.sign(cross(c, d, b)) < 0) return true;
    }
  }
  return false;
}

/** At most `n` of the samples, evenly through the list, for the heights (each needs a tile). */
export function thin<T>(list: T[], n: number): T[] {
  if (list.length <= n) return list;
  return Array.from({ length: n }, (_, i) => list[Math.floor((i * list.length) / n)]);
}

/** The terrain zoom for an area: fine for a valley, coarser for a district, so the tiles stay few. */
export function heightZoom(areaKm2: number): number {
  return areaKm2 < 300 ? 12 : areaKm2 < 5000 ? 10 : 8;
}

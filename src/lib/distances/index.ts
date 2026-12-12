/**
 * Road distances between towns, from six hub towns to every town we have a page for. The table
 * (index.json) is written by scripts/map/build-distances.ts: the OSRM routing engine's route over
 * roads mapped in OpenStreetMap, each checked to stay inside Nepal. Distances only: the engine's
 * driving times are not kept, because they are wrong for Nepal's hill roads.
 *
 * The rules here are pure; `ROADS` is the table. Server only (it holds the town list).
 */
import data from './index.json';
import { NEPAL_CITIES, cityCoords } from '@/lib/nepal-cities';

export interface RoadData {
  /** The day the table was built. */
  built: string;
  /** Town slugs, in the order that decides which of a pair comes first in its address. */
  towns: string[];
  hubs: string[];
  /** "first--second" → kilometres by road. */
  km: Record<string, number>;
  /** "first--second" → our towns the road passes, in the order it reaches them from the first. */
  via: Record<string, string[]>;
  /** Towns with no mapped road near their point → metres to the nearest. */
  noRoad: Record<string, number>;
  /** Pairs left out, with the reason. */
  skipped: Record<string, string>;
}

export const ROADS = data as unknown as RoadData;

const NAME = new Map(NEPAL_CITIES.map((c) => [c.slug, c.name]));
export const townName = (slug: string): string => NAME.get(slug) ?? slug;

/** The pair in the order its address and its files use, or null for a town we do not hold or the same town twice. */
export function orderPair(a: string, b: string, d: RoadData = ROADS): [string, string] | null {
  const i = d.towns.indexOf(a);
  const j = d.towns.indexOf(b);
  if (i < 0 || j < 0 || i === j) return null;
  return i < j ? [a, b] : [b, a];
}

const keyOf = (pair: [string, string]) => `${pair[0]}--${pair[1]}`;

/** Kilometres by road, either way round; null when none is held. */
export function roadKm(a: string, b: string, d: RoadData = ROADS): number | null {
  const pair = orderPair(a, b, d);
  const key = pair ? keyOf(pair) : null;
  return key && Object.hasOwn(d.km, key) ? d.km[key] : null;
}

/** The file of the road's line for a pair that has a distance. */
export function roadLineFile(a: string, b: string, d: RoadData = ROADS): string | null {
  const pair = orderPair(a, b, d);
  return pair && roadKm(a, b, d) != null ? `/map-assets/roads/${keyOf(pair)}.json` : null;
}

/** Our towns the road passes, in the order it reaches them going from `a` to `b`. */
export function viaTowns(a: string, b: string, d: RoadData = ROADS): string[] {
  const pair = orderPair(a, b, d);
  if (!pair) return [];
  const key = keyOf(pair);
  const list = Object.hasOwn(d.via, key) ? d.via[key] : [];
  return pair[0] === a ? list : [...list].reverse();
}

/** "kathmandu-to-pokhara" → the two towns as typed. Town slugs have hyphens of their own, so every split is tried. */
export function parsePairSlug(slug: string, d: RoadData = ROADS): [string, string] | null {
  const s = slug.toLowerCase();
  for (let i = s.indexOf('-to-'); i >= 0; i = s.indexOf('-to-', i + 1)) {
    const a = s.slice(0, i);
    const b = s.slice(i + 4);
    if (d.towns.includes(a) && d.towns.includes(b) && a !== b) return [a, b];
  }
  return null;
}

/**
 * What we can say about a pair: a road distance; or that one of the towns has no mapped road;
 * or nothing (neither town is a hub, or the pair was left out), which is no page.
 */
export type PairKind = 'road' | 'no-road' | null;

export function pairKind(a: string, b: string, d: RoadData = ROADS): PairKind {
  if (!orderPair(a, b, d)) return null;
  if (roadKm(a, b, d) != null) return 'road';
  const hub = d.hubs.includes(a) || d.hubs.includes(b);
  return hub && (Object.hasOwn(d.noRoad, a) || Object.hasOwn(d.noRoad, b)) ? 'no-road' : null;
}

/** True for a pair that was tried and left out: every route the engine offered between the two leaves Nepal. */
export function leftOut(a: string, b: string, d: RoadData = ROADS): boolean {
  const pair = orderPair(a, b, d);
  return !!pair && Object.hasOwn(d.skipped, keyOf(pair));
}

/** The town of a pair that no mapped road reaches, if one is. */
export function roadlessOf(a: string, b: string, d: RoadData = ROADS): string | null {
  return Object.hasOwn(d.noRoad, a) ? a : Object.hasOwn(d.noRoad, b) ? b : null;
}

/** A few of the towns on the way, spread along it (first, middle, last), for a sentence that cannot hold them all. */
export function viaSample(list: readonly string[], n = 3): string[] {
  if (list.length <= n) return [...list];
  return Array.from({ length: n }, (_, i) => list[Math.round((i * (list.length - 1)) / (n - 1))]);
}

/** The address of a pair's page, in its own order; null when there is no page. */
export function pairPath(a: string, b: string, d: RoadData = ROADS): string | null {
  const pair = orderPair(a, b, d);
  return pair && pairKind(a, b, d) ? `/distance/${pair[0]}-to-${pair[1]}` : null;
}

/** Every town we hold a road distance to from this one, nearest by road first. */
export function roadsFrom(slug: string, d: RoadData = ROADS): Array<{ slug: string; km: number }> {
  const out: Array<{ slug: string; km: number }> = [];
  for (const other of d.towns) {
    const km = other === slug ? null : roadKm(slug, other, d);
    if (km != null) out.push({ slug: other, km });
  }
  return out.sort((x, y) => x.km - y.km || d.towns.indexOf(x.slug) - d.towns.indexOf(y.slug));
}

/** Kilometres in a straight line between the points we place two towns at. */
export function straightKm(a: string, b: string): number | null {
  const p = cityCoords(a);
  const q = cityCoords(b);
  if (!p || !q) return null;
  const rad = Math.PI / 180;
  const h = Math.sin(((q.lat - p.lat) * rad) / 2) ** 2 + Math.cos(p.lat * rad) * Math.cos(q.lat * rad) * Math.sin(((q.lon - p.lon) * rad) / 2) ** 2;
  return Math.round(2 * 6371 * Math.asin(Math.sqrt(h)));
}

/** Every pair with a page, or (for the sitemap) only those with a road distance. */
export function allPairPaths(d: RoadData = ROADS, { roadOnly = false } = {}): string[] {
  const out: string[] = [];
  for (let i = 0; i < d.towns.length; i++) {
    for (let j = i + 1; j < d.towns.length; j++) {
      const p = pairPath(d.towns[i], d.towns[j], d);
      if (p && (!roadOnly || pairKind(d.towns[i], d.towns[j], d) === 'road')) out.push(p);
    }
  }
  return out;
}

export const ROADS_NOTE =
  'Measured along roads mapped in OpenStreetMap by the OSRM routing engine, between the points OnNepal places the two towns at: on the engine’s own route, or, where that runs through India, the first of its other routes that stays inside Nepal. It is not an official figure. The engine sometimes takes a small hill road that buses and trucks do not, so the road you travel may be longer; the map shows the road that was measured. Roads also close for landslides and works, most of all in the monsoon.';
export const ROADS_NO_TIME =
  'No driving time is given. The engine’s times assume speeds these roads do not allow (it puts Kathmandu to Pokhara at under three hours), so they would mislead.';

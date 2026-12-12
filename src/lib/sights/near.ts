/**
 * Places to see near a town, for the town pages. By distance alone, in a
 * straight line from the town's point in our table: no claim about which
 * district or municipality a place is in, and never "in the town".
 */
import { NEPAL_CITIES, nepalTownCoords } from '@/lib/nepal-cities';
import { SIGHTS } from './index';
import type { Sight } from './rules';

/**
 * How far out "near a town" reaches: the same 20 km the list itself uses to name a place's
 * nearest town, so a place that says "near Rajbiraj" is on Rajbiraj's page.
 */
export const NEAR_KM = 20;
/** How many the page lists in full; the rest are given by name only. */
export const NEAR_LIMIT = 20;
/** A World Heritage site leads a town's list only when it is this close: Bhaktapur's square is not Dhulikhel's. */
const HERITAGE_LEADS_KM = 4;

/**
 * A national park is an area, and its one point on the map can be far from the town people
 * reach it from. These towns are the usual way in, so the park heads their list, by hand.
 */
const GATEWAY: Record<string, string[]> = {
  bharatpur: ['Q1075023'],        // Chitwan National Park
  lukla: ['Q2211959'],            // Sagarmatha National Park
  'namche-bazaar': ['Q2211959'],
};

function kmBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180;
  const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.sqrt(x * x + y * y) * 6371;
}

export interface NearSight {
  sight: Sight;
  /** Kilometres in a straight line: exact, and to the nearest whole one. */
  exact: number;
  km: number;
}

/**
 * The places within `km` of a point: World Heritage that is close by first, then everything by
 * distance. `items` are the first `limit`; `rest` the others, in the same order.
 */
export function sightsNear(
  at: { lat: number; lon: number },
  sights: readonly Sight[] = SIGHTS,
  { km = NEAR_KM, limit = NEAR_LIMIT, first = [] }: { km?: number; limit?: number; first?: readonly string[] } = {},
): { items: NearSight[]; rest: NearSight[] } {
  const all: NearSight[] = [];
  for (const sight of sights) {
    if (sight.noPin) continue;
    const exact = kmBetween(at, sight);
    if (exact <= km || first.includes(sight.id)) all.push({ sight, exact, km: Math.round(exact) });
  }
  const lead = (x: NearSight) => (first.includes(x.sight.id) ? 0 : x.sight.heritage && x.exact <= HERITAGE_LEADS_KM ? 1 : 2);
  all.sort((a, b) => lead(a) - lead(b) || a.exact - b.exact || a.sight.name.localeCompare(b.sight.name, 'en'));
  return { items: all.slice(0, limit), rest: all.slice(limit) };
}

/**
 * The same for one of the Nepal towns we have a page for. Nothing for a city abroad, or for an
 * entry that is a district (Chitwan, Mustang): "near a district" from one unnamed point means nothing.
 */
export function sightsNearTown(slug: string, opts?: { km?: number; limit?: number }): { items: NearSight[]; rest: NearSight[] } {
  const town = NEPAL_CITIES.find((c) => c.slug === slug);
  const at = town ? nepalTownCoords(town.name) : null;
  return at ? sightsNear(at, SIGHTS, { ...opts, first: Object.hasOwn(GATEWAY, slug) ? GATEWAY[slug] : [] }) : { items: [], rest: [] };
}

/**
 * "about 9 km away", from the exact distance; under a kilometre, "less than 1 km away". Nothing
 * for a park or a whole heritage site: an area has no one distance.
 */
export function awayLine(sight: Pick<Sight, 'kind'>, exactKm: number): string | null {
  if (sight.kind === 'park' || sight.kind === 'heritage') return null;
  return exactKm < 1 ? 'less than 1 km away' : `about ${Math.round(exactKm)} km away`;
}

/**
 * Names for a sentence ("Lumbini, Maya Devi Temple, World Peace Pagoda"): an article title can
 * carry a qualifier after a comma or in brackets, which reads as two places in a list.
 */
export function placesInWords(names: readonly string[]): string {
  const short = names.map((n) => n.replace(/\s*\(.*\)\s*$/, '').replace(/,\s.*$/, '').trim());
  return [...new Set(short)].join(', ');
}

const SLUG_BY_NAME = new Map(NEPAL_CITIES.map((c) => [c.name, c.slug]));

/** The page of the town a place is listed as near, if we have one. */
export function townPathOf(s: Pick<Sight, 'near'>): string | null {
  const slug = s.near ? SLUG_BY_NAME.get(s.near) : undefined;
  return slug ? `/city/${slug}` : null;
}

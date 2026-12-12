/**
 * Places to see near a town, for the town pages. By distance alone, in a
 * straight line from the town's point in our table: no claim about which
 * district or municipality a place is in.
 */
import { NEPAL_CITIES, cityCoords } from '@/lib/nepal-cities';
import { SIGHTS } from './index';
import type { Sight } from './rules';

/** How far out "near a town" reaches, and how many the page lists. */
export const NEAR_KM = 15;
export const NEAR_LIMIT = 12;

function kmBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180;
  const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.sqrt(x * x + y * y) * 6371;
}

export interface NearSight { sight: Sight; km: number }

/**
 * The places within `km` of a point: World Heritage sites and zones first (they are what a
 * visitor comes for), then nearest first. `more` is how many the limit left out.
 */
export function sightsNear(
  at: { lat: number; lon: number },
  sights: readonly Sight[] = SIGHTS,
  { km = NEAR_KM, limit = NEAR_LIMIT }: { km?: number; limit?: number } = {},
): { items: NearSight[]; more: number } {
  const all: Array<NearSight & { exact: number }> = [];
  for (const sight of sights) {
    if (sight.noPin) continue;
    const exact = kmBetween(at, sight);
    if (exact <= km) all.push({ sight, km: Math.round(exact), exact });
  }
  all.sort((a, b) => Number(!!b.sight.heritage) - Number(!!a.sight.heritage) || a.exact - b.exact || a.sight.name.localeCompare(b.sight.name, 'en'));
  return { items: all.slice(0, limit).map(({ sight, km: k }) => ({ sight, km: k })), more: Math.max(0, all.length - limit) };
}

/** The same for one of the Nepal towns we have a page for; nothing for any other slug. */
export function sightsNearTown(slug: string, opts?: { km?: number; limit?: number }): { items: NearSight[]; more: number } {
  const at = NEPAL_CITIES.some((c) => c.slug === slug) ? cityCoords(slug) : null;
  return at ? sightsNear(at, SIGHTS, opts) : { items: [], more: 0 };
}

/** "in the town" within 2 km (a town is not a point), "about 9 km away" beyond. */
export function awayLine(km: number): string {
  return km <= 2 ? 'in the town' : `about ${km} km away`;
}

const SLUG_BY_NAME = new Map(NEPAL_CITIES.map((c) => [c.name, c.slug]));

/** The page of the town a place is listed as near, if we have one. */
export function townPathOf(s: Pick<Sight, 'near'>): string | null {
  const slug = s.near ? SLUG_BY_NAME.get(s.near) : undefined;
  return slug ? `/city/${slug}` : null;
}

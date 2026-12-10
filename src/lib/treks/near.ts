import { cityFacts } from '@/lib/city-facts';
import { trekBySlug, type TrekEntry } from './index';

/**
 * Treks whose mapped line comes within about 40 km of a Nepal city, nearest
 * first. Distances are straight-line kilometres to the nearest part of the
 * line, worked out from the trek geometry by scripts/map/build-city-facts.ts.
 */
export function treksNearCity(citySlug: string, limit = 6): Array<{ trek: TrekEntry; km: number }> {
  const out: Array<{ trek: TrekEntry; km: number }> = [];
  for (const [slug, km] of cityFacts(citySlug)?.near ?? []) {
    const trek = trekBySlug(slug);
    if (trek) out.push({ trek, km });
  }
  return out.slice(0, limit);
}

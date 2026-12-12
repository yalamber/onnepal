/**
 * Places to see in Nepal: the committed list (written by
 * scripts/map/build-sights.ts from Wikidata, CC0) and what the page makes of
 * it. About 45 KB with the names: fine for a page or the JSON route, but the map imports
 * only ./rules and fetches the list.
 */
import data from './index.json';
import { GROUPS, groupOf, type Sight, type SightGroup } from './rules';

export * from './rules';

export const SIGHTS = (data as unknown as { built: string; sights: Sight[] }).sights;
/** The day the list was read from Wikidata. */
export const SIGHTS_BUILT = (data as unknown as { built: string }).built;

/** Nepal's World Heritage properties. */
export const heritageSites = (): Sight[] => SIGHTS.filter((s) => s.heritage === 'site');
/** The seven monument zones of the Kathmandu Valley property. */
export const valleyZones = (): Sight[] => SIGHTS.filter((s) => s.heritage === 'zone');

/**
 * The places by section, each by name. Lumbini and the Kathmandu Valley are whole World Heritage
 * sites, not a temple or a lake: they are in the heritage section only.
 */
export function sightsByGroup(): Array<{ key: SightGroup; title: string; sights: Sight[] }> {
  return GROUPS.map((g) => ({
    key: g.key,
    title: g.title,
    sights: SIGHTS.filter((s) => s.kind !== 'heritage' && groupOf(s.kind) === g.key)
      .sort((a, b) => a.name.localeCompare(b.name, 'en') || a.id.localeCompare(b.id)),
  }));
}

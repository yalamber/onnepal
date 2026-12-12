/**
 * Places to see in Nepal: the committed list (written by
 * scripts/map/build-sights.ts from Wikidata, CC0) and what the page and the
 * map make of it. About 25 KB: fine to import into a page or serve as JSON.
 */
import type { Feature, FeatureCollection, Point } from 'geojson';
import data from './index.json';
import { GROUPS, KINDS, groupOf, kindLine, nearLine, type Sight, type SightGroup, type SightKind } from './rules';

export * from './rules';

export const SIGHTS = (data as unknown as { built: string; sights: Sight[] }).sights;
/** The day the list was read from Wikidata. */
export const SIGHTS_BUILT = (data as unknown as { built: string }).built;

/** Nepal's World Heritage properties. */
export const heritageSites = (): Sight[] => SIGHTS.filter((s) => s.heritage === 'site');
/** The seven monument zones of the Kathmandu Valley property. */
export const valleyZones = (): Sight[] => SIGHTS.filter((s) => s.heritage === 'zone');

export function sightsByGroup(): Array<{ key: SightGroup; title: string; sights: Sight[] }> {
  return GROUPS.map((g) => ({
    key: g.key,
    title: g.title,
    sights: SIGHTS.filter((s) => groupOf(s.kind) === g.key).sort((a, b) => a.name.localeCompare(b.name, 'en')),
  }));
}

function isSight(v: unknown): v is Sight {
  if (!v || typeof v !== 'object') return false;
  const s = v as Record<string, unknown>;
  return typeof s.id === 'string' && typeof s.name === 'string' && typeof s.wiki === 'string'
    && typeof s.lat === 'number' && Number.isFinite(s.lat) && typeof s.lon === 'number' && Number.isFinite(s.lon)
    && (KINDS as readonly string[]).includes(s.kind as string);
}

/** The map's pins from /api/sights. */
export function sightsToGeoJSON(envelope: unknown): FeatureCollection<Point> {
  const list = (envelope as { sights?: unknown } | null)?.sights;
  const features: Feature<Point>[] = [];
  for (const s of Array.isArray(list) ? list : []) {
    if (!isSight(s) || s.noPin) continue;
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [s.lon, s.lat] },
      properties: {
        id: s.id,
        name: s.name,
        group: groupOf(s.kind as SightKind),
        what: kindLine(s),
        near: nearLine(s) ?? '',
        wiki: s.wiki,
        heritage: s.heritage ? 1 : 0,
        rough: s.rough ? 1 : 0,
      },
    });
  }
  return { type: 'FeatureCollection', features };
}

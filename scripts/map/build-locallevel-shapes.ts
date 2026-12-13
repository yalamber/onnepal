/**
 * Writes public/map-assets/locallevels-all.json: every local level (municipality and rural municipality)
 * with its type, district and province and a simplified outline, holes kept, for finding which one a point is
 * in ("Coordinates to places", /coordinates-to-places). Simplified to about 30 m (`TOLERANCE`): the page flags
 * points nearer a boundary than `NEAR_BOUNDARY_M` in src/lib/coords.ts.
 *
 *   npx --yes tsx scripts/map/build-locallevel-shapes.ts
 *
 * Reads map-build/locallevels.geojson and map-build/outline.geojson (scripts/map/fetch-overlays.ts writes them). Fails unless it finds
 * Nepal's 753 local levels (two are drawn in two pieces and listed once).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import type { FeatureCollection, MultiLineString, MultiPolygon, Polygon } from 'geojson';
import { encodePolyline } from '../../src/lib/map/hash';
import { simplifyRing } from '../../src/lib/map/simplify';
import type { LngLat } from '../../src/lib/map/geo';

const TOLERANCE = 0.0003; // degrees, about 30 m

const fc = JSON.parse(readFileSync('map-build/locallevels.geojson', 'utf8')) as FeatureCollection<Polygon | MultiPolygon>;
const levels = fc.features.map((f) => {
  const p = f.properties as { name: string; type: string; district: string; province: string };
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  return {
    name: p.name, type: p.type, district: p.district, province: p.province,
    polys: polys.map((poly) => poly.map((ring) => encodePolyline(simplifyRing(ring as LngLat[], TOLERANCE)))),
  };
});
// Nepal's own outline, to tell a sliver between two simplified local levels (inside Nepal) from a point
// beyond the border.
const outline = JSON.parse(readFileSync('map-build/outline.geojson', 'utf8')) as FeatureCollection<MultiLineString>;
const nation = outline.features.flatMap((f) => f.geometry.coordinates).filter((r) => r.length >= 4)
  .map((ring) => encodePolyline(simplifyRing(ring as LngLat[], TOLERANCE)));
const distinct = new Set(levels.map((l) => `${l.district}|${l.name}`)).size;
if (distinct !== 753) throw new Error(`Expected 753 local levels, found ${distinct}`);
writeFileSync('public/map-assets/locallevels-all.json', JSON.stringify({
  source: 'Local level boundaries: Open Knowledge Nepal (MIT), after the Survey Department; simplified by OnNepal to about 30 m',
  toleranceDeg: TOLERANCE,
  nation,
  levels,
}));
console.log(`Wrote ${levels.length} shapes, ${distinct} local levels`);

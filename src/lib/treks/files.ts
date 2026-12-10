/**
 * The files a trek can be downloaded as. Self-contained (no parser
 * libraries), because the route handler that serves them runs in the worker.
 */
import type { LngLat } from '@/lib/map/geo';
import type { TrekEntry } from './types';

export const TREK_CREDIT = '© OpenStreetMap contributors, ODbL (openstreetmap.org/copyright)';
export const TREK_WARNING = 'For planning. Do not rely on it for navigation.';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n6 = (v: number) => String(Math.round(v * 1e6) / 1e6);
const pageUrl = (trek: TrekEntry) => `https://onnepal.com/treks/${trek.slug}`;

function describe(trek: TrekEntry): string {
  if (trek.traced) {
    return `${trek.name}: ${trek.lengthKm} km, traced by OnNepal along paths mapped in OpenStreetMap (there is no OpenStreetMap route for this trek). ${TREK_WARNING} ${TREK_CREDIT}. ${pageUrl(trek)}`;
  }
  const parts = trek.sections > 1 ? ` Mapped in ${trek.sections} separate sections, kept here as separate segments.` : '';
  return `${trek.name}: ${trek.lengthKm} km as mapped in OpenStreetMap.${parts} ${TREK_WARNING} ${TREK_CREDIT}. ${pageUrl(trek)}`;
}

/** GPX 1.1: one track, one segment per mapped section. */
export function trekGpx(trek: TrekEntry, sections: LngLat[][]): string {
  const segments = sections
    .map((s) => `    <trkseg>\n${s.map(([lon, lat]) => `      <trkpt lat="${n6(lat)}" lon="${n6(lon)}"/>`).join('\n')}\n    </trkseg>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="OnNepal (onnepal.com/treks)" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${esc(trek.name)}</name>
    <desc>${esc(describe(trek))}</desc>
    <copyright author="OpenStreetMap contributors"><license>https://opendatacommons.org/licenses/odbl/1-0/</license></copyright>
    <link href="${pageUrl(trek)}"><text>${esc(trek.name)} on OnNepal</text></link>
  </metadata>
  <trk>
    <name>${esc(trek.name)}</name>
    <desc>${esc(describe(trek))}</desc>
${segments}
  </trk>
</gpx>
`;
}

/** KML 2.2: one placemark whose geometry holds every section. */
export function trekKml(trek: TrekEntry, sections: LngLat[][]): string {
  const lines = sections
    .map((s) => `        <LineString><tessellate>1</tessellate><coordinates>${s.map(([lon, lat]) => `${n6(lon)},${n6(lat)},0`).join(' ')}</coordinates></LineString>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${esc(trek.name)}</name>
    <description>${esc(describe(trek))}</description>
    <Placemark>
      <name>${esc(trek.name)}</name>
      <description>${esc(describe(trek))}</description>
      <MultiGeometry>
${lines}
      </MultiGeometry>
    </Placemark>
  </Document>
</kml>
`;
}

export type TrekFileFormat = 'gpx' | 'kml';

/** `/treks/<slug>.gpx` or `.kml` → its parts; anything else → null. */
export function trekFileRequest(pathname: string): { slug: string; format: TrekFileFormat } | null {
  const m = /^\/treks\/([a-z0-9-]{1,80})\.(gpx|kml)$/.exec(pathname);
  return m ? { slug: m[1], format: m[2] as TrekFileFormat } : null;
}

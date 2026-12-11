/**
 * Treks shared by members: a member uploads a recording, nothing is public
 * until an admin approves it. Rules and file writers live here so the
 * browser, the API and the tests agree. Self-contained (no parser libraries):
 * the download route runs in the worker.
 */
import type { LngLat } from '@/lib/map/geo';
import { cleanRouteName } from '@/lib/map/saved-routes';
import { trekSlug } from './facts';
import { TREK_WARNING } from './files';
import { stripInvisible } from '@/lib/plain-text';

export const MAX_PENDING_SUGGESTIONS = 5;
/** Shorter than this is not a trek. */
export const MIN_SHARED_TREK_M = 1000;
export const MAX_TREK_NOTE = 240;

export type SharedTrekStatus = 'pending' | 'approved' | 'rejected';

/** A tidy trek name of 3 to 80 characters, or null. */
export function cleanTrekName(raw: unknown): string | null {
  const name = cleanRouteName(raw);
  return name && name.length >= 3 ? name : null;
}

/** The optional note as one line ('' when absent); null when it is not text or too long. */
export function cleanTrekNote(raw: unknown): string | null {
  if (raw == null) return '';
  if (typeof raw !== 'string') return null;
  const note = raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return note.length <= MAX_TREK_NOTE ? note : null;
}

/**
 * The name a trek is credited to, fixed when it is sent: the member's
 * display name at that moment, tidied. A later change of display name does
 * not alter a published credit (and so cannot put unreviewed text on a
 * published page).
 */
export function cleanCreditName(raw: unknown): string {
  if (typeof raw !== 'string') return 'a member';
  const name = stripInvisible(raw).replace(/\s+/g, ' ').trim().slice(0, 80).trim();
  return name || 'a member';
}

/** The page title: promises an elevation profile only when there is one. */
export function sharedTrekTitle(name: string, hasProfile: boolean): string {
  return `${name}${/trek|trail/i.test(name) ? '' : ' trek'}: ${hasProfile ? 'map, elevation profile and GPX' : 'map and GPX'}`;
}

/** A readable address that cannot collide: the name plus the start of the id. */
export function sharedTrekSlug(name: string, id: string): string {
  const tail = id.replace(/[^a-z0-9]/gi, '').slice(0, 6).toLowerCase();
  return `${trekSlug(name).slice(0, 80 - tail.length - 1).replace(/-+$/g, '')}-${tail}`;
}

/** Heights and profile for a shared trek, worked out in the reviewing admin's browser. */
export interface SharedTrekStats {
  highM: number;
  lowM: number;
  climbM: number;
  descentM: number;
  /** [km from the start, metres] */
  profile: Array<[number, number]>;
}

const inRange = (n: unknown, lo: number, hi: number): n is number => typeof n === 'number' && Number.isFinite(n) && n >= lo && n <= hi;

/** Checked and rounded figures, or null when absent or implausible. */
export function cleanTrekStats(raw: unknown): SharedTrekStats | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!inRange(r.highM, -100, 9000) || !inRange(r.lowM, -100, 9000) || r.lowM > r.highM) return null;
  if (!inRange(r.climbM, 0, 100_000) || !inRange(r.descentM, 0, 100_000)) return null;
  if (!Array.isArray(r.profile) || r.profile.length < 2 || r.profile.length > 200) return null;
  const profile: Array<[number, number]> = [];
  let last = -1;
  for (const p of r.profile) {
    if (!Array.isArray(p) || !inRange(p[0], 0, 5000) || !inRange(p[1], -100, 9000) || p[0] < last) return null;
    last = p[0];
    profile.push([Math.round(p[0] * 10) / 10, Math.round(p[1])]);
  }
  return { highM: Math.round(r.highM), lowM: Math.round(r.lowM), climbM: Math.round(r.climbM), descentM: Math.round(r.descentM), profile };
}

// ---- files -------------------------------------------------------------------

export interface SharedTrekFileInfo {
  slug: string;
  name: string;
  lengthKm: number;
  /** The member's display name. */
  by: string;
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n6 = (v: number) => String(Math.round(v * 1e6) / 1e6);
const pageUrl = (t: SharedTrekFileInfo) => `https://onnepal.com/treks/shared/${t.slug}`;

function describe(t: SharedTrekFileInfo): string {
  return `${t.name}: ${t.lengthKm} km, shared by ${t.by} on OnNepal. A member's own recording, looked over but not checked on the ground. ${TREK_WARNING} Licence: CC BY 4.0, credit "${t.by} via OnNepal". ${pageUrl(t)}`;
}

export function sharedTrekGpx(t: SharedTrekFileInfo, points: LngLat[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="OnNepal (onnepal.com/treks)" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${esc(t.name)}</name>
    <desc>${esc(describe(t))}</desc>
    <copyright author="${esc(t.by)} via OnNepal"><license>https://creativecommons.org/licenses/by/4.0/</license></copyright>
    <link href="${pageUrl(t)}"><text>${esc(t.name)} on OnNepal</text></link>
  </metadata>
  <trk>
    <name>${esc(t.name)}</name>
    <desc>${esc(describe(t))}</desc>
    <trkseg>
${points.map(([lon, lat]) => `      <trkpt lat="${n6(lat)}" lon="${n6(lon)}"/>`).join('\n')}
    </trkseg>
  </trk>
</gpx>
`;
}

export function sharedTrekKml(t: SharedTrekFileInfo, points: LngLat[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${esc(t.name)}</name>
    <description>${esc(describe(t))}</description>
    <Placemark>
      <name>${esc(t.name)}</name>
      <description>${esc(describe(t))}</description>
      <LineString><tessellate>1</tessellate><coordinates>${points.map(([lon, lat]) => `${n6(lon)},${n6(lat)},0`).join(' ')}</coordinates></LineString>
    </Placemark>
  </Document>
</kml>
`;
}

/** `/treks/shared/<slug>.gpx` or `.kml` → its parts; anything else → null. */
export function sharedTrekFileRequest(pathname: string): { slug: string; format: 'gpx' | 'kml' } | null {
  const m = /^\/treks\/shared\/([a-z0-9-]{1,80})\.(gpx|kml)$/.exec(pathname);
  return m ? { slug: m[1], format: m[2] as 'gpx' | 'kml' } : null;
}

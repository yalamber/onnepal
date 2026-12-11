/**
 * "What is nearest": a small index of hospitals and everyday essentials,
 * cut into half-degree squares and kept as static files in
 * public/map-assets/nearby/ (written by scripts/map/build-nearby.ts). The
 * browser reads the square a spot is in and the eight around it, so every
 * place within NEARBY_REACH_KM of the spot is known, whatever the map shows.
 * Pure: no imports, so it runs in the browser and in the build script.
 */

/** Side of a square, in degrees. */
export const NEARBY_CELL = 0.5;
/**
 * How far the answer can be trusted: the square a spot is in and the eight
 * around it reach at least half a degree in every direction, which at
 * Nepal's northern edge is 47 km east to west. Nothing beyond is listed.
 */
export const NEARBY_REACH_KM = 45;
/** The kinds the card looks for; a file stores each kind by its place in this list. */
export const NEARBY_KINDS = ['hospital', 'fuel', 'atm', 'bank', 'pharmacy', 'police'] as const;
export type NearbyKind = (typeof NEARBY_KINDS)[number];

export interface NearbyFeature { kind: string; name: string | null; lat: number; lng: number }
/** A square's file: [kind, longitude, latitude, name or 0] for each place. */
export interface NearbyFile { f: Array<[number, number, number, string | 0]> }

const col = (lng: number) => Math.floor(lng / NEARBY_CELL);
const row = (lat: number) => Math.floor(lat / NEARBY_CELL);
const key = (c: number, r: number) => `${c}_${r}`;

/** The square a spot is in, as the name of its file. */
export function cellOf(lat: number, lng: number): string {
  return key(col(lng), row(lat));
}

/** The square a spot is in and the eight around it. */
export function cellsAround(lat: number, lng: number): string[] {
  const out: string[] = [];
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) out.push(key(col(lng) + dc, row(lat) + dr));
  return out;
}

/** Sorts places into squares, ready to be written one file each. Kinds the card does not use are left out. */
export function packNearby(features: NearbyFeature[]): Map<string, NearbyFile> {
  const cells = new Map<string, NearbyFile>();
  for (const f of features) {
    const kind = (NEARBY_KINDS as readonly string[]).indexOf(f.kind);
    if (kind < 0 || !Number.isFinite(f.lat) || !Number.isFinite(f.lng)) continue;
    const id = cellOf(f.lat, f.lng);
    let cell = cells.get(id);
    if (!cell) cells.set(id, (cell = { f: [] }));
    // Five decimals is about a metre.
    cell.f.push([kind, Math.round(f.lng * 1e5) / 1e5, Math.round(f.lat * 1e5) / 1e5, f.name || 0]);
  }
  return cells;
}

/** The places in a square's file; a file that is not what was expected gives none. */
export function unpackNearby(file: unknown): NearbyFeature[] {
  const rows = (file as NearbyFile | null)?.f;
  if (!Array.isArray(rows)) return [];
  const out: NearbyFeature[] = [];
  for (const r of rows) {
    if (!Array.isArray(r)) continue;
    const [k, lng, lat, name] = r;
    const kind = NEARBY_KINDS[k as number];
    if (!kind || typeof lng !== 'number' || typeof lat !== 'number') continue;
    out.push({ kind, name: typeof name === 'string' && name ? name : null, lat, lng });
  }
  return out;
}

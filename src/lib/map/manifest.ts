/**
 * Which tile archives the map uses. The files live in R2 at
 * tiles/<name>.pmtiles and are served by the worker at /tiles/<name>/…
 * Names are versioned by build date, so tiles can be cached forever; to ship
 * new tiles, run scripts/map/build-tiles.sh, upload, and change these names.
 */
export const MAP_TILES = {
  basemap: 'nepal-basemap-20261209-b',
  overlays: 'nepal-overlays-20261212-0633',
  /** Petrol pumps, banks, pharmacies, police, bus parks and airports: read only while one of those layers is on. */
  essentials: 'nepal-essentials-20261211-2122',
  /** Search index, fonts and sprites are static files under this path (public/map-assets). */
  assets: '/map-assets',
  built: '2026-12-12',
  /**
   * The bucket's public address. On the live site the browser reads the
   * archives from here by HTTP range request, so tiles never touch the Worker
   * (the bucket's CORS rule allows https://onnepal.com: scripts/map/r2-cors.json).
   */
  publicBase: 'https://images.onnepal.com/tiles',
  /** Hosts that read tiles directly; everything else uses the /tiles route. */
  directHosts: ['onnepal.com'],
} as const satisfies Record<string, string | readonly string[]>;

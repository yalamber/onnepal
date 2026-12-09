/**
 * Which tile archives the map uses. The files live in R2 at
 * tiles/<name>.pmtiles and are served by the worker at /tiles/<name>/…
 * Names are versioned by build date, so tiles can be cached forever; to ship
 * new tiles, run scripts/map/build-tiles.sh, upload, and change these names.
 */
export const MAP_TILES = {
  basemap: 'nepal-basemap-20261209',
  overlays: 'nepal-overlays-20261209-1834',
  /** Search index, fonts and sprites are static files under this path (public/map-assets). */
  assets: '/map-assets',
  built: '2026-12-09',
} as const;

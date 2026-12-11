/**
 * The map's MapLibre style. One style holds all three base maps; switching
 * base only flips layer visibility (see baseVisibility), so overlays, drawn
 * routes and loaded data are never torn down by a style reload.
 */
import { layers as protomapsLayers, namedFlavor } from '@protomaps/basemaps';
import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';
import type { BaseKey } from './hash';
import { MAP_TILES } from './manifest';

// Credits live on the sources, so the map shows them for what is on screen
// (MapLibre lists the attribution of every source a visible layer uses).
// The basemap's own credit (Protomaps, © OpenStreetMap) comes from its TileJSON.
const CREDIT = {
  overlays:
    '<a href="https://protomaps.com" target="_blank" rel="noopener">Protomaps</a> · Boundaries: <a href="https://github.com/openknowledgenp/localboundaries" target="_blank" rel="noopener">Open Knowledge Nepal</a> (MIT) · Treks, peaks, health: © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
  dem: 'Terrain: Mapzen / AWS Terrain Tiles (<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">sources</a>)',
  gibs: 'Imagery: <a href="https://earthdata.nasa.gov/gibs" target="_blank" rel="noopener">NASA EOSDIS GIBS</a>',
};

/** Where vector tiles come from: our Worker route, or the archives in R2 directly. */
export type TileSource = { mode: 'worker' } | { mode: 'direct'; base: string };

/**
 * Direct on the live site (no Worker request per tile); the /tiles route
 * elsewhere, so local dev and preview builds work without the bucket's CORS rule.
 */
export function tileSourceFor(hostname: string): TileSource {
  return (MAP_TILES.directHosts as readonly string[]).includes(hostname)
    ? { mode: 'direct', base: MAP_TILES.publicBase }
    : { mode: 'worker' };
}

/**
 * tileSourceFor, plus a safety check: direct mode is used only if one small
 * test read of the basemap archive succeeds (`probe`). If the bucket is
 * unreachable from the browser for any reason (CORS rule removed, file
 * missing, network policy), the map falls back to the Worker route.
 */
export async function resolveTileSource(hostname: string, probe: (url: string) => Promise<boolean>): Promise<TileSource> {
  const wanted = tileSourceFor(hostname);
  if (wanted.mode !== 'direct') return wanted;
  try {
    if (await probe(`${wanted.base}/${MAP_TILES.basemap}.pmtiles`)) return wanted;
  } catch {
    // fall through
  }
  return { mode: 'worker' };
}

const OSM_CREDIT = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';

/**
 * Camera pitch to ease to when the user switches 3D terrain on or off, or
 * null to leave it alone. Only for the user's own toggle: a shared link keeps
 * the pitch it was shared with.
 */
export function pitchForTerrainToggle(on: boolean, pitch: number): number | null {
  if (on) return pitch < 30 ? 60 : null;
  return pitch > 0 ? 0 : null;
}

export const DEM_TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
export const DEM_MAXZOOM = 15;

const GIBS_LAYER = 'VIIRS_NOAA20_CorrectedReflectance_TrueColor';

/** Yesterday in Nepal: the latest day whose satellite passes are all in. */
export function satelliteDate(now: Date): string {
  const kathmandu = new Date(now.getTime() + (5 * 60 + 45) * 60_000);
  kathmandu.setUTCDate(kathmandu.getUTCDate() - 1);
  return kathmandu.toISOString().slice(0, 10);
}

// The basemap's country borders follow OpenStreetMap, which doesn't show
// Nepal's official 2020 map; we draw our own outline instead.
const DROPPED = new Set(['boundaries_country']);

const flavor = namedFlavor('light');
const allBasemap = (lang: string) =>
  (protomapsLayers('basemap', flavor, { lang }) as LayerSpecification[]).filter((l) => !DROPPED.has(l.id));
const LABEL_IDS = new Set(
  (protomapsLayers('basemap', flavor, { lang: 'en', labelsOnly: true }) as LayerSpecification[]).map((l) => l.id),
);
/** Labels that still make sense floating over coarse satellite imagery. */
const SATELLITE_LABELS = /^(places_|water_label|earth_label)/;


/** Visibility of every base-dependent layer for a base map. */
export function baseVisibility(base: BaseKey): Record<string, 'visible' | 'none'> {
  const out: Record<string, 'visible' | 'none'> = {};
  for (const l of allBasemap('en')) {
    const isLabel = LABEL_IDS.has(l.id);
    out[l.id] = base !== 'satellite' ? 'visible' : isLabel && SATELLITE_LABELS.test(l.id) ? 'visible' : 'none';
  }
  out.satellite = base === 'satellite' ? 'visible' : 'none';
  out.hillshade = base === 'terrain' ? 'visible' : 'none';
  out['contour-lines'] = base === 'terrain' ? 'visible' : 'none';
  out['contour-labels'] = base === 'terrain' ? 'visible' : 'none';
  return out;
}

/** text-field per label layer for a language (to switch labels in place). */
export function labelTextFields(lang: 'en' | 'ne'): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const l of allBasemap(lang)) {
    const field = (l.layout as { 'text-field'?: unknown } | undefined)?.['text-field'];
    if (field !== undefined) out[l.id] = field;
  }
  return out;
}

export function buildStyle(o: {
  base: BaseKey;
  origin: string;
  now: Date;
  lang: 'en' | 'ne';
  /** Tile URL template from maplibre-contour; omit to leave contour lines out. */
  contourTiles?: string;
  /** Defaults to the Worker route. Direct mode needs the pmtiles protocol registered with MapLibre. */
  tiles?: TileSource;
}): StyleSpecification {
  const tiles = o.tiles ?? { mode: 'worker' };
  const archive = (name: string) =>
    tiles.mode === 'direct' ? `pmtiles://${tiles.base}/${name}.pmtiles` : `${o.origin}/tiles/${name}/tilejson.json`;
  const visibility = baseVisibility(o.base);
  const withVisibility = <T extends LayerSpecification>(l: T): T =>
    ({ ...l, layout: { ...(l.layout ?? {}), visibility: visibility[l.id] ?? 'visible' } }) as T;

  // Outside the region our basemap covers there are no tiles: paint the
  // background as land so those areas read as plain terrain, not a grey block.
  const basemap = allBasemap(o.lang).map((l) =>
    l.type === 'background' ? { ...l, paint: { ...l.paint, 'background-color': flavor.earth } } : l,
  );
  // Imagery sits just above the background; relief goes under water and roads.
  const background = basemap.filter((l) => l.type === 'background');
  const rest = basemap.filter((l) => l.type !== 'background');
  const waterAt = Math.max(0, rest.findIndex((l) => l.id === 'water'));

  const satellite: LayerSpecification = { id: 'satellite', type: 'raster', source: 'gibs', paint: { 'raster-fade-duration': 150 } };
  const relief: LayerSpecification[] = [
    {
      id: 'hillshade', type: 'hillshade', source: 'dem',
      paint: {
        'hillshade-exaggeration': 0.45,
        'hillshade-shadow-color': '#5a4a3a',
        'hillshade-highlight-color': '#ffffff',
        'hillshade-accent-color': '#8a7a66',
      },
    },
  ];
  if (o.contourTiles) {
    relief.push(
      {
        id: 'contour-lines', type: 'line', source: 'contours', 'source-layer': 'contours',
        paint: {
          'line-color': 'rgba(120, 85, 50, 0.45)',
          // "level" is 1 for index contours (every 5th line).
          'line-width': ['match', ['get', 'level'], 1, 1.1, 0.5],
        },
      },
      {
        id: 'contour-labels', type: 'symbol', source: 'contours', 'source-layer': 'contours',
        filter: ['>', ['get', 'level'], 0],
        layout: {
          'symbol-placement': 'line',
          'text-size': 10,
          'text-field': ['concat', ['number-format', ['get', 'ele'], {}], ' m'],
          'text-font': ['Noto Sans Regular'],
        },
        paint: { 'text-color': 'rgba(100, 70, 40, 0.9)', 'text-halo-color': 'rgba(255,255,255,0.8)', 'text-halo-width': 1.2 },
      },
    );
  }

  const outline: LayerSpecification[] = [
    {
      id: 'nepal-outline-casing', type: 'line', source: 'overlays', 'source-layer': 'outline',
      paint: { 'line-color': '#ffffff', 'line-opacity': 0.7, 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 2.5, 10, 5] },
    },
    {
      id: 'nepal-outline', type: 'line', source: 'overlays', 'source-layer': 'outline',
      paint: { 'line-color': '#b3253a', 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 1, 10, 2] },
    },
  ];

  const layers: LayerSpecification[] = [
    ...background,
    satellite,
    ...rest.slice(0, waterAt),
    ...relief,
    ...rest.slice(waterAt),
    ...outline,
  ].map((l) => (l.id in visibility ? withVisibility(l) : l));

  return {
    version: 8,
    glyphs: `${o.origin}${MAP_TILES.assets}/fonts/{fontstack}/{range}.pbf`,
    sprite: `${o.origin}${MAP_TILES.assets}/sprites/v4/light`,
    sources: {
      // Through the Worker, the basemap's credit arrives in its TileJSON; read
      // directly, the archive protocol carries none, so it is stated here.
      basemap: { type: 'vector', url: archive(MAP_TILES.basemap), ...(tiles.mode === 'direct' ? { attribution: OSM_CREDIT } : {}) },
      overlays: { type: 'vector', url: archive(MAP_TILES.overlays), attribution: CREDIT.overlays },
      // An archive of its own, so its 11,000+ points weigh nothing until one of its layers is switched on.
      essentials: { type: 'vector', url: archive(MAP_TILES.essentials), attribution: OSM_CREDIT },
      // Two DEM sources on purpose: MapLibre recommends not sharing one
      // between hillshade and 3D terrain.
      dem: { type: 'raster-dem', tiles: [DEM_TILES], encoding: 'terrarium', tileSize: 256, maxzoom: DEM_MAXZOOM, attribution: CREDIT.dem },
      dem3d: { type: 'raster-dem', tiles: [DEM_TILES], encoding: 'terrarium', tileSize: 256, maxzoom: 13, attribution: CREDIT.dem },
      gibs: {
        type: 'raster',
        tiles: [
          `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${GIBS_LAYER}/default/${satelliteDate(o.now)}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`,
        ],
        tileSize: 256,
        maxzoom: 9,
        attribution: CREDIT.gibs,
      },
      ...(o.contourTiles ? { contours: { type: 'vector' as const, tiles: [o.contourTiles], maxzoom: 15, attribution: CREDIT.dem } } : {}),
    },
    layers,
  };
}


/**
 * The map's Nepal overlays: what each one draws, where its data comes from,
 * and what a click on it says. Vector overlays read the overlay tile archive
 * (source "overlays"); live ones read /api/data/<slug> into a GeoJSON source
 * named live-<key>.
 *
 * Labels use English names only: MapLibre can't shape Devanagari on its own
 * (the basemap ships pre-shaped glyphs), so Nepali names appear in popups,
 * where the browser renders them.
 */
import type { FeatureCollection, Geometry, Point } from 'geojson';
import { trekLinks, trekPageForOsmId } from '@/lib/treks/ids';
import type { LayerSpecification } from 'maplibre-gl';
import type { OverlayKey } from './hash';
import type { MapIconId } from './icons';
import { aqiLabel } from '@/lib/nepal-data';
import { weatherLabel } from '@/lib/open-data';
import { WEATHER_PLACES } from '@/lib/open-data-extra';

import { dayAndMonth, formatFlow } from '@/lib/rivers';
import { whatsOnToGeoJSON } from '@/lib/whats-on';
import { newsPopup, newsToGeoJSON } from './news-layer';
import { RAIN_CREDIT, RAIN_MAX_ZOOM, rainTiles } from './rain';
import { sightsToGeoJSON, wikipediaUrl } from '@/lib/sights/rules';
import { EVENT_ID, quakeDate, quakeYear } from '@/lib/big-quakes';
import { districtSlug } from '@/lib/districts/rules';
import {
  ELECTED_NOTE, HOUSE_CREDIT, HOUSE_NOTE, NONE, electedFill, electedPopup, houseFill, housePopup, rememberElected, rememberHouse,
  type ElectedEnvelope, type HouseEnvelope,
} from './elected';
import { POPULATION, POPULATION_CREDIT, POPULATION_YEAR, density, densityFill, districtPopulation, formatDensity, roundPeople, share, womenPer100Men } from '@/lib/population';

export interface PopupContent {
  title: string;
  subtitle?: string;
  rows: [string, string][];
  /** Things at this place, one per line: a link with a note beside it. */
  list?: Array<{ label: string; text: string; href: string; lang?: 'ne' }>;
  link?: { href: string; label: string };
  /** Further links, shown as given (no arrow); `download` saves the target as a file. */
  links?: Array<{ href: string; label: string; download?: boolean }>;
}

export interface OverlayDef {
  key: OverlayKey;
  label: string;
  group: 'Boundaries' | 'Outdoors' | 'Essentials' | 'Live data';
  legend: string;
  color?: string;
  /** The marker this overlay draws, shown beside its name in the layers panel. */
  icon?: MapIconId;
  dataPage?: string;
  /** Drawn beneath every other overlay: a fill that covers the country must not bury their lines and dots. */
  under?: boolean;
  /**
   * Attribution HTML for the map's credit line while this overlay is on, for one that draws
   * someone else's numbers on our own tiles. The map adds an empty source `credit-<key>` that
   * carries it; the overlay lists a layer on that source so it comes and goes with the rest.
   */
  credit?: string;
  /**
   * An image layer drawn from someone else's tiles (NASA's rain), in a raster source `raster-<key>`,
   * beneath the basemap's names. `tiles` gives the address for a time; the map asks `timeUrl` which
   * time is newest and draws that one.
   */
  raster?: { tiles: (time: string) => string; maxzoom: number; credit: string; timeUrl: string };
  layers: LayerSpecification[];
  /** Layers that answer clicks with a popup. */
  clickLayers: string[];
  /**
   * An overlay drawn on our own tiles with colours from an answer: the map fetches `url` when it is first shown
   * and sets each paint property `paint` returns ("Elected": local levels by their head's party).
   */
  styled?: { url: string; paint: (json: unknown) => Array<{ layer: string; property: string; value: unknown }> };
  live?: {
    slug: string;
    /** Where the data is read from when it is not a dataset at /api/data/<slug>. */
    url?: string;
    /** Attribution HTML for the map's credit line while this overlay is on. */
    credit: string;
    toGeoJSON: (envelope: unknown, now: number) => FeatureCollection<Point> | FeatureCollection<Geometry>;
  };
  popup: (props: Record<string, unknown>) => PopupContent;
}

type Props = Record<string, unknown>;
const FONT = ['Noto Sans Regular'];
const FONT_MEDIUM = ['Noto Sans Medium'];
const HALO = { 'text-halo-color': 'rgba(255,255,255,0.9)', 'text-halo-width': 1.4 };

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const whole = (v: number) => Math.round(v).toLocaleString('en-US');
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function nepalTime(ms: number): string {
  return `${new Date(ms).toLocaleString('en-US', {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kathmandu',
  })} NPT`;
}

/** How many things a "What's on" card lists before it points to the events page for the rest. */
const WHATS_ON_LIST = 6;

/** A "What's on" pin: the place, then each thing on there as a link to its page with its day beside it. */
export function whatsOnPopup(p: Props): PopupContent {
  let items: Array<{ title: string; when: string; href: string }> = [];
  try {
    const parsed: unknown = JSON.parse(str(p.items) ?? '[]');
    if (Array.isArray(parsed)) {
      items = parsed.filter((x): x is { title: string; when: string; href: string } =>
        !!x && typeof x.title === 'string' && typeof x.when === 'string' && typeof x.href === 'string'
        // Our own pages only: the list comes from our API, but a link is still checked before it is drawn.
        && /^\/(festival|events)\/[A-Za-z0-9_-]+$/.test(x.href));
    }
  } catch { /* no list: the pin still names its place */ }
  const more = items.length - WHATS_ON_LIST;
  return {
    title: str(p.place) ?? "What's on",
    ...(p.pin === 'town' ? { subtitle: 'Shown at the town centre, not at the venue' } : {}),
    rows: [],
    list: items.slice(0, WHATS_ON_LIST).map((i) => ({ label: i.title, text: i.when, href: i.href })),
    ...(more > 0 ? { link: { href: '/events', label: `${more} more on the events page` } } : {}),
  };
}

// ---- live data → GeoJSON ------------------------------------------------------

function listOf(envelope: unknown, key: string): Props[] {
  const data = (envelope as { data?: unknown } | null | undefined)?.data;
  const list = (data as Record<string, unknown> | null | undefined)?.[key];
  return Array.isArray(list) ? (list.filter((x) => x && typeof x === 'object') as Props[]) : [];
}

const CITY_AT = new Map(WEATHER_PLACES.map((p) => [p.slug, { lat: p.lat, lon: p.lon }]));

function points(items: Props[], toProps: (item: Props) => Props | null): FeatureCollection<Point> {
  const features: FeatureCollection<Point>['features'] = [];
  for (const item of items) {
    // Weather rows cached before they carried coordinates: place them by city.
    const known = typeof item.slug === 'string' ? CITY_AT.get(item.slug) : undefined;
    const lon = num(item.lon) ?? known?.lon ?? null;
    const lat = num(item.lat) ?? known?.lat ?? null;
    if (lon == null || lat == null) continue;
    const properties = toProps(item);
    if (properties) features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [lon, lat] }, properties });
  }
  return { type: 'FeatureCollection', features };
}

export function quakesToGeoJSON(envelope: unknown): FeatureCollection<Point> {
  return points(listOf(envelope, 'quakes'), (q) => {
    const mag = num(q.mag);
    if (mag == null) return null;
    return { mag, place: str(q.place) ?? '', timeMs: num(q.timeMs) ?? 0, depthKm: num(q.depthKm), url: str(q.url) };
  });
}

/** Magnitude 6 and above since 1900: `data.largest.quakes` in the earthquakes JSON. */
export function bigQuakesToGeoJSON(envelope: unknown): FeatureCollection<Point> {
  const largest = ((envelope as { data?: { largest?: unknown } } | null)?.data?.largest ?? null) as { quakes?: unknown } | null;
  const list = Array.isArray(largest?.quakes) ? (largest.quakes.filter((x) => x && typeof x === 'object') as Props[]) : [];
  return points(list, (q) => {
    const mag = num(q.mag);
    const timeMs = num(q.timeMs);
    const id = str(q.id);
    if (mag == null || timeMs == null || !id || !EVENT_ID.test(id)) return null;
    return {
      id, mag, timeMs, year: String(quakeYear(timeMs)), mag_label: `${mag.toFixed(1)} · ${quakeYear(timeMs)}`,
      title: str(q.name) ?? str(q.place) ?? 'Earthquake', place: str(q.place), depthKm: num(q.depthKm), source: str(q.source),
    };
  });
}

export function firesToGeoJSON(envelope: unknown, now: number): FeatureCollection<Point> {
  return points(listOf(envelope, 'hotspots'), (h) => {
    const timeMs = num(h.timeMs) ?? 0;
    const near = h.near as { name?: unknown; km?: unknown } | null | undefined;
    return {
      timeMs,
      frp: num(h.frp) ?? 0,
      night: h.night === true,
      recent: now - timeMs < 86_400_000,
      near_name: str(near?.name),
      near_km: num(near?.km),
    };
  });
}

export function airToGeoJSON(envelope: unknown): FeatureCollection<Point> {
  return points(listOf(envelope, 'places'), (p) => {
    const aqi = num(p.aqi);
    if (aqi == null) return null;
    const band = aqiLabel(aqi);
    return { name: str(p.name) ?? '', slug: str(p.slug), aqi, pm25: num(p.pm25), tone: band.tone, band: band.label };
  });
}

/** The rivers as the JSON lists them: one point each, carrying its words so the popup has nothing to work out. */
export function riversToGeoJSON(envelope: unknown): FeatureCollection<Point> {
  return points(listOf(envelope, 'rivers'), (r) => {
    const flow = num(r.flow);
    const river = str(r.river);
    if (flow == null || !river) return null;
    const look = (r.outlook ?? null) as Props | null;
    const usual = (r.vsUsual ?? null) as Props | null;
    return {
      river, river_ne: str(r.riverNe), place: str(r.place), flow, date: str(r.date),
      flow_label: formatFlow(flow),
      usual: str(usual?.text), trend: str(r.trend),
      // No yardstick, no level: the dot stays the plain colour and the popup makes no claim.
      level: str(look?.level), outlook: str(look?.text),
    };
  });
}

export function weatherToGeoJSON(envelope: unknown): FeatureCollection<Point> {
  return points(listOf(envelope, 'places'), (p) => {
    const tempC = num(p.tempC);
    if (tempC == null) return null;
    const today = Array.isArray(p.forecast) ? (p.forecast[0] as Props | undefined) : undefined;
    const code = num(p.weatherCode);
    return {
      name: str(p.name) ?? '',
      slug: str(p.slug),
      tempC,
      temp_label: `${Math.round(tempC)}°`,
      condition: code == null ? '' : weatherLabel(code),
      maxC: num(today?.maxC),
      minC: num(today?.minC),
    };
  });
}

// ---- layers ---------------------------------------------------------------------

const tiles = (layer: string) => ({ source: 'overlays', 'source-layer': layer }) as const;

function adminLabel(
  id: string, level: string, minzoom: number, maxzoom: number, size: number, color: string, font: string[] = FONT_MEDIUM,
): LayerSpecification {
  return {
    id, type: 'symbol', ...tiles('labels'), minzoom, maxzoom,
    filter: ['==', ['get', 'level'], level],
    layout: { 'text-field': ['get', 'name'], 'text-font': font, 'text-size': size, 'text-max-width': 7, 'text-padding': 6 },
    paint: { 'text-color': color, ...HALO },
  };
}

const AQI_COLOR: unknown = ['match', ['get', 'tone'], 'good', '#3b6a52', 'moderate', '#c47a1d', '#b3253a'];

/** What each kind of essential is called in a popup when it has no name of its own. */
const ESSENTIAL_NAME: Record<string, string> = {
  fuel: 'Petrol pump', bank: 'Bank', atm: 'Cash machine (ATM)', pharmacy: 'Pharmacy', police: 'Police', bus: 'Bus park', airport: 'Airport',
};

/**
 * Everyday essentials from OpenStreetMap, one layer per need. All read the
 * `essentials` tile layer and differ in which `type`s they show. From afar
 * they are dots (there are thousands of banks); up close, icons; closer
 * still, names.
 */
/** Essentials have a tile archive of their own (see `style.ts`). */
const ESSENTIAL_TILES = { source: 'essentials', 'source-layer': 'essentials' } as const;

function essential(o: {
  key: OverlayKey; label: string; legend: string; color: string; icon: MapIconId;
  types: string[]; iconImage: unknown; iconsFrom: number; labelsFrom: number;
}): OverlayDef {
  const only = ['in', ['get', 'type'], ['literal', o.types]];
  return {
    key: o.key, label: o.label, group: 'Essentials', color: o.color, icon: o.icon, legend: o.legend,
    layers: [
      {
        id: `ov-${o.key}-dot`, type: 'circle', ...ESSENTIAL_TILES, maxzoom: o.iconsFrom, filter: only,
        paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 7, 1.6, o.iconsFrom, 3.6], 'circle-color': o.color, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 0.8 },
      },
      {
        id: `ov-${o.key}-icon`, type: 'symbol', ...ESSENTIAL_TILES, minzoom: o.iconsFrom, filter: only,
        layout: {
          'icon-image': o.iconImage, 'icon-size': ['interpolate', ['linear'], ['zoom'], o.iconsFrom, 0.65, o.iconsFrom + 4, 1],
          'icon-allow-overlap': true, 'icon-ignore-placement': true,
        },
      },
      {
        id: `ov-${o.key}-label`, type: 'symbol', ...ESSENTIAL_TILES, minzoom: o.labelsFrom, filter: ['all', only, ['has', 'label']],
        layout: { 'text-field': ['get', 'label'], 'text-font': FONT, 'text-size': 10.5, 'text-offset': [0, 1.15], 'text-anchor': 'top', 'text-max-width': 9 },
        paint: { 'text-color': o.color, ...HALO },
      },
    ] as unknown as LayerSpecification[],
    clickLayers: [`ov-${o.key}-dot`, `ov-${o.key}-icon`],
    popup: (p) => {
      const type = str(p.type) ?? '';
      const rows: [string, string][] = [];
      const kind = ESSENTIAL_NAME[type];
      if (str(p.name) && kind) rows.push(['Kind', kind]);
      // Only when it names someone: tiles built before the conversion learnt this still say "private".
      if (str(p.operator) && !/^(private|public|government|govt\.?|community|ngo|yes|no|unknown)$/i.test(String(p.operator))) rows.push(['Run by', String(p.operator)]);
      if (p.atm === true) rows.push(['Cash machine', 'Yes']);
      if (str(p.code)) rows.push(['Airport code', String(p.code)]);
      return {
        title: str(p.name) ?? kind ?? 'Place',
        ...(str(p.name_ne) ? { subtitle: String(p.name_ne) } : {}),
        rows,
      };
    },
  };
}

const NOT_COMPLETE = 'From OpenStreetMap; not a complete list';
const ESSENTIALS: OverlayDef[] = [
  essential({ key: 'fuel', label: 'Petrol pumps', color: '#b45309', icon: 'onn-fuel', types: ['fuel'], iconImage: 'onn-fuel', iconsFrom: 9, labelsFrom: 13, legend: `600+. ${NOT_COMPLETE}` }),
  essential({
    key: 'money', label: 'Banks & ATMs', color: '#1d4ed8', icon: 'onn-bank', types: ['bank', 'atm'],
    iconImage: ['match', ['get', 'type'], 'atm', 'onn-atm', 'onn-bank'], iconsFrom: 12, labelsFrom: 14.5, legend: `6,600+ branches and 1,100+ cash machines. ${NOT_COMPLETE}`,
  }),
  essential({ key: 'pharmacy', label: 'Pharmacies', color: '#15803d', icon: 'onn-pharmacy', types: ['pharmacy'], iconImage: 'onn-pharmacy', iconsFrom: 11, labelsFrom: 14, legend: `1,700+. ${NOT_COMPLETE}` }),
  essential({ key: 'police', label: 'Police', color: '#1e3a5f', icon: 'onn-police', types: ['police'], iconImage: 'onn-police', iconsFrom: 10, labelsFrom: 13, legend: `900 offices and posts. ${NOT_COMPLETE}. Emergency: 100` }),
  essential({
    key: 'transport', label: 'Bus parks & airports', color: '#6d28d9', icon: 'onn-bus', types: ['bus', 'airport'],
    iconImage: ['match', ['get', 'type'], 'airport', 'onn-airport', 'onn-bus'], iconsFrom: 8, labelsFrom: 11, legend: `650+ bus parks and stops, and airports and airstrips. ${NOT_COMPLETE}`,
  }),
];

export const OVERLAYS: OverlayDef[] = [
  {
    key: 'provinces', label: 'Provinces', group: 'Boundaries', color: '#6d4aa8',
    legend: '7 provinces',
    layers: [
      { id: 'ov-provinces-line', type: 'line', ...tiles('provinces'), paint: { 'line-color': '#6d4aa8', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 1.2, 10, 2.4], 'line-opacity': 0.85 } },
      adminLabel('ov-provinces-label', 'province', 4, 8.5, 13, '#4b2f7d'),
    ],
    clickLayers: [],
    popup: (p) => ({ title: `${str(p.name) ?? 'Province'} Province`, rows: [] }),
  },
  {
    key: 'districts', label: 'Districts', group: 'Boundaries', color: '#5a6470',
    legend: '77 districts',
    layers: [
      { id: 'ov-districts-line', type: 'line', ...tiles('districts'), paint: { 'line-color': '#5a6470', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.6, 11, 1.6], 'line-dasharray': [3, 2] } },
      adminLabel('ov-districts-label', 'district', 7, 11.5, 12, '#3b4350'),
    ],
    clickLayers: [],
    popup: (p) => ({ title: `${str(p.name) ?? 'District'} District`, rows: str(p.province) ? [['Province', String(p.province)]] : [] }),
  },
  {
    // The districts coloured by how many people live in each square kilometre. The numbers are
    // not in the tiles: the colour is matched on the district's name (`densityFill`).
    key: 'density', label: 'People per km²', group: 'Boundaries', color: '#1b7589', dataPage: '/data/population', under: true, credit: POPULATION_CREDIT,
    legend: `By district; darker is denser, from under 50 to over 800. A UNFPA projection for ${POPULATION_YEAR}, not a census count. Click a district for its numbers`,
    layers: [
      { id: 'ov-density-fill', type: 'fill', ...tiles('districts'), paint: { 'fill-color': densityFill(POPULATION.districts), 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0.7, 11, 0.38] } },
      { id: 'ov-density-line', type: 'line', ...tiles('districts'), paint: { 'line-color': '#ffffff', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.6, 11, 1.4] } },
      adminLabel('ov-density-label', 'district', 7, 11.5, 12, '#12303a'),
      { id: 'ov-density-credit', type: 'circle', source: 'credit-density' },
    ] as unknown as LayerSpecification[],
    clickLayers: ['ov-density-fill'],
    popup: (p) => {
      const d = districtPopulation(str(p.name));
      const title = `${str(p.name) ?? 'District'} District`;
      if (!d) return { title, rows: [] };
      return {
        title,
        subtitle: `${d.province} Province · a projection for ${POPULATION_YEAR} (UNFPA), not a census count`,
        rows: [
          ['People', `about ${roundPeople(d.total)}`],
          ['Per km²', formatDensity(density(d))],
          ['Under 15', share(d.under15, d.total)],
          ['65 and over', share(d.over65, d.total)],
          ['Women per 100 men', String(womenPer100Men(d))],
        ],
        link: { href: `/district/${districtSlug(d.name)}`, label: `${d.name} district page` },
        links: [{ href: '/data/population', label: 'All 77 districts' }],
      };
    },
  },
  {
    key: 'locallevels', label: 'Local levels', group: 'Boundaries', color: '#0e7490',
    legend: '753 municipalities and rural municipalities. Zoom in; click one for details',
    layers: [
      { id: 'ov-locallevels-fill', type: 'fill', ...tiles('locallevels'), paint: { 'fill-color': '#0e7490', 'fill-opacity': 0.04 } },
      { id: 'ov-locallevels-line', type: 'line', ...tiles('locallevels'), paint: { 'line-color': '#0e7490', 'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.3, 12, 1.2], 'line-opacity': 0.8 } },
      adminLabel('ov-locallevels-label', 'locallevel', 9.3, 24, 11, '#155e75'),
    ],
    clickLayers: ['ov-locallevels-fill'],
    popup: (p) => ({
      title: str(p.name) ?? 'Local level',
      rows: ([['Type', str(p.type)], ['District', str(p.district)], ['Province', str(p.province)]] as [string, string | null][])
        .filter((r): r is [string, string] => r[1] != null),
    }),
  },
  {
    // Local levels shaded by the party of their mayor or chair, as recorded. Nothing about elections is in the tiles:
    // the colours come from /api/map/elected, matched on district and name (`electedFill`).
    key: 'elected', label: 'Elected: mayors and chairs', group: 'Boundaries', color: '#0072B2', dataPage: '/elections/local-2022/mayors-and-chairs', under: true,
    legend: `${ELECTED_NOTE} Click a local level for its head and deputy`,
    styled: {
      url: '/api/map/elected',
      paint: (json) => {
        const env = json as ElectedEnvelope;
        rememberElected(env);
        return [{ layer: 'ov-elected-fill', property: 'fill-color', value: electedFill(env) }];
      },
    },
    layers: [
      { id: 'ov-elected-fill', type: 'fill', ...tiles('locallevels'), paint: { 'fill-color': NONE.color, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0.78, 11, 0.45] } },
      { id: 'ov-elected-line', type: 'line', ...tiles('locallevels'), paint: { 'line-color': '#ffffff', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.3, 11, 1.2] } },
      adminLabel('ov-elected-label', 'locallevel', 9.3, 24, 11, '#1f2937'),
    ],
    clickLayers: ['ov-elected-fill'],
    popup: (p) => electedPopup(p),
  },
  {
    // The 165 constituencies shaded by the party of their member as recorded. The outlines are a static file read
    // when the layer is first shown (`live`); the colours come from /api/map/house (`styled`), matched on slug.
    key: 'house', label: 'Elected: House constituencies', group: 'Boundaries', color: '#6A3D9A', dataPage: '/elections/house-2026/members', under: true,
    legend: `${HOUSE_NOTE} Click a constituency for its member`,
    live: {
      slug: 'house-shapes', url: '/map-assets/constituencies.json', credit: HOUSE_CREDIT,
      toGeoJSON: (e) => ({ type: 'FeatureCollection', features: ((e as FeatureCollection<Geometry>)?.features ?? []) }),
    },
    styled: {
      url: '/api/map/house',
      paint: (json) => {
        const env = json as HouseEnvelope;
        rememberHouse(env);
        return [{ layer: 'ov-house-fill', property: 'fill-color', value: houseFill(env) }];
      },
    },
    layers: [
      { id: 'ov-house-fill', type: 'fill', source: 'live-house', paint: { 'fill-color': NONE.color, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0.78, 11, 0.45] } },
      { id: 'ov-house-line', type: 'line', source: 'live-house', paint: { 'line-color': '#ffffff', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.6, 11, 1.6] } },
      {
        id: 'ov-house-label', type: 'symbol', source: 'live-house', minzoom: 7.5,
        layout: { 'text-field': ['get', 'name'], 'text-font': FONT_MEDIUM, 'text-size': 11, 'text-allow-overlap': false },
        paint: { 'text-color': '#1f2937', ...HALO },
      },
    ] as unknown as LayerSpecification[],
    clickLayers: ['ov-house-fill'],
    popup: (p) => housePopup(p),
  },
  {
    key: 'protected', label: 'Protected areas', group: 'Boundaries', color: '#3b6a52',
    legend: 'National parks and reserves',
    layers: [
      { id: 'ov-protected-fill', type: 'fill', ...tiles('protected'), paint: { 'fill-color': '#3b6a52', 'fill-opacity': 0.16 } },
      { id: 'ov-protected-line', type: 'line', ...tiles('protected'), paint: { 'line-color': '#3b6a52', 'line-width': 1.2 } },
      adminLabel('ov-protected-label', 'protected', 6.5, 24, 11.5, '#2c5140', ['Noto Sans Italic']),
    ],
    clickLayers: ['ov-protected-fill'],
    popup: (p) => ({ title: str(p.name) ?? 'Protected area', rows: str(p.type) ? [['Type', String(p.type)]] : [] }),
  },
  {
    key: 'treks', label: 'Trekking routes', group: 'Outdoors', color: '#c2410c', dataPage: '/treks',
    legend: '120+ hiking routes mapped in OpenStreetMap',
    layers: [
      { id: 'ov-treks-casing', type: 'line', ...tiles('treks'), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-opacity': 0.8, 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 2.5, 12, 5] } },
      { id: 'ov-treks-line', type: 'line', ...tiles('treks'), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#c2410c', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 1.2, 12, 2.8] } },
      {
        id: 'ov-treks-label', type: 'symbol', ...tiles('treks'), minzoom: 8, filter: ['has', 'label'],
        layout: { 'symbol-placement': 'line', 'text-field': ['get', 'label'], 'text-font': FONT_MEDIUM, 'text-size': 11.5, 'symbol-spacing': 420 },
        paint: { 'text-color': '#9a3412', ...HALO },
      },
    ],
    clickLayers: ['ov-treks-casing'],
    popup: (p) => {
      const km = num(p.length_km);
      // A route with a page of its own, or an unnamed leg of a longer trek that has one.
      const page = trekPageForOsmId(p.osm_id);
      return {
        title: str(p.name) ?? page?.name ?? 'Hiking route',
        ...(str(p.name_ne) ? { subtitle: String(p.name_ne) } : {}),
        rows: km != null ? [[str(p.name) || !page ? 'Length mapped' : 'This leg', `${whole(km)} km`]] : [],
        ...(page ? { links: trekLinks(page.slug) } : {}),
      };
    },
  },
  {
    key: 'peaks', label: 'Peaks', group: 'Outdoors', color: '#44403c', icon: 'onn-peak',
    legend: '3,200+ summits; the highest show first',
    layers: [
      {
        // A summit mark; the higher peak is drawn on top where two meet.
        id: 'ov-peaks-dot', type: 'symbol', ...tiles('peaks'),
        filter: ['>=', ['coalesce', ['get', 'ele'], 0], ['step', ['zoom'], 7500, 7.5, 6500, 9, 5000, 10.5, 3000, 12, 0]],
        layout: {
          'icon-image': 'onn-peak', 'icon-size': ['interpolate', ['linear'], ['zoom'], 6, 0.6, 12, 0.95],
          'icon-allow-overlap': true, 'icon-ignore-placement': true, 'symbol-sort-key': ['coalesce', ['get', 'ele'], 0],
        },
      },
      {
        id: 'ov-peaks-label', type: 'symbol', ...tiles('peaks'),
        filter: ['all', ['has', 'label'], ['>=', ['coalesce', ['get', 'ele'], 0], ['step', ['zoom'], 7500, 7.5, 6500, 9, 5000, 10.5, 3000, 12, 0]]],
        layout: {
          'text-field': ['case', ['has', 'ele'], ['concat', ['get', 'label'], '\n', ['number-format', ['get', 'ele'], { 'max-fraction-digits': 0 }], ' m'], ['get', 'label']],
          'text-font': FONT, 'text-size': 11, 'text-offset': [0, 0.95], 'text-anchor': 'top', 'text-max-width': 8,
          'symbol-sort-key': ['-', 0, ['coalesce', ['get', 'ele'], 0]],
        },
        paint: { 'text-color': '#292524', ...HALO },
      },
    ],
    clickLayers: ['ov-peaks-dot'],
    popup: (p) => {
      const ele = num(p.ele);
      return {
        title: str(p.name) ?? 'Unnamed peak',
        ...(str(p.name_ne) ? { subtitle: String(p.name_ne) } : {}),
        rows: ele != null ? [['Elevation', `${whole(ele)} m`]] : [],
      };
    },
  },
  {
    key: 'health', label: 'Hospitals & clinics', group: 'Outdoors', color: '#be123c', icon: 'onn-hospital',
    legend: '800+ hospitals and 3,700 clinics and health posts from OpenStreetMap. A hospital here is one tagged as a hospital and named as one. Not a complete register',
    layers: [
      {
        // From afar there are too many for icons: dots, then icons from zoom 10.
        id: 'ov-health-dot', type: 'circle', ...tiles('health'), maxzoom: 10,
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 7, ['match', ['get', 'type'], 'hospital', 2.5, 1.5], 13, ['match', ['get', 'type'], 'hospital', 6, 4]],
          'circle-color': ['match', ['get', 'type'], 'hospital', '#be123c', '#e879a0'],
          'circle-stroke-color': '#ffffff', 'circle-stroke-width': 1,
        },
      },
      {
        id: 'ov-health-icon', type: 'symbol', ...tiles('health'), minzoom: 10,
        layout: {
          'icon-image': ['match', ['get', 'type'], 'hospital', 'onn-hospital', 'onn-clinic'],
          'icon-size': ['interpolate', ['linear'], ['zoom'], 10, 0.6, 14, 1],
          'icon-allow-overlap': true, 'icon-ignore-placement': true, 'symbol-sort-key': ['match', ['get', 'type'], 'hospital', 1, 0],
        },
      },
      {
        id: 'ov-health-label', type: 'symbol', ...tiles('health'), minzoom: 12.5, filter: ['has', 'label'],
        layout: { 'text-field': ['get', 'label'], 'text-font': FONT, 'text-size': 10.5, 'text-offset': [0, 1.15], 'text-anchor': 'top', 'text-max-width': 9 },
        paint: { 'text-color': '#9f1239', ...HALO },
      },
    ],
    clickLayers: ['ov-health-dot', 'ov-health-icon'],
    popup: (p) => ({
      title: str(p.name) ?? 'Health facility',
      ...(str(p.name_ne) ? { subtitle: String(p.name_ne) } : {}),
      // "Clinic" covers health posts and health centres too (`healthType`).
      rows: str(p.type) ? [['Type', p.type === 'hospital' ? 'Hospital' : 'Clinic or health post']] : [],
    }),
  },
  ...ESSENTIALS,
  // After hospitals and the everyday essentials: a town has hundreds of those, and they are drawn
  // without thinning, so a place to see beneath them would be buried.
  {
    key: 'sights', label: 'Sights', group: 'Outdoors', color: '#b45309', icon: 'onn-sight-heritage', dataPage: '/sights',
    legend: 'The World Heritage sites, and temples, stupas, palaces, museums, lakes, waterfalls and caves that have a Wikipedia article; not a complete list. Zoom in for more',
    live: {
      slug: 'sights',
      url: '/api/sights',
      credit: 'Sights: <a href="https://www.wikidata.org" target="_blank" rel="noopener">Wikidata</a> (CC0)',
      toGeoJSON: (e) => sightsToGeoJSON(e),
    },
    layers: [
      {
        // Everything but the World Heritage sites: from zoom 8, thinned where pins crowd, all of them
        // from zoom 11. The name is in the same layer as its pin, so a name can never hide a pin.
        id: 'ov-sights-icon', type: 'symbol', source: 'live-sights', minzoom: 8,
        filter: ['!=', ['get', 'heritage'], 1],
        layout: {
          'icon-image': ['match', ['get', 'group'], 'sacred', 'onn-sight-sacred', 'built', 'onn-sight-built', 'water', 'onn-sight-water', 'onn-sight-wild'],
          'icon-size': ['interpolate', ['linear'], ['zoom'], 8, 0.8, 12, 1],
          'icon-allow-overlap': ['step', ['zoom'], false, 11, true],
          'icon-ignore-placement': ['step', ['zoom'], false, 11, true],
          'text-field': ['step', ['zoom'], '', 11, ['get', 'name']],
          'text-font': FONT, 'text-size': 10.5, 'text-offset': [0, 1.15], 'text-anchor': 'top', 'text-max-width': 9, 'text-optional': true,
        },
        paint: { 'text-color': '#431407', ...HALO },
      },
      {
        // The World Heritage sites and the Kathmandu Valley's seven zones: at every zoom, above the
        // rest, never thinned. Named from zoom 9, where the names do not sit on one another.
        id: 'ov-sights-heritage', type: 'symbol', source: 'live-sights',
        filter: ['==', ['get', 'heritage'], 1],
        layout: {
          'icon-image': 'onn-sight-heritage',
          'icon-size': ['interpolate', ['linear'], ['zoom'], 5, 0.7, 12, 1],
          'icon-allow-overlap': true, 'icon-ignore-placement': true,
          'text-field': ['step', ['zoom'], '', 9, ['get', 'name']],
          'text-font': FONT_MEDIUM, 'text-size': 11, 'text-offset': [0, 1.25], 'text-anchor': 'top', 'text-max-width': 9, 'text-optional': true,
        },
        paint: { 'text-color': '#431407', ...HALO },
      },
    ],
    clickLayers: ['ov-sights-heritage', 'ov-sights-icon'],
    popup: (p) => {
      const rows: [string, string][] = [];
      if (str(p.what)) rows.push(['What', String(p.what)]);
      if (str(p.near)) rows.push(['Where', cap(String(p.near))]);
      if (p.rough === 1) rows.push(['Position', 'Approximate: given only to about a kilometre']);
      const wiki = str(p.wiki);
      return {
        title: str(p.name) ?? 'A place to see',
        // The map draws Latin names only; the Nepali one is shown here.
        ...(str(p.ne) ? { subtitle: String(p.ne) } : {}),
        rows,
        ...(wiki ? { link: { href: wikipediaUrl(wiki), label: 'Wikipedia' } } : {}),
      };
    },
  },
  {
    key: 'quakes', label: 'Earthquakes', group: 'Live data', color: '#7c2d12', dataPage: '/data/earthquakes',
    legend: 'Magnitude 4+ in the last 90 days (USGS)',
    live: { slug: 'earthquakes', credit: '<a href="https://earthquake.usgs.gov" target="_blank" rel="noopener">USGS</a> (public domain)', toGeoJSON: (e) => quakesToGeoJSON(e) },
    layers: [
      {
        id: 'ov-quakes-dot', type: 'circle', source: 'live-quakes',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['get', 'mag'], 4, 6, 5, 11, 6, 18, 7.5, 30],
          'circle-color': ['interpolate', ['linear'], ['get', 'mag'], 4, '#f59e0b', 5, '#ea580c', 6, '#b3253a'],
          'circle-opacity': 0.55, 'circle-stroke-color': '#7c2d12', 'circle-stroke-width': 1.2,
        },
      },
      {
        id: 'ov-quakes-label', type: 'symbol', source: 'live-quakes',
        layout: { 'text-field': ['number-format', ['get', 'mag'], { 'min-fraction-digits': 1, 'max-fraction-digits': 1 }], 'text-font': FONT_MEDIUM, 'text-size': 11, 'text-allow-overlap': true },
        paint: { 'text-color': '#431407', ...HALO },
      },
    ],
    clickLayers: ['ov-quakes-dot'],
    popup: (p) => {
      const mag = num(p.mag);
      const depth = num(p.depthKm);
      const url = str(p.url);
      const rows: [string, string][] = [];
      if (str(p.place)) rows.push(['Where', String(p.place)]);
      if (num(p.timeMs)) rows.push(['When', nepalTime(Number(p.timeMs))]);
      if (depth != null) rows.push(['Depth', `${whole(depth)} km`]);
      return {
        title: mag != null ? `M${mag.toFixed(1)} earthquake` : 'Earthquake',
        rows,
        ...(url && url.startsWith('https://earthquake.usgs.gov/') ? { link: { href: url, label: 'USGS event page' } } : {}),
      };
    },
  },
  {
    key: 'bigquakes', label: 'Large earthquakes since 1900', group: 'Live data', color: '#7f1d1d', dataPage: '/data/earthquakes',
    legend: 'The catalogued ones of magnitude 6 and above, 1900 to now; the early record is incomplete and less certain. USGS; before 1973, the ISC-GEM catalogue (CC BY-SA 3.0)',
    live: {
      slug: 'earthquakes',
      credit: 'Earthquakes: <a href="https://earthquake.usgs.gov" target="_blank" rel="noopener">USGS</a>; before 1973, <a href="https://doi.org/10.31905/d808b825" target="_blank" rel="noopener">ISC-GEM Earthquake Catalogue</a>, International Seismological Centre (<a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener">CC BY-SA 3.0</a>)',
      toGeoJSON: (e) => bigQuakesToGeoJSON(e),
    },
    layers: [
      {
        id: 'ov-bigquakes-dot', type: 'circle', source: 'live-bigquakes',
        // Area grows with magnitude; the largest are drawn first so smaller ones stay on top and clickable.
        layout: { 'circle-sort-key': ['-', 0, ['get', 'mag']] },
        paint: {
          'circle-radius': ['interpolate', ['exponential', 1.8], ['get', 'mag'], 6, 9, 7, 18, 8, 34],
          'circle-color': '#b3253a', 'circle-opacity': 0.32, 'circle-stroke-color': '#7f1d1d', 'circle-stroke-width': 1.4,
        },
      },
      {
        id: 'ov-bigquakes-label', type: 'symbol', source: 'live-bigquakes',
        layout: { 'text-field': ['get', 'mag_label'], 'text-font': FONT_MEDIUM, 'text-size': 11, 'symbol-sort-key': ['-', 0, ['get', 'mag']] },
        paint: { 'text-color': '#450a0a', ...HALO },
      },
    ] as unknown as LayerSpecification[],
    clickLayers: ['ov-bigquakes-dot'],
    popup: (p) => {
      const mag = num(p.mag);
      const id = str(p.id);
      const rows: [string, string][] = [];
      if (num(p.timeMs) != null) rows.push(['When', quakeDate(Number(p.timeMs))]);
      if (str(p.place) && str(p.place) !== str(p.title)) rows.push(['Where', String(p.place)]);
      // Before 1973 the catalogue's depth is often an assumed value: not shown as if measured.
      if (num(p.depthKm) != null && str(p.source) !== 'isc-gem') rows.push(['Depth', `${whole(Number(p.depthKm))} km`]);
      rows.push(['Catalogue', str(p.source) === 'isc-gem' ? 'ISC-GEM (CC BY-SA 3.0), through USGS' : 'USGS']);
      return {
        title: `${mag != null ? `M${mag.toFixed(1)} ` : ''}${str(p.title) ?? 'earthquake'}`,
        rows,
        ...(id && EVENT_ID.test(id) ? { link: { href: `https://earthquake.usgs.gov/earthquakes/eventpage/${id}`, label: 'USGS event page' } } : {}),
      };
    },
  },
  {
    key: 'fires', label: 'Fire hotspots', group: 'Live data', color: '#c47a1d', icon: 'onn-fire-recent', dataPage: '/data/fires',
    legend: 'Satellite heat detections, last 7 days (NASA FIRMS). Red = last 24 hours',
    live: { slug: 'fires', credit: '<a href="https://firms.modaps.eosdis.nasa.gov" target="_blank" rel="noopener">NASA FIRMS</a>', toGeoJSON: firesToGeoJSON },
    layers: [
      {
        id: 'ov-fires-dot', type: 'circle', source: 'live-fires', maxzoom: 8,
        layout: { 'circle-sort-key': ['case', ['get', 'recent'], 1, 0] },
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, 2.5, 11, 6],
          'circle-color': ['case', ['get', 'recent'], '#b3253a', '#c47a1d'],
          'circle-opacity': ['case', ['get', 'recent'], 0.9, 0.6],
          'circle-stroke-color': '#ffffff', 'circle-stroke-width': 0.6,
        },
      },
      {
        id: 'ov-fires-icon', type: 'symbol', source: 'live-fires', minzoom: 8,
        layout: {
          'icon-image': ['case', ['get', 'recent'], 'onn-fire-recent', 'onn-fire'],
          'icon-size': ['interpolate', ['linear'], ['zoom'], 8, 0.7, 12, 1.1],
          'icon-allow-overlap': true, 'icon-ignore-placement': true, 'symbol-sort-key': ['case', ['get', 'recent'], 1, 0],
        },
        paint: { 'icon-opacity': ['case', ['get', 'recent'], 1, 0.75] },
      },
    ],
    clickLayers: ['ov-fires-dot', 'ov-fires-icon'],
    popup: (p) => {
      const rows: [string, string][] = [];
      if (num(p.timeMs)) rows.push(['Detected', nepalTime(Number(p.timeMs))]);
      if (str(p.near_name) && num(p.near_km) != null) rows.push(['Near', `${whole(Number(p.near_km))} km from ${p.near_name}`]);
      if (num(p.frp) != null) rows.push(['Power', `${Number(p.frp).toFixed(1)} MW`]);
      rows.push(['Pass', p.night === true ? 'Night' : 'Day']);
      return { title: 'Fire hotspot', rows, link: { href: '/data/fires', label: 'About this data' } };
    },
  },
  {
    key: 'rivers', label: 'River flow', group: 'Live data', color: '#1d6fa5', dataPage: '/data/rivers',
    legend: 'Modelled flow on 20 rivers, in m³/s. A dot turns amber when the highest of the week\'s forecasts reaches the stretch\'s typical yearly peak, red when most do. A model, not gauge readings or flood warnings',
    live: { slug: 'rivers', credit: 'River flow: <a href="https://open-meteo.com/en/docs/flood-api" target="_blank" rel="noopener">Open-Meteo</a> (CC BY 4.0); contains modified Copernicus Emergency Management Service information', toGeoJSON: (e) => riversToGeoJSON(e) },
    layers: [
      {
        id: 'ov-rivers-dot', type: 'circle', source: 'live-rivers',
        paint: {
          // Bigger for more water (by the square root, so area follows flow); colour only changes when the forecast is high.
          'circle-radius': ['interpolate', ['linear'], ['sqrt', ['get', 'flow']], 0, 9, 20, 13, 70, 19, 130, 24],
          'circle-color': ['match', ['get', 'level'], 'watch', '#b45309', 'high', '#b91c1c', 'very-high', '#7f1d1d', '#1d6fa5'],
          'circle-opacity': 0.92, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 1.5,
        },
        // Where two rivers meet, the smaller one's dot goes on top of the larger.
        layout: { 'circle-sort-key': ['-', 0, ['get', 'flow']] },
      },
      {
        id: 'ov-rivers-value', type: 'symbol', source: 'live-rivers',
        layout: { 'text-field': ['get', 'flow_label'], 'text-font': FONT_MEDIUM, 'text-size': 10.5, 'symbol-sort-key': ['get', 'flow'] },
        paint: { 'text-color': '#ffffff' },
      },
      {
        id: 'ov-rivers-label', type: 'symbol', source: 'live-rivers',
        layout: { 'text-field': ['get', 'river'], 'text-font': FONT_MEDIUM, 'text-size': 11.5, 'text-offset': [0, 1.9], 'text-anchor': 'top', 'text-optional': true },
        paint: { 'text-color': '#12425f', ...HALO },
      },
    ] as unknown as LayerSpecification[],
    clickLayers: ['ov-rivers-dot'],
    popup: (p) => {
      const rows: [string, string][] = [];
      if (num(p.flow) != null) rows.push(['Flow', `${formatFlow(Number(p.flow))} m³/s${str(p.usual) ? `, ${p.usual}` : ''}`]);
      if (str(p.trend)) rows.push(['Past week', cap(String(p.trend))]);
      if (str(p.outlook)) rows.push(['Next 7 days', String(p.outlook)]);
      return {
        title: `${str(p.river) ?? 'River'}${str(p.place) ? ` near ${p.place}` : ''}`,
        subtitle: `${str(p.river_ne) ? `${p.river_ne} · ` : ''}the model${str(p.date) ? ` for ${dayAndMonth(String(p.date))}` : ''}, not a gauge reading or a flood warning`,
        rows,
        link: { href: '/data/rivers', label: 'All rivers' },
      };
    },
  },
  {
    key: 'air', label: 'Air quality', group: 'Live data', color: '#b3253a', dataPage: '/data/air',
    legend: 'US AQI right now in 17 cities (Open-Meteo)',
    live: { slug: 'weather', credit: '<a href="https://open-meteo.com" target="_blank" rel="noopener">Open-Meteo</a> (CC BY 4.0)', toGeoJSON: (e) => airToGeoJSON(e) },
    layers: [
      {
        id: 'ov-air-dot', type: 'circle', source: 'live-air',
        paint: { 'circle-radius': 15, 'circle-color': AQI_COLOR as never, 'circle-opacity': 0.92, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 1.5 },
      },
      {
        id: 'ov-air-label', type: 'symbol', source: 'live-air',
        layout: { 'text-field': ['to-string', ['get', 'aqi']], 'text-font': FONT_MEDIUM, 'text-size': 11.5, 'text-allow-overlap': true, 'text-ignore-placement': true },
        paint: { 'text-color': '#ffffff' },
      },
    ],
    clickLayers: ['ov-air-dot'],
    popup: (p) => {
      const rows: [string, string][] = [];
      if (num(p.aqi) != null) rows.push(['US AQI', `${p.aqi} · ${str(p.band) ?? ''}`]);
      if (num(p.pm25) != null) rows.push(['PM2.5', `${p.pm25} µg/m³`]);
      return { title: str(p.name) ?? 'Air quality', rows, link: { href: '/data/air', label: 'Air quality data' } };
    },
  },
  {
    key: 'weather', label: 'Weather now', group: 'Live data', color: '#0e7490', dataPage: '/data/weather',
    legend: 'Current temperature in 17 cities (Open-Meteo)',
    live: { slug: 'weather', credit: '<a href="https://open-meteo.com" target="_blank" rel="noopener">Open-Meteo</a> (CC BY 4.0)', toGeoJSON: (e) => weatherToGeoJSON(e) },
    layers: [
      {
        id: 'ov-weather-dot', type: 'circle', source: 'live-weather',
        paint: { 'circle-radius': 15, 'circle-color': '#ffffff', 'circle-opacity': 0.95, 'circle-stroke-color': '#0e7490', 'circle-stroke-width': 1.5, 'circle-translate': [0, -34] },
      },
      {
        id: 'ov-weather-label', type: 'symbol', source: 'live-weather',
        layout: { 'text-field': ['get', 'temp_label'], 'text-font': FONT_MEDIUM, 'text-size': 12, 'text-allow-overlap': true, 'text-ignore-placement': true, 'text-offset': [0, -2.85] },
        paint: { 'text-color': '#155e75' },
      },
    ],
    clickLayers: ['ov-weather-dot'],
    popup: (p) => {
      const rows: [string, string][] = [];
      if (str(p.temp_label)) rows.push(['Now', [p.temp_label, str(p.condition)].filter(Boolean).join(' · ')]);
      if (num(p.maxC) != null && num(p.minC) != null) rows.push(['Today', `${p.maxC}° / ${p.minC}°`]);
      return { title: str(p.name) ?? 'Weather', rows, link: { href: '/data/weather', label: '7-day forecast' } };
    },
  },
  // NASA's satellite rain estimate: an image, beneath the names and every other overlay.
  {
    key: 'rain', label: 'Recent rain', group: 'Live data', color: '#45c000',
    legend: 'Rain estimated from satellites (NASA GPM IMERG), a 30-minute average a few hours old, in cells about 10 km across. An estimate, weakest over the high mountains: not a forecast or a warning',
    under: true,
    raster: { tiles: rainTiles, maxzoom: RAIN_MAX_ZOOM, credit: RAIN_CREDIT, timeUrl: '/api/map/rain' },
    layers: [
      { id: 'ov-rain-image', type: 'raster', source: 'raster-rain', paint: { 'raster-opacity': 0.72, 'raster-fade-duration': 0, 'raster-resampling': 'linear' } },
    ],
    clickLayers: [],
    popup: () => ({ title: 'Rain', rows: [] }),
  },
  // Town centres, like the air and weather dots, so drawn after them (and clicked before them).
  {
    key: 'news', label: 'News', group: 'Live data', color: '#334155', icon: 'onn-news', dataPage: '/news',
    legend: 'Towns and districts that headlines of the last two days name. A story names the place; it may not have happened there. A district\'s pin marks the district, not a place in it',
    live: {
      slug: 'news',
      url: '/api/map/news',
      credit: 'Headlines: the publishers, via <a href="https://onnepal.com/news" target="_blank" rel="noopener">OnNepal news</a>',
      toGeoJSON: (e, now) => newsToGeoJSON(e, now),
    },
    layers: [
      {
        id: 'ov-news-icon', type: 'symbol', source: 'live-news',
        layout: {
          'icon-image': 'onn-news',
          'icon-size': ['interpolate', ['linear'], ['zoom'], 5, 0.85, 12, 1],
          'icon-allow-overlap': true, 'icon-ignore-placement': true,
          // Sort keys draw lower values first: the newest story goes on top.
          'symbol-sort-key': ['get', 'newest'],
          // Beside the town centre, not on it: "What's on" pins the same towns' centres.
          'icon-offset': [-14, -10],
        },
      },
      {
        id: 'ov-news-label', type: 'symbol', source: 'live-news', minzoom: 6.5,
        layout: { 'text-field': ['get', 'label'], 'text-font': FONT_MEDIUM, 'text-size': 11, 'text-offset': [-1.25, -2.1], 'text-anchor': 'bottom', 'text-max-width': 10, 'text-optional': true },
        paint: { 'text-color': '#1e293b', ...HALO },
      },
    ],
    clickLayers: ['ov-news-icon'],
    popup: (p) => newsPopup(p),
  },
  // Last, so its pins are drawn above (and are clicked before) the air and weather dots, which sit
  // on the same town centres.
  {
    key: 'whatson', label: "What's on", group: 'Live data', color: '#b3253a', icon: 'onn-festival', dataPage: '/festivals',
    legend: 'Festivals at a main place to see them, and events at their town, on now or in the next 90 days',
    live: {
      slug: 'whats-on',
      url: '/api/whats-on',
      credit: 'Festival places: <a href="https://www.wikidata.org" target="_blank" rel="noopener">Wikidata</a> (CC0)',
      toGeoJSON: (e, now) => whatsOnToGeoJSON(e, now),
    },
    layers: [
      {
        id: 'ov-whatson-icon', type: 'symbol', source: 'live-whatson',
        layout: {
          'icon-image': ['match', ['get', 'kind'], 'festival', 'onn-festival', 'onn-event'],
          'icon-size': ['interpolate', ['linear'], ['zoom'], 5, 0.8, 12, 1],
          'icon-allow-overlap': true, 'icon-ignore-placement': true,
          // What is on now is drawn above what is still to come.
          'symbol-sort-key': ['get', 'now'],
        },
      },
      {
        id: 'ov-whatson-label', type: 'symbol', source: 'live-whatson',
        layout: { 'text-field': ['get', 'label'], 'text-font': FONT_MEDIUM, 'text-size': 11.5, 'text-offset': [0, 1.25], 'text-anchor': 'top', 'text-max-width': 10, 'text-optional': true },
        paint: { 'text-color': '#5f0f1d', ...HALO },
      },
    ],
    clickLayers: ['ov-whatson-icon'],
    popup: (p) => whatsOnPopup(p),
  },
];

/**
 * Click-for-details for provinces and districts: they have no fill of their
 * own, so the answer comes from the local level under the click.
 */
export function adminPopup(localLevel: Props | undefined | null, active: readonly OverlayKey[]): PopupContent | null {
  const district = str(localLevel?.district);
  const province = str(localLevel?.province);
  if (active.includes('districts') && district) {
    return { title: `${district} District`, rows: province ? [['Province', province]] : [] };
  }
  if (active.includes('provinces') && province) return { title: `${province} Province`, rows: [] };
  return null;
}

const BY_LAYER = new Map<string, OverlayDef>(OVERLAYS.flatMap((o) => o.layers.map((l) => [l.id, o] as const)));

export function overlayByLayerId(layerId: string): OverlayDef | undefined {
  return BY_LAYER.get(layerId);
}

/**
 * Always-present invisible layer over the local levels, so "what's here" can
 * name the municipality under a point even when that overlay is switched off.
 */
export const LOCALLEVELS_HIT_LAYER: LayerSpecification = {
  id: 'locallevels-hit', type: 'fill', source: 'overlays', 'source-layer': 'locallevels', paint: { 'fill-opacity': 0 },
};

/**
 * The same for districts: their tiles reach further out than local levels
 * do, and they cover the national parks, which belong to no local level.
 */
export const DISTRICTS_HIT_LAYER: LayerSpecification = {
  id: 'districts-hit', type: 'fill', source: 'overlays', 'source-layer': 'districts', paint: { 'fill-opacity': 0 },
};

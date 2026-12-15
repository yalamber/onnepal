'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import './map.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { GeoJSONSource, Map as MlMap, MapMouseEvent, Popup, RasterTileSource } from 'maplibre-gl';
import { dataLinkFromHash, withoutDataLink } from '@/lib/map/data-link';
import { DEFAULT_STATE, NEPAL_BOUNDS, decodePolyline, decodeState, encodeState, hasExplicitView, savedRouteIdFromHash, trekSlugFromHash, type BaseKey, type MapState, type OverlayKey } from '@/lib/map/hash';
import { nepalLimits } from '@/lib/map/bounds';
import { DEM_TILES, baseVisibility, buildStyle, labelTextFields, pitchForTerrainToggle, resolveTileSource, satelliteDate } from '@/lib/map/style';
import { DISTRICTS_HIT_LAYER, LOCALLEVELS_HIT_LAYER, OVERLAYS, adminPopup, overlayByLayerId } from '@/lib/map/overlays';
import { HOUSE_KEY, LOCAL_KEY, keyGroups } from '@/lib/map/elected';
import { popupAnchorBelow } from '@/lib/map/popup-anchor';
import { nearestIndex, type LngLat } from '@/lib/map/geo';
import { LayersPanel } from './layers-panel';
import { MapTools } from './map-tools';
import { popupNode } from './feature-popup';
import { MapSpotlight } from './map-spotlight';
import { LayerChips } from './layer-chips';
import { TrekFinder } from './trek-finder';
import { MapPhotos } from './map-photos';
import { showPlaceCard } from './place-card';
import { pointInNepal } from '@/lib/open-data-extra';
import { DENSITY_CLASSES, POPULATION_YEAR } from '@/lib/population';
import { RAIN_CLASSES, rainWhen } from '@/lib/map/rain';
import { OFFERED_KEY, offerLayers, readOffered } from '@/lib/map/home-defaults';
import type { Spotlight } from '@/lib/map/spotlight-cycle';
import { MAP_ICONS, iconDataUrl, isMapIcon } from '@/lib/map/icons';

const STORAGE_KEY = 'onnepal-map-state';
const LIVE_TTL_MS = 10 * 60_000;
const EMPTY = { type: 'FeatureCollection' as const, features: [] };
const PANEL_OPTIONS = OVERLAYS.map(({ key, label, group, legend, color, icon, dataPage }) => ({ key, label, group, legend, color, icon, dataPage }));
/** Icons are drawn at three times their shown size, so they stay sharp on dense screens. */
const ICON_SCALE = 3;
// Until the map has loaded and the limit for this screen is worked out (`nepalLimits`), the part of the world our
// basemap covers. Tall on purpose: on a narrow phone, fitting Nepal's width shows about 14° of latitude.
const MAX_BOUNDS: [[number, number], [number, number]] = [[72, 17], [96, 39]];

/**
 * State to start from: the link if it has one, else the last visit, else
 * defaults. `fit` is true when nothing says where to look, and the map then
 * fits all of Nepal to whatever screen it is on.
 */
function storedState(): MapState & { fit: boolean; fromLink: boolean } {
  const fromHash = decodeState(window.location.hash);
  if (Object.keys(fromHash).length > 0) return { ...DEFAULT_STATE, ...fromHash, fit: !hasExplicitView(fromHash), fromLink: fromHash.overlays !== undefined };
  try {
    const saved = decodeState(window.localStorage.getItem(STORAGE_KEY) ?? '');
    if (Object.keys(saved).length > 0) return { ...DEFAULT_STATE, ...saved, tracks: [], fit: !hasExplicitView(saved), fromLink: false };
  } catch {
    // private mode etc.: defaults are fine
  }
  return { ...DEFAULT_STATE, fit: true, fromLink: false };
}

/** The state to start from, with any of the page's own layers (`offer`) not yet offered to this visitor switched on. */
function initialState(offer: readonly OverlayKey[] = []): MapState & { fit: boolean } {
  const { fromLink, ...start } = storedState();
  if (!offer.length) return start;
  let before: string[] = [];
  try { before = readOffered(window.localStorage.getItem(OFFERED_KEY)); } catch { /* private mode: offered every visit */ }
  const { overlays, offered } = offerLayers(start.overlays, offer, before, fromLink);
  try { window.localStorage.setItem(OFFERED_KEY, offered.join(',')); } catch { /* as above */ }
  return { ...start, overlays };
}

/** Show these lines on a small, view-only map (a trek page): no tools, no link or storage writes. */
export interface MapEmbed {
  /** Lines to draw (a trek's sections); may be empty. */
  sections: LngLat[][];
  /** [west, south, east, north] */
  bbox: [number, number, number, number];
  /** Base map; terrain when not given. */
  base?: BaseKey;
  /** Overlays to switch on (a city page shows clinics, treks and boundaries). */
  overlays?: OverlayKey[];
}

export default function NepalMap({ embed, spotlights, offerLayers: offer }: {
  embed?: MapEmbed;
  spotlights?: Spotlight[];
  /** Layers this page switches on for each visitor once (the homepage's News); see home-defaults.ts. */
  offerLayers?: readonly OverlayKey[];
} = {}) {
  const embedRef = useRef(embed);
  const offerRef = useRef(offer);
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [base, setBase] = useState<BaseKey>(DEFAULT_STATE.base);
  const [overlays, setOverlays] = useState<OverlayKey[]>(DEFAULT_STATE.overlays);
  const [terrain3d, setTerrain3d] = useState(false);
  const [lang, setLang] = useState<'en' | 'ne'>('en');
  const [panelOpen, setPanelOpen] = useState(false);
  const [satDay] = useState(() => satelliteDate(new Date()));
  const [loadingKeys, setLoadingKeys] = useState<OverlayKey[]>([]);
  const [failedKeys, setFailedKeys] = useState<OverlayKey[]>([]);
  /** For an image overlay (the rain), the time its picture is for, once known; null when it could not be asked. */
  const [rasterTimes, setRasterTimes] = useState<Partial<Record<OverlayKey, string | null>>>({});
  /** Bumped every ten minutes while an image overlay is on: asks for a newer picture and rewords "hours ago". */
  const [rasterTick, setRasterTick] = useState(0);
  const liveCache = useRef(new Map<string, { at: number; json: unknown }>());
  const popupRef = useRef<Popup | null>(null);
  /** The card for a clicked spot, while one is open, and the short wait before one opens. */
  const placeRef = useRef<Popup | null>(null);
  const placeTimer = useRef<number | null>(null);
  /** Two things the row of buttons opens that are not layers: the photo pins and the trek finder. */
  const [photosOn, setPhotosOn] = useState(false);
  const [finderOpen, setFinderOpen] = useState(false);
  const mlRef = useRef<typeof import('maplibre-gl') | null>(null);
  /** Set while a drawing tool owns clicks, so features don't pop up under it. */
  const toolActiveRef = useRef(false);
  /** "Your data" answers clicks on its own points and districts first. */
  const dataClickRef = useRef<((e: MapMouseEvent, phase: 'points' | 'districts') => boolean) | null>(null);
  const [initialTracks, setInitialTracks] = useState<LngLat[][]>([]);
  /** `#r=<id>`: a saved route to open, read once before the link is rewritten. */
  const [openSavedId] = useState(() => (embed ? null : savedRouteIdFromHash(window.location.hash)));
  /** `data=`: a "Your data" table carried in the link, read once and then taken out of the address bar. */
  const [dataLink] = useState(() => (embed ? null : dataLinkFromHash(window.location.hash)));
  useEffect(() => {
    if (dataLink) window.history.replaceState(null, '', `#${withoutDataLink(window.location.hash)}`);
  }, [dataLink]);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Latest state for the hash writer, which runs from map events.
  const stateRef = useRef({ base, overlays, terrain3d });
  stateRef.current = { base, overlays, terrain3d };
  const hashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notifyRef = useRef<(m: string) => void>(() => {});
  const tracksRef = useRef<LngLat[][]>([]);
  /** The hash we last wrote, to tell our own updates from a pasted/clicked link. */
  const lastHash = useRef('');
  const droppedNotified = useRef(false);

  const writeHash = useCallback(() => {
    if (embedRef.current) return; // an embedded map leaves the page's address and the saved view alone
    if (hashTimer.current) clearTimeout(hashTimer.current);
    hashTimer.current = setTimeout(() => {
      const map = mapRef.current;
      if (!map) return;
      const c = map.getCenter();
      const s: MapState = {
        zoom: map.getZoom(), lat: c.lat, lon: c.lng, bearing: map.getBearing(), pitch: map.getPitch(),
        base: stateRef.current.base, overlays: stateRef.current.overlays, terrain3d: stateRef.current.terrain3d,
        tracks: tracksRef.current,
      };
      const { hash, tracksDropped } = encodeState(s);
      lastHash.current = hash;
      if (tracksDropped && !droppedNotified.current) {
        droppedNotified.current = true;
        notifyRef.current('Route too long to put in the link; export it as GPX instead.');
      }
      window.history.replaceState(null, '', `#${hash}`);
      try {
        window.localStorage.setItem(STORAGE_KEY, hash);
      } catch {
        // ignore
      }
    }, 300);
  }, []);

  const onTracksChange = useCallback((tracks: LngLat[][]) => {
    tracksRef.current = tracks;
    droppedNotified.current = false;
    writeHash();
  }, [writeHash]);
  /** The card for a spot: where it is, what is nearest, and its forecast. One at a time. */
  const openPlaceCard = useCallback((lngLat: { lng: number; lat: number }) => {
    const map = mapRef.current;
    const ml = mlRef.current;
    if (!map || !ml) return;
    popupRef.current?.remove();
    placeRef.current?.remove();
    const card = showPlaceCard({ map, ml, lngLat, point: map.project([lngLat.lng, lngLat.lat]), notify: (m) => notifyRef.current(m) });
    placeRef.current = card;
    card.on('close', () => { if (placeRef.current === card) placeRef.current = null; });
  }, []);

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 5000);
  }, []);
  notifyRef.current = notify;

  // Create the map once.
  useEffect(() => {
    let cancelled = false;
    let map: MlMap | null = null;
    const header = document.querySelector<HTMLElement>('.onnepal-header');
    const setTop = () => containerRef.current?.parentElement?.style.setProperty('--nmap-top', `${header?.offsetHeight ?? 65}px`);
    setTop();
    const headerObserver = header && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(setTop) : null;
    if (header) headerObserver?.observe(header);
    window.addEventListener('resize', setTop);

    (async () => {
      const em = embedRef.current;
      // Read now: the first map movement rewrites the link, dropping `trek=`.
      const trekSlug = em ? null : trekSlugFromHash(window.location.hash);
      // Embedded: the base map and overlays the page asks for (terrain and none by default), fitted to its box.
      const start = em ? { ...DEFAULT_STATE, base: em.base ?? ('terrain' as BaseKey), overlays: em.overlays ?? ([] as OverlayKey[]), tracks: [] as LngLat[][], fit: true } : initialState(offerRef.current);
      const fitTo: [[number, number], [number, number]] = em ? [[em.bbox[0], em.bbox[1]], [em.bbox[2], em.bbox[3]]] : NEPAL_BOUNDS;
      setBase(start.base);
      setOverlays(start.overlays);
      setTerrain3d(start.terrain3d);
      tracksRef.current = start.tracks;
      setInitialTracks(start.tracks);
      // The layers panel starts open only where the map is wide enough to
      // show the whole country beside it.
      const layersOpen = !em && (containerRef.current?.clientWidth ?? 0) >= 1100;
      setPanelOpen(layersOpen);

      const [{ default: maplibregl }, { default: mlcontour }] = await Promise.all([
        import('maplibre-gl'),
        import('maplibre-contour'),
      ]);
      if (cancelled || !containerRef.current) return;

      // On the live site, read the tile archives straight from R2.
      // One 127-byte test read first; if it fails, tiles come through the Worker.
      const tiles = await resolveTileSource(window.location.hostname, async (url) => {
        const res = await fetch(url, { headers: { Range: 'bytes=0-126' }, signal: AbortSignal.timeout(4000) });
        return res.status === 206 || res.status === 200;
      });
      if (tiles.mode === 'worker' && window.location.hostname === 'onnepal.com') console.warn('[map] direct tile read failed; using the Worker route');
      if (tiles.mode === 'direct') {
        const { Protocol } = await import('pmtiles');
        maplibregl.addProtocol('pmtiles', new Protocol().tile);
        if (cancelled || !containerRef.current) return;
      }

      // Contour lines are computed in the browser from the same DEM tiles.
      const dem = new mlcontour.DemSource({ url: DEM_TILES, encoding: 'terrarium', maxzoom: 13, worker: true });
      dem.setupMaplibre(maplibregl);
      const contourTiles = dem.contourProtocolUrl({
        thresholds: { 9: [500, 2500], 10: [200, 1000], 11: [100, 500], 12: [50, 250], 13: [40, 200], 14: [20, 100] },
        elevationKey: 'ele', levelKey: 'level', contourLayer: 'contours',
      });

      // Keep the fitted country clear of the search bar and of any space the
      // host layout reserves at the bottom (the homepage's sheet on phones).
      const fitPadding = () => {
        if (em) return { top: 36, bottom: 76, left: 36, right: 36 }; // bottom: clear of the credits strip
        const el = containerRef.current;
        const inset = el ? parseFloat(getComputedStyle(el).getPropertyValue('--nmap-inset-bottom')) || 0 : 0;
        const narrow = window.matchMedia('(max-width: 767px)').matches;
        // Left: the tool rail. Right: the layers panel when it starts open.
        return { top: narrow ? 64 : 28, bottom: 28 + inset, left: narrow ? 16 : 98, right: narrow ? 16 : layersOpen ? 316 : 28 };
      };

      map = new maplibregl.Map({
        container: containerRef.current,
        style: buildStyle({ base: start.base, origin: window.location.origin, now: new Date(), lang: 'en', contourTiles, tiles }),
        ...(start.fit
          ? { bounds: fitTo, fitBoundsOptions: { padding: fitPadding() } }
          : { center: [start.lon, start.lat] as [number, number], zoom: start.zoom }),
        bearing: start.bearing, pitch: start.pitch,
        minZoom: 4.5, maxZoom: 18, maxPitch: 75, maxBounds: MAX_BOUNDS,
        attributionControl: false,
        // Embedded in a page: one finger scrolls the page, two move the map.
        ...(em ? { cooperativeGestures: true } : {}),
      });
      mapRef.current = map;
      mlRef.current = maplibregl as unknown as typeof import('maplibre-gl');
      // Handy for debugging and for automated checks.
      (window as unknown as { __onnepalMap?: MlMap }).__onnepalMap = map;
      // Credits come from the sources in use. Default behaviour: always
      // expanded on wide screens; on narrow ones shown at first, then
      // collapsed behind the ⓘ button once the map is moved.
      map.addControl(new maplibregl.AttributionControl(), 'bottom-right');
      map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
      map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');
      // The first fit can be computed before the stylesheet has sized the
      // container; redo it at load unless the user has already moved the map.
      let userMoved = false;
      map.once('movestart', (e) => { if ((e as { originalEvent?: unknown }).originalEvent) userMoved = true; });
      // Keep the map on Nepal: no panning or zooming out beyond the view that fits the country on this screen
      // (beside the tool column and panel), with a small margin. Worked out again when the map changes size.
      const lockToNepal = () => {
        if (!map || !containerRef.current) return;
        const { clientWidth: w, clientHeight: h } = containerRef.current;
        if (!w || !h) return;
        const { maxBounds, minZoom } = nepalLimits(NEPAL_BOUNDS, w, h, fitPadding());
        map.setMinZoom(Math.max(3, minZoom));
        map.setMaxBounds(maxBounds);
      };
      map.on('resize', lockToNepal);
      map.on('load', () => {
        if (cancelled || !map) return;
        if (start.fit && !userMoved) {
          map.resize();
          map.fitBounds(fitTo, { padding: fitPadding(), animate: false });
        }
        lockToNepal();
        // Our marker icons (summit, hospital, clinic, fire) are handed to the map
        // here; the listener covers any the style asks for before they arrive.
        const addIcon = (id: string) => {
          if (!isMapIcon(id) || !map || map.hasImage(id)) return;
          const img = new Image();
          img.onload = () => { if (!cancelled && map && !map.hasImage(id)) map.addImage(id, img, { pixelRatio: ICON_SCALE }); };
          img.src = iconDataUrl(id, ICON_SCALE);
        };
        Object.keys(MAP_ICONS).forEach(addIcon);
        map.on('styleimagemissing', (e) => addIcon(e.id));
        // Every overlay is added once, hidden; toggling only flips visibility.
        map.addLayer(LOCALLEVELS_HIT_LAYER);
        map.addLayer(DISTRICTS_HIT_LAYER);
        // Those that cover the country go on first, so the rest draw over them.
        // An image overlay goes above the water, roads and boundaries but beneath the basemap's names, so
        // they stay readable through it. (The relief and its contour labels are spliced in before the water.)
        const styleLayers = map.getStyle().layers;
        const water = styleLayers.findIndex((l) => l.id === 'water');
        const firstName = styleLayers.find((l, i) => i > water && l.type === 'symbol')?.id;
        for (const o of [...OVERLAYS.filter((x) => x.under), ...OVERLAYS.filter((x) => !x.under)]) {
          if (o.live) map.addSource(`live-${o.key}`, { type: 'geojson', data: EMPTY, attribution: o.live.credit });
          if (o.credit) map.addSource(`credit-${o.key}`, { type: 'geojson', data: EMPTY, attribution: o.credit });
          if (o.raster) map.addSource(`raster-${o.key}`, { type: 'raster', tiles: [o.raster.tiles('default')], tileSize: 256, maxzoom: o.raster.maxzoom, attribution: o.raster.credit });
          for (const l of o.layers) map.addLayer({ ...l, layout: { ...(l.layout ?? {}), visibility: 'none' } } as typeof l, o.raster ? firstName : undefined);
        }
        // View-only lines: a trek on its own page, or one opened here by link.
        const drawLines = (target: MlMap, sections: LngLat[][]) => {
          target.addSource('embed-lines', {
            type: 'geojson',
            data: { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: sections } },
            attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
          });
          const round = { 'line-cap': 'round', 'line-join': 'round' } as const;
          target.addLayer({ id: 'embed-lines-casing', type: 'line', source: 'embed-lines', layout: round, paint: { 'line-color': '#ffffff', 'line-width': 6, 'line-opacity': 0.9 } });
          target.addLayer({ id: 'embed-lines', type: 'line', source: 'embed-lines', layout: round, paint: { 'line-color': '#c2410c', 'line-width': 3 } });
        };
        if (em && em.sections.length > 0) drawLines(map, em.sections);
        // /map#trek=<slug>: show that trek's line and go to it.
        if (trekSlug) {
          fetch(`/map-assets/treks/${trekSlug}.json`)
            .then((r) => (r.ok ? (r.json() as Promise<{ sections: string[] }>) : Promise.reject(new Error(String(r.status)))))
            .then((g) => {
              const target = mapRef.current;
              const sections = g.sections.map((sec) => decodePolyline(sec)).filter((sec) => sec.length >= 2);
              if (cancelled || !target || sections.length === 0) return;
              drawLines(target, sections);
              let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
              for (const sec of sections) for (const [x, y] of sec) { if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y; }
              target.fitBounds([[w, s], [e, n]], { padding: fitPadding(), maxZoom: 14, duration: 0 });
            })
            .catch(() => notifyRef.current('That trek isn’t available on the map.'));
        }
        setReady(true);
      });
      map.on('moveend', writeHash);
      map.on('error', (e) => console.warn('[map]', String(e.error?.message ?? e).slice(0, 300)));
    })().catch((err) => {
      console.error('[map] failed to start', err);
      if (!cancelled) setError('The map couldn’t start in this browser. It needs WebGL; try another browser or device.');
    });

    return () => {
      cancelled = true;
      headerObserver?.disconnect();
      window.removeEventListener('resize', setTop);
      if (hashTimer.current) clearTimeout(hashTimer.current);
      map?.remove();
      mapRef.current = null;
    };
  }, [writeHash]);

  // A link opened in this same tab (pasted URL, "View on the map" from history):
  // apply it. Links that carry a route reload, so the route is drawn fresh.
  useEffect(() => {
    if (embedRef.current) return; // the page's address is not this map's to read
    const onHashChange = () => {
      const raw = window.location.hash.replace(/^#/, '');
      if (!raw || raw === lastHash.current) return;
      const next = decodeState(raw);
      // A route or a table in the link: open it fresh, as on first load.
      if (next.tracks || dataLinkFromHash(raw)) return window.location.reload();
      const map = mapRef.current;
      if (map && next.zoom != null && next.lat != null && next.lon != null) {
        map.jumpTo({ center: [next.lon, next.lat], zoom: next.zoom, bearing: next.bearing ?? 0, pitch: next.pitch ?? 0 });
      }
      if (next.base) setBase(next.base);
      if (next.overlays) setOverlays(next.overlays);
      if (next.terrain3d != null) setTerrain3d(next.terrain3d);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Base map: flip layer visibility, no style reload.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    for (const [id, v] of Object.entries(baseVisibility(base))) {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', v);
    }
    writeHash();
  }, [base, ready, writeHash]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    // Terrain only: the camera is left alone here so a shared link (or the
    // last visit) keeps its pitch. The toggle itself tilts; see onTerrain3d.
    map.setTerrain(terrain3d ? { source: 'dem3d', exaggeration: 1.3 } : null);
    writeHash();
  }, [terrain3d, ready, writeHash]);

  const onTerrain3d = useCallback((on: boolean) => {
    setTerrain3d(on);
    const map = mapRef.current;
    const pitch = map ? pitchForTerrainToggle(on, map.getPitch()) : null;
    if (map && pitch != null) map.easeTo({ pitch, duration: 700 });
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    for (const [id, field] of Object.entries(labelTextFields(lang))) {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'text-field', field);
    }
  }, [lang, ready]);

  // Overlays: visibility, plus loading live data the first time one is shown.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    let stale = false;
    for (const o of OVERLAYS) {
      const on = overlays.includes(o.key);
      // An image overlay is shown by its own effect, once it knows which picture to draw.
      if (o.raster) {
        if (!on) for (const l of o.layers) if (map.getLayer(l.id)) map.setLayoutProperty(l.id, 'visibility', 'none');
        continue;
      }
      for (const l of o.layers) if (map.getLayer(l.id)) map.setLayoutProperty(l.id, 'visibility', on ? 'visible' : 'none');
      if (on && o.styled) {
        const styled = o.styled;
        const paint = (json: unknown) => {
          for (const p of styled.paint(json)) if (map.getLayer(p.layer)) map.setPaintProperty(p.layer, p.property as never, p.value as never);
        };
        const cached = liveCache.current.get(styled.url);
        if (cached && Date.now() - cached.at < LIVE_TTL_MS) { paint(cached.json); continue; }
        setLoadingKeys((k) => [...new Set([...k, o.key])]);
        setFailedKeys((k) => k.filter((x) => x !== o.key));
        fetch(styled.url)
          .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
          .then((json) => {
            liveCache.current.set(styled.url, { at: Date.now(), json });
            if (!stale) paint(json);
          })
          .catch((err) => {
            console.warn('[map] layer colours failed', o.key, String(err).slice(0, 120));
            if (!stale) setFailedKeys((k) => [...new Set([...k, o.key])]);
          })
          .finally(() => {
            if (!stale) setLoadingKeys((k) => k.filter((x) => x !== o.key));
          });
        // An overlay with both (the House layer) also loads its shapes below.
        if (!o.live) continue;
      }
      if (!on || !o.live) continue;
      const live = o.live;
      const apply = (json: unknown) =>
        (map.getSource(`live-${o.key}`) as GeoJSONSource | undefined)?.setData(live.toGeoJSON(json, Date.now()));
      const cached = liveCache.current.get(live.slug);
      if (cached && Date.now() - cached.at < LIVE_TTL_MS) {
        apply(cached.json);
        continue;
      }
      setLoadingKeys((k) => [...new Set([...k, o.key])]);
      setFailedKeys((k) => k.filter((x) => x !== o.key));
      fetch(live.url ?? `/api/data/${live.slug}`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then((json) => {
          liveCache.current.set(live.slug, { at: Date.now(), json });
          if (!stale) apply(json);
        })
        .catch((err) => {
          console.warn('[map] live data failed', o.key, String(err).slice(0, 120));
          if (!stale) setFailedKeys((k) => [...new Set([...k, o.key])]);
        })
        .finally(() => {
          if (!stale) setLoadingKeys((k) => k.filter((x) => x !== o.key));
        });
    }
    writeHash();
    return () => {
      stale = true;
    };
  }, [overlays, ready, writeHash]);

  // Image overlays (the rain): ask which half hour is newest, draw that one by name, and only then show the
  // layer, so the picture is not loaded twice. Asked again every ten minutes while it is on; the tiles are
  // swapped only when the time has moved. If the time cannot be asked, GIBS's newest is shown unnamed.
  const rasterOn = OVERLAYS.filter((o) => o.raster && overlays.includes(o.key)).map((o) => o.key).join(',');
  useEffect(() => {
    if (!rasterOn) return;
    const id = window.setInterval(() => setRasterTick((t) => t + 1), LIVE_TTL_MS);
    return () => window.clearInterval(id);
  }, [rasterOn]);
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !rasterOn) return;
    let stale = false;
    for (const o of OVERLAYS) {
      const raster = o.raster;
      if (!raster || !overlays.includes(o.key)) continue;
      const show = () => { for (const l of o.layers) if (map.getLayer(l.id)) map.setLayoutProperty(l.id, 'visibility', 'visible'); };
      fetch(raster.timeUrl)
        .then((r) => (r.ok ? (r.json() as Promise<{ time?: unknown }>) : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then(({ time }) => {
          if (stale) return;
          if (typeof time !== 'string') throw new Error('no time');
          const src = map.getSource(`raster-${o.key}`) as RasterTileSource | undefined;
          const url = raster.tiles(time);
          if (src && src.tiles?.[0] !== url) src.setTiles([url]);
          setRasterTimes((t) => ({ ...t, [o.key]: time }));
          show();
        })
        .catch((err) => {
          if (stale) return;
          console.warn('[map] image layer time failed', o.key, String(err).slice(0, 120));
          // Keep a picture already named; with none, GIBS's newest (the source's first tiles), unnamed.
          setRasterTimes((t) => (t[o.key] ? t : { ...t, [o.key]: null }));
          show();
        });
    }
    return () => { stale = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `overlays` is read through `rasterOn`
  }, [ready, rasterOn, rasterTick]);

  // Click a feature of a visible overlay → popup. Pointer cursor on hover.
  useEffect(() => {
    const map = mapRef.current;
    const ml = mlRef.current;
    if (!ready || !map || !ml) return;
    const clickable = OVERLAYS.filter((o) => overlays.includes(o.key)).flatMap((o) => o.clickLayers);
    // Dots are a few pixels wide: search a box around the pointer (wider for
    // fingers) and take the nearest one. Areas still need the exact point.
    const pad = window.matchMedia('(pointer: coarse)').matches ? 14 : 5;
    const hit = (e: MapMouseEvent) => {
      const layers = clickable.filter((id) => map.getLayer(id));
      if (!layers.length) return [];
      const { x, y } = e.point;
      const near = map.queryRenderedFeatures([[x - pad, y - pad], [x + pad, y + pad]], { layers });
      const dots = near.filter((f) => f.geometry.type === 'Point');
      if (dots.length) {
        const i = nearestIndex(dots.map((f) => map.project((f.geometry as GeoJSON.Point).coordinates as [number, number])), e.point);
        return [dots[i]];
      }
      const line = near.find((f) => f.geometry.type.endsWith('LineString'));
      return line ? [line] : map.queryRenderedFeatures(e.point, { layers });
    };

    const onClick = (e: MapMouseEvent) => {
      if (toolActiveRef.current) return;
      if (dataClickRef.current?.(e, 'points')) { placeRef.current?.remove(); popupRef.current?.remove(); return; }
      const f = hit(e)[0];
      const def = f ? overlayByLayerId(f.layer.id) : undefined;
      // A district coloured by "Your data" answers only where none of the map's own layers did.
      if (!(f && def) && dataClickRef.current?.(e, 'districts')) { placeRef.current?.remove(); popupRef.current?.remove(); return; }
      // Nothing under the pointer: say what this spot is. On the full map that is a card with
      // the local level, nearest town, height and the forecast for the spot; a view-only map in
      // a page only names the province or district when those are shown.
      if (!(f && def) && !embedRef.current) {
        // A click with a card open puts it away; the next click opens another.
        if (placeRef.current) { placeRef.current.remove(); return; }
        // A second click close behind the first is a double-click zoom, not a question about the spot.
        if (placeTimer.current != null) { window.clearTimeout(placeTimer.current); placeTimer.current = null; return; }
        const at = e.lngLat;
        placeTimer.current = window.setTimeout(() => { placeTimer.current = null; openPlaceCard(at); }, 260);
        return;
      }
      placeRef.current?.remove();
      const content = f && def
        ? def.popup((f.properties ?? {}) as Record<string, unknown>)
        : adminPopup(
            map.getLayer('locallevels-hit') ? map.queryRenderedFeatures(e.point, { layers: ['locallevels-hit'] })[0]?.properties : undefined,
            overlays,
          );
      if (!content) return;
      const at = f?.geometry.type === 'Point' ? (f.geometry.coordinates as [number, number]) : e.lngLat;
      popupRef.current?.remove();
      popupRef.current = new ml.Popup({ maxWidth: '280px', offset: 8 }).setLngLat(at).setDOMContent(popupNode(content)).addTo(map);
      // A popup that opened upwards under the row of layer buttons is opened again hanging below the spot.
      const chips = map.getContainer().querySelector('.nmap-chips');
      const el = popupRef.current.getElement();
      if (chips && el) {
        const top = chips.getBoundingClientRect().bottom;
        const box = el.getBoundingClientRect();
        if (box.top < top) {
          const anchor = popupAnchorBelow(map.project(at).x, map.getContainer().clientWidth, box.width);
          popupRef.current.remove();
          popupRef.current = new ml.Popup({ maxWidth: '280px', offset: 8, anchor }).setLngLat(at).setDOMContent(popupNode(content)).addTo(map);
        }
      }
    };
    const onMove = (e: MapMouseEvent) => {
      if (toolActiveRef.current) return;
      const overData = map.getLayer('mydata-pts') && map.getLayoutProperty('mydata-pts', 'visibility') === 'visible'
        && map.queryRenderedFeatures([[e.point.x - pad, e.point.y - pad], [e.point.x + pad, e.point.y + pad]], { layers: ['mydata-pts'] }).length > 0;
      map.getCanvas().style.cursor = overData || hit(e).length ? 'pointer' : '';
    };
    map.on('click', onClick);
    map.on('mousemove', onMove);
    return () => {
      map.off('click', onClick);
      map.off('mousemove', onMove);
      if (placeTimer.current != null) { window.clearTimeout(placeTimer.current); placeTimer.current = null; }
    };
  }, [overlays, ready, openPlaceCard]);

  return (
    <div className={embed ? 'nmap nmap-embed' : 'nmap'}>
      <div ref={containerRef} className="nmap-canvas" />
      {(!ready || error) && (
        <div className="nmap-status" data-error={!!error} role="status">
          {error ?? 'Loading the map…'}
        </div>
      )}
      {toast && <div className="nmap-card nmap-toast" role="status" aria-live="polite">{toast}</div>}
      {!embed && ready && (
        <LayerChips
          active={overlays}
          onToggle={(key, on) => setOverlays((cur) => (on ? [...new Set([...cur, key])] : cur.filter((k) => k !== key)))}
          loading={loadingKeys}
          failed={failedKeys}
          actions={[
            {
              key: 'finder', label: 'Find a trek', pressed: finderOpen,
              onClick: () => {
                // The finder highlights lines of the trek layer: switch it on with it.
                if (!finderOpen) setOverlays((cur) => (cur.includes('treks') ? cur : [...cur, 'treks']));
                setFinderOpen((o) => !o);
              },
            },
            { key: 'photos', label: 'Photos', pressed: photosOn, onClick: () => setPhotosOn((on) => !on) },
          ]}
        />
      )}
      {ready && overlays.includes('density') && (
        // The colours of the density layer, and whose numbers they are, for as long as it is on.
        <div className="nmap-card nmap-key" role="group" aria-label="People per square kilometre: what the colours mean">
          <p>People per km², {POPULATION_YEAR} <span>UNFPA projection</span></p>
          <ul>
            {DENSITY_CLASSES.map((c) => <li key={c.label}><i style={{ background: c.color }} aria-hidden="true" />{c.label}</li>)}
          </ul>
        </div>
      )}
      {ready && overlays.includes('elected') && (
        // The parties' colours on the "Elected" layer, for as long as it is on.
        <div className="nmap-card nmap-key" role="group" aria-label="Elected mayors and chairs: what the colours mean">
          <p>Party of the mayor or chair <span>as recorded</span></p>
          <ul>
            {keyGroups(LOCAL_KEY).map((g) => <li key={g.key}><i style={{ background: g.color }} aria-hidden="true" />{g.label}</li>)}
          </ul>
        </div>
      )}
      {ready && overlays.includes('house') && !overlays.includes('elected') && (
        // The parties' colours on the House layer (one key at a time: the local one wins if both are on).
        <div className="nmap-card nmap-key" role="group" aria-label="Members of the House by constituency: what the colours mean">
          <p>Party of the member of the House <span>as recorded</span></p>
          <ul>
            {keyGroups(HOUSE_KEY).map((g) => <li key={g.key}><i style={{ background: g.color }} aria-hidden="true" />{g.label}</li>)}
          </ul>
        </div>
      )}
      {ready && overlays.includes('rain') && (
        // What the colours of the rain mean, and when the picture is for, for as long as it is on.
        <div className="nmap-card nmap-key nmap-key-rain" role="group" aria-label="Rain estimated from satellites: what the colours mean">
          <p>Recent rain, mm an hour <span>NASA satellite estimate</span></p>
          <ul>
            {RAIN_CLASSES.map((c) => <li key={c.label}><i style={{ background: c.color }} aria-hidden="true" />{c.label}</li>)}
          </ul>
          <p className="nmap-key-note">
            {rasterTimes.rain ? `For ${rainWhen(rasterTimes.rain, Date.now())}.` : 'NASA\'s latest half hour, a few hours old.'} An estimate, not a forecast or a warning.
          </p>
        </div>
      )}
      {!embed && ready && finderOpen && mapRef.current && (
        <TrekFinder map={mapRef.current} onClose={() => setFinderOpen(false)} notify={notify} />
      )}
      {!embed && ready && photosOn && mapRef.current && mlRef.current && (
        <MapPhotos map={mapRef.current} ml={mlRef.current} notify={notify} />
      )}
      {!embed && ready && mapRef.current && mlRef.current && (
        <MapTools
          map={mapRef.current}
          ml={mlRef.current}
          toolActiveRef={toolActiveRef}
          clickHook={dataClickRef}
          initialTracks={initialTracks}
          onTracksChange={onTracksChange}
          notify={notify}
          openSavedId={openSavedId}
          dataLink={dataLink}
          onShowOverlay={(key) => setOverlays((cur) => (cur.includes(key) ? cur : [...cur, key]))}
          onSearchCard={() => { popupRef.current?.remove(); popupRef.current = null; }}
          onLocated={(at) => {
            // Only where the card has something to say and can be seen: in Nepal, still in view, and not over a drawing.
            const map = mapRef.current;
            if (map && !toolActiveRef.current && pointInNepal(at.lng, at.lat) && map.getBounds().contains([at.lng, at.lat])) openPlaceCard(at);
          }}
        />
      )}
      {!embed && ready && mapRef.current && mlRef.current && spotlights && spotlights.length > 0 && (
        <MapSpotlight map={mapRef.current} ml={mlRef.current} items={spotlights} toolActiveRef={toolActiveRef} />
      )}
      {!embed && ready && (
        <LayersPanel
          open={panelOpen}
          onOpenChange={setPanelOpen}
          base={base}
          onBase={setBase}
          satelliteDay={satDay}
          terrain3d={terrain3d}
          onTerrain3d={onTerrain3d}
          lang={lang}
          onLang={setLang}
          options={PANEL_OPTIONS}
          active={overlays}
          onToggle={(key, on) => setOverlays((cur) => (on ? [...new Set([...cur, key])] : cur.filter((k) => k !== key)))}
          loading={loadingKeys}
          failed={failedKeys}
        />
      )}
    </div>
  );
}

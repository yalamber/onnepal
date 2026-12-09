'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import './map.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { GeoJSONSource, Map as MlMap, MapMouseEvent, Popup } from 'maplibre-gl';
import { DEFAULT_STATE, decodeState, encodeState, type BaseKey, type MapState, type OverlayKey } from '@/lib/map/hash';
import { ATTRIBUTION, DEM_TILES, baseVisibility, buildStyle, labelTextFields, satelliteDate } from '@/lib/map/style';
import { LOCALLEVELS_HIT_LAYER, OVERLAYS, overlayByLayerId } from '@/lib/map/overlays';
import type { LngLat } from '@/lib/map/geo';
import { LayersPanel } from './layers-panel';
import { MapTools } from './map-tools';
import { popupNode } from './feature-popup';

const STORAGE_KEY = 'onnepal-map-state';
const LIVE_TTL_MS = 10 * 60_000;
const EMPTY = { type: 'FeatureCollection' as const, features: [] };
const PANEL_OPTIONS = OVERLAYS.map(({ key, label, group, legend, color, dataPage }) => ({ key, label, group, legend, color, dataPage }));
// Keep people on the part of the world our basemap covers.
const MAX_BOUNDS: [[number, number], [number, number]] = [[77, 24], [91.5, 33]];

/** State to start from: the link if it has one, else the last visit, else defaults. */
function initialState(): MapState {
  const fromHash = decodeState(window.location.hash);
  if (Object.keys(fromHash).length > 0) return { ...DEFAULT_STATE, ...fromHash };
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved) return { ...DEFAULT_STATE, ...decodeState(saved), tracks: [] };
  } catch {
    // private mode etc.: defaults are fine
  }
  return DEFAULT_STATE;
}

export default function NepalMap() {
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
  const liveCache = useRef(new Map<string, { at: number; json: unknown }>());
  const popupRef = useRef<Popup | null>(null);
  const mlRef = useRef<typeof import('maplibre-gl') | null>(null);
  /** Set while a drawing tool owns clicks, so features don't pop up under it. */
  const toolActiveRef = useRef(false);
  const [initialTracks, setInitialTracks] = useState<LngLat[][]>([]);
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
    window.addEventListener('resize', setTop);

    (async () => {
      const start = initialState();
      setBase(start.base);
      setOverlays(start.overlays);
      setTerrain3d(start.terrain3d);
      tracksRef.current = start.tracks;
      setInitialTracks(start.tracks);
      setPanelOpen(window.matchMedia('(min-width: 768px)').matches);

      const [{ default: maplibregl }, { default: mlcontour }] = await Promise.all([
        import('maplibre-gl'),
        import('maplibre-contour'),
      ]);
      if (cancelled || !containerRef.current) return;

      // Contour lines are computed in the browser from the same DEM tiles.
      const dem = new mlcontour.DemSource({ url: DEM_TILES, encoding: 'terrarium', maxzoom: 13, worker: true });
      dem.setupMaplibre(maplibregl);
      const contourTiles = dem.contourProtocolUrl({
        thresholds: { 9: [500, 2500], 10: [200, 1000], 11: [100, 500], 12: [50, 250], 13: [40, 200], 14: [20, 100] },
        elevationKey: 'ele', levelKey: 'level', contourLayer: 'contours',
      });

      map = new maplibregl.Map({
        container: containerRef.current,
        style: buildStyle({ base: start.base, origin: window.location.origin, now: new Date(), lang: 'en', contourTiles }),
        center: [start.lon, start.lat], zoom: start.zoom, bearing: start.bearing, pitch: start.pitch,
        minZoom: 4.5, maxZoom: 18, maxPitch: 75, maxBounds: MAX_BOUNDS,
        attributionControl: false,
      });
      mapRef.current = map;
      mlRef.current = maplibregl as unknown as typeof import('maplibre-gl');
      // Handy for debugging and for automated checks.
      (window as unknown as { __onnepalMap?: MlMap }).__onnepalMap = map;
      map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: ATTRIBUTION }), 'bottom-right');
      map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
      map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');
      map.on('load', () => {
        if (cancelled || !map) return;
        // On phones the expanded credit line covers a third of the map: start
        // it collapsed (the ⓘ button opens it).
        if (window.matchMedia('(max-width: 767px)').matches) {
          map.getContainer().querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
        }
        // Every overlay is added once, hidden; toggling only flips visibility.
        map.addLayer(LOCALLEVELS_HIT_LAYER);
        for (const o of OVERLAYS) {
          if (o.live) map.addSource(`live-${o.key}`, { type: 'geojson', data: EMPTY });
          for (const l of o.layers) map.addLayer({ ...l, layout: { ...(l.layout ?? {}), visibility: 'none' } } as typeof l);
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
      window.removeEventListener('resize', setTop);
      if (hashTimer.current) clearTimeout(hashTimer.current);
      map?.remove();
      mapRef.current = null;
    };
  }, [writeHash]);

  // A link opened in this same tab (pasted URL, "View on the map" from history):
  // apply it. Links that carry a route reload, so the route is drawn fresh.
  useEffect(() => {
    const onHashChange = () => {
      const raw = window.location.hash.replace(/^#/, '');
      if (!raw || raw === lastHash.current) return;
      const next = decodeState(raw);
      if (next.tracks) return window.location.reload();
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
    if (terrain3d) {
      map.setTerrain({ source: 'dem3d', exaggeration: 1.3 });
      if (map.getPitch() < 30) map.easeTo({ pitch: 60, duration: 800 });
    } else {
      map.setTerrain(null);
      if (map.getPitch() > 0) map.easeTo({ pitch: 0, duration: 500 });
    }
    writeHash();
  }, [terrain3d, ready, writeHash]);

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
      for (const l of o.layers) if (map.getLayer(l.id)) map.setLayoutProperty(l.id, 'visibility', on ? 'visible' : 'none');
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
      fetch(`/api/data/${live.slug}`)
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

  // Click a feature of a visible overlay → popup. Pointer cursor on hover.
  useEffect(() => {
    const map = mapRef.current;
    const ml = mlRef.current;
    if (!ready || !map || !ml) return;
    const clickable = OVERLAYS.filter((o) => overlays.includes(o.key)).flatMap((o) => o.clickLayers);
    const hit = (e: MapMouseEvent) =>
      clickable.length ? map.queryRenderedFeatures(e.point, { layers: clickable.filter((id) => map.getLayer(id)) }) : [];

    const onClick = (e: MapMouseEvent) => {
      if (toolActiveRef.current) return;
      const f = hit(e)[0];
      if (!f) return;
      const def = overlayByLayerId(f.layer.id);
      if (!def) return;
      const at = f.geometry.type === 'Point' ? (f.geometry.coordinates as [number, number]) : e.lngLat;
      popupRef.current?.remove();
      popupRef.current = new ml.Popup({ maxWidth: '280px', offset: 8 })
        .setLngLat(at)
        .setDOMContent(popupNode(def.popup((f.properties ?? {}) as Record<string, unknown>)))
        .addTo(map);
    };
    const onMove = (e: MapMouseEvent) => {
      if (toolActiveRef.current) return;
      map.getCanvas().style.cursor = hit(e).length ? 'pointer' : '';
    };
    map.on('click', onClick);
    map.on('mousemove', onMove);
    return () => {
      map.off('click', onClick);
      map.off('mousemove', onMove);
    };
  }, [overlays, ready]);

  return (
    <div className="nmap">
      <div ref={containerRef} className="nmap-canvas" />
      {(!ready || error) && (
        <div className="nmap-status" data-error={!!error} role="status">
          {error ?? 'Loading the map…'}
        </div>
      )}
      {toast && <div className="nmap-card nmap-toast" role="status" aria-live="polite">{toast}</div>}
      {ready && mapRef.current && mlRef.current && (
        <MapTools
          map={mapRef.current}
          ml={mlRef.current}
          toolActiveRef={toolActiveRef}
          initialTracks={initialTracks}
          onTracksChange={onTracksChange}
          notify={notify}
        />
      )}
      {ready && (
        <LayersPanel
          open={panelOpen}
          onOpenChange={setPanelOpen}
          base={base}
          onBase={setBase}
          satelliteDay={satDay}
          terrain3d={terrain3d}
          onTerrain3d={setTerrain3d}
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

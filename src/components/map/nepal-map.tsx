'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import './map.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Map as MlMap } from 'maplibre-gl';
import { DEFAULT_STATE, decodeState, encodeState, type BaseKey, type MapState, type OverlayKey } from '@/lib/map/hash';
import { ATTRIBUTION, DEM_TILES, baseVisibility, buildStyle, labelTextFields, satelliteDate } from '@/lib/map/style';
import { LayersPanel } from './layers-panel';

const STORAGE_KEY = 'onnepal-map-state';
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

  // Latest state for the hash writer, which runs from map events.
  const stateRef = useRef({ base, overlays, terrain3d });
  stateRef.current = { base, overlays, terrain3d };
  const hashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const writeHash = useCallback(() => {
    if (hashTimer.current) clearTimeout(hashTimer.current);
    hashTimer.current = setTimeout(() => {
      const map = mapRef.current;
      if (!map) return;
      const c = map.getCenter();
      const s: MapState = {
        zoom: map.getZoom(), lat: c.lat, lon: c.lng, bearing: map.getBearing(), pitch: map.getPitch(),
        base: stateRef.current.base, overlays: stateRef.current.overlays, terrain3d: stateRef.current.terrain3d,
        tracks: [],
      };
      const { hash } = encodeState(s);
      window.history.replaceState(null, '', `#${hash}`);
      try {
        window.localStorage.setItem(STORAGE_KEY, hash);
      } catch {
        // ignore
      }
    }, 300);
  }, []);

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
      // Handy for debugging and for automated checks.
      (window as unknown as { __onnepalMap?: MlMap }).__onnepalMap = map;
      map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: ATTRIBUTION }), 'bottom-right');
      map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
      map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');
      map.on('load', () => !cancelled && setReady(true));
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

  useEffect(() => {
    if (ready) writeHash();
  }, [overlays, ready, writeHash]);

  return (
    <div className="nmap">
      <div ref={containerRef} className="nmap-canvas" />
      {(!ready || error) && (
        <div className="nmap-status" data-error={!!error} role="status">
          {error ?? 'Loading the map…'}
        </div>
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
          options={[]}
          active={overlays}
          onToggle={(key, on) => setOverlays((cur) => (on ? [...new Set([...cur, key])] : cur.filter((k) => k !== key)))}
          loading={[]}
          failed={[]}
        />
      )}
    </div>
  );
}

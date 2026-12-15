'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import Link from 'next/link';
import { Bookmark, CircleDot, Columns2, Crosshair, ImageDown, LocateFixed, MapPin, PenLine, Ruler, Table2, Upload } from 'lucide-react';
import type { GeoJSONSource, Map as MlMap, MapLayerMouseEvent, MapLayerTouchEvent, MapMouseEvent, Marker, Popup } from 'maplibre-gl';
import type { Feature } from 'geojson';
import { formatArea, formatDistance, lineLengthMeters, polygonAreaSqMeters, toDMS, toUTM, type LngLat } from '@/lib/map/geo';
import { AreaStatsPanel } from './area-stats-panel';
import { SaveImagePanel, type ImageKey } from './save-image';
import { RingsPanel, addRingLayers, drawRings } from './rings-panel';
import { dataLinksSupported } from '@/lib/map/data-link';
import { COMPARE_COLOURS, ComparePanel, addCompareLayers, districtAt, drawCompare } from './compare-panel';
import { DEFAULT_RINGS } from '@/lib/map/rings';
import { columnName } from '@/lib/map/my-data';
import { MyDataPanel, isTableFile, useMyData, type MapClickHook } from './my-data';
import { sampleElevations } from '@/lib/map/elevation';
import { fetchDemRaster } from '@/lib/map/dem-raster';
import { parseTrackFile, toGPX, toGeoJSON, toKML, upsertTrack, type Track } from '@/lib/map/tracks';
import type { Place } from '@/lib/map/search';
import type { OverlayKey } from '@/lib/map/hash';
import { wikipediaUrl } from '@/lib/sights/rules';
import { loadFailureNotice, reconcileWithSaved, routeSaveState, signInHref, type SavedRouteSummary } from '@/lib/map/saved-routes';
import { singleFlight } from '@/lib/single-flight';
import { TOOL_BUTTONS, tooltipParts, type ToolButtonKey } from '@/lib/map/tool-labels';
import { nearestPlace, pointInNepal } from '@/lib/open-data-extra';
import { popupNode } from './feature-popup';
import { ProfilePanel } from './profile-panel';
import { SearchBox } from './search-box';
import { useSavedRoutes } from './use-saved-routes';
import { trekLinks } from '@/lib/treks/ids';

type Tool = null | 'measure' | 'route' | 'inspect' | 'rings' | 'compare';
type MapLibre = typeof import('maplibre-gl');

const ACCENT = '#0e7490';
const INK = '#0f1419';
const MAX_FILE_BYTES = 25 * 1024 * 1024;

const fc = (features: Feature[]) => ({ type: 'FeatureCollection' as const, features });
const newId = () => globalThis.crypto?.randomUUID?.() ?? `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function download(name: string, mime: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function boundsOf(points: LngLat[]): [[number, number], [number, number]] | null {
  if (points.length === 0) return null;
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const [x, y] of points) {
    if (x < w) w = x;
    if (x > e) e = x;
    if (y < s) s = y;
    if (y > n) n = y;
  }
  return [[w, s], [e, n]];
}

/** How close the map goes for a search result with no extent: a temple wants the street, a park the district. */
function searchZoom(p: Place): number {
  if (p.kind === 'peak') return 12;
  if (p.kind !== 'sight') return 11;
  // A position known only to about a kilometre is not a street corner.
  return p.sight === 'park' ? 10 : p.sight === 'lake' || p.sight === 'heritage' || p.rough ? 13 : 15;
}

export function MapTools(props: {
  map: MlMap;
  ml: MapLibre;
  /** True while a tool owns map clicks (the parent skips feature popups). */
  toolActiveRef: MutableRefObject<boolean>;
  initialTracks: LngLat[][];
  /** Visible tracks changed: the parent puts them in the shareable link. */
  onTracksChange: (tracks: LngLat[][]) => void;
  notify: (message: string) => void;
  /** A saved route to put on the map at start (`#r=<id>`), for its owner. */
  openSavedId: string | null;
  /** Called with the visitor's position once the map has moved to it. */
  onLocated?: (at: { lng: number; lat: number }) => void;
  /** Switch a layer on (a place found by search belongs to one). */
  onShowOverlay?: (key: OverlayKey) => void;
  /** Called before the search opens its card, so a card the map already has open is closed first. */
  onSearchCard?: () => void;
  /** The map asks this first on a click: "Your data" answers clicks on its own points and districts. */
  clickHook: MapClickHook;
  /** A table carried in the link (`data=`), to put on the map at start. */
  dataLink: string | null;
}) {
  const { map, ml, toolActiveRef, onTracksChange, notify } = props;
  const locatedRef = useRef(0);
  const [tool, setTool] = useState<Tool>(null);
  // The tool buttons are icons; their names show in a tooltip beside the
  // column (drawn outside it, since the column scrolls and would clip it).
  const [tip, setTip] = useState<{ key: ToolButtonKey; top: number } | null>(null);
  const tipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [draft, setDraft] = useState<LngLat[]>([]);
  const [closed, setClosed] = useState(false);
  const [tracks, setTracks] = useState<Track[]>(() =>
    props.initialTracks.map((points, i) => ({ id: newId(), name: `Shared route ${i + 1}`, points })),
  );
  const [hidden, setHidden] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(() => null);
  /** The route being edited. It stays in `tracks` until Finish replaces it, so Cancel loses nothing. */
  const [editingId, setEditingId] = useState<string | null>(null);
  /** The "My saved routes" list is open in the dock. */
  const [savedOpen, setSavedOpen] = useState(false);
  /** The "Your data" panel is open in the dock (its data stays on the map when it is closed). */
  const [dataOpen, setDataOpen] = useState(false);
  const myData = useMyData(map, ml, props.clickHook);
  // A table from the link: open it, with the panel showing what it is.
  const openedLink = useRef(false);
  useEffect(() => {
    if (!props.dataLink || openedLink.current) return;
    openedLink.current = true;
    void myData.openLink(props.dataLink).then((ok) => {
      if (ok) { setDataOpen(true); notify('Opened the table from the link. It stays in this browser.'); }
      else notify(dataLinksSupported() ? 'The table in that link could not be read. It may have been cut short when it was sent.' : 'This browser cannot open tables from links. Try a recent Chrome, Edge, Firefox or Safari.');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.dataLink]);
  /** The centre of the rings and their distances; the rings stay on the map until cleared. */
  const [ringCentre, setRingCentre] = useState<LngLat | null>(null);
  const [ringRadii, setRingRadii] = useState<number[]>(DEFAULT_RINGS);
  /** The two districts compared (as the boundary files spell them) and which a click fills next: the older one. */
  const [cmp, setCmp] = useState<{ a: string | null; b: string | null; next: 'a' | 'b' }>({ a: null, b: null, next: 'a' });
  /** The "Save image" panel is open in the dock. */
  const [imageOpen, setImageOpen] = useState(false);
  const imageKey: ImageKey | null = myData.classes && myData.valueCol !== null
    ? {
        title: `${columnName(myData.rows, myData.valueCol)}${myData.kind === 'districts' ? ', by district' : ''} (your data)`,
        items: myData.classes.colours.map((colour, i) => ({ colour, label: myData.classes!.labels[i] })),
      }
    // Two districts outlined by Compare: their colours need saying in a saved image.
    : cmp.a
      ? {
          title: 'Districts compared',
          items: [{ colour: COMPARE_COLOURS.a, label: cmp.a }, ...(cmp.b ? [{ colour: COMPARE_COLOURS.b, label: cmp.b }] : [])],
        }
      : null;
  /** Ids (track or saved route) with a request in flight: their buttons are disabled. */
  const [busy, setBusy] = useState<string[]>([]);
  // Ask for the member's saved routes only once the route tools are in use.
  const saved = useSavedRoutes(tracks.length > 0 || savedOpen || props.openSavedId != null);
  const openedSaved = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const closedRef = useRef(closed);
  closedRef.current = closed;
  const toolRef = useRef(tool);
  toolRef.current = tool;
  const popupRef = useRef<Popup | null>(null);
  const meRef = useRef<Marker | null>(null);
  const routeCount = useRef(0);

  const selected = tracks.find((t) => t.id === selectedId && !hidden.includes(t.id)) ?? null;
  const editingName = tracks.find((t) => t.id === editingId)?.name ?? null;

  // ---- map sources and layers (once) ---------------------------------------
  useEffect(() => {
    addRingLayers(map);
    addCompareLayers(map);
    if (map.getSource('tool-tracks')) return; // already set up on this map
    map.addSource('tool-tracks', { type: 'geojson', data: fc([]) });
    map.addSource('tool-draft', { type: 'geojson', data: fc([]) });
    map.addSource('tool-marker', { type: 'geojson', data: fc([]) });
    const round = { 'line-cap': 'round', 'line-join': 'round' } as const;
    map.addLayer({ id: 'tool-tracks-casing', type: 'line', source: 'tool-tracks', layout: round, paint: { 'line-color': '#ffffff', 'line-width': ['case', ['get', 'selected'], 7, 5], 'line-opacity': 0.85 } });
    map.addLayer({ id: 'tool-tracks-line', type: 'line', source: 'tool-tracks', layout: round, paint: { 'line-color': ['case', ['get', 'selected'], ACCENT, '#2563eb'], 'line-width': ['case', ['get', 'selected'], 3.5, 2.5] } });
    map.addLayer({ id: 'tool-draft-fill', type: 'fill', source: 'tool-draft', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': ACCENT, 'fill-opacity': 0.15 } });
    map.addLayer({ id: 'tool-draft-line', type: 'line', source: 'tool-draft', filter: ['==', ['geometry-type'], 'LineString'], layout: round, paint: { 'line-color': INK, 'line-width': 2.5, 'line-dasharray': [1.5, 1.5] } });
    map.addLayer({ id: 'tool-draft-points', type: 'circle', source: 'tool-draft', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 6, 'circle-color': '#ffffff', 'circle-stroke-color': INK, 'circle-stroke-width': 2 } });
    // A generous, near-invisible grab area around each point, sized for fingers.
    map.addLayer({ id: 'tool-draft-hit', type: 'circle', source: 'tool-draft', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 18, 'circle-color': INK, 'circle-opacity': 0.01 } });
    map.addLayer({ id: 'tool-marker', type: 'circle', source: 'tool-marker', paint: { 'circle-radius': 7, 'circle-color': INK, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2.5 } });
    // The parent removes the whole map on unmount; nothing to tear down here.
  }, [map]);

  // ---- keep map data in step with state --------------------------------------
  useEffect(() => {
    (map.getSource('tool-tracks') as GeoJSONSource | undefined)?.setData(
      fc(
        tracks
          .filter((t) => !hidden.includes(t.id) && t.id !== editingId)
          .map((t) => ({
            type: 'Feature' as const,
            properties: { id: t.id, selected: t.id === selectedId },
            geometry: { type: 'LineString' as const, coordinates: t.points },
          })),
      ),
    );
  }, [map, tracks, hidden, selectedId, editingId]);

  useEffect(() => {
    const features: Feature[] = [];
    if (draft.length >= 2) {
      features.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: closed ? [...draft, draft[0]] : draft } });
    }
    if (closed && draft.length >= 3) {
      features.push({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[...draft, draft[0]]] } });
    }
    draft.forEach((pt, index) => features.push({ type: 'Feature', properties: { index }, geometry: { type: 'Point', coordinates: pt } }));
    (map.getSource('tool-draft') as GeoJSONSource | undefined)?.setData(fc(features));
  }, [map, draft, closed]);

  useEffect(() => { drawRings(map, ringCentre, ringRadii); }, [map, ringCentre, ringRadii]);
  useEffect(() => { drawCompare(map, cmp.a, cmp.b); }, [map, cmp.a, cmp.b]);

  useEffect(() => {
    onTracksChange(tracks.filter((t) => !hidden.includes(t.id)).map((t) => t.points));
  }, [tracks, hidden, onTracksChange]);

  // ---- "what's here" -----------------------------------------------------------
  const showInfo = useCallback(
    (lngLat: { lng: number; lat: number }, point?: { x: number; y: number }) => {
      const { lng, lat } = lngLat;
      const rows: [string, string][] = [
        ['Lat, lon', `${lat.toFixed(5)}, ${lng.toFixed(5)}`],
        ['DMS', toDMS(lat, lng)],
      ];
      const u = toUTM(lat, lng);
      rows.push(['UTM', `${u.zone}${u.hemisphere} ${Math.round(u.easting)} E ${Math.round(u.northing)} N`]);
      rows.push(['Elevation', '…']);
      const px = point ?? map.project([lng, lat]);
      const admin = map.getLayer('locallevels-hit') ? map.queryRenderedFeatures([px.x, px.y], { layers: ['locallevels-hit'] })[0]?.properties : undefined;
      if (admin?.name) {
        rows.push(['Local level', `${admin.name}${admin.type ? ` (${admin.type})` : ''}`]);
        if (admin.district) rows.push(['District', String(admin.district)]);
        if (admin.province) rows.push(['Province', String(admin.province)]);
      }
      const near = nearestPlace(lat, lng);
      if (near && near.km <= 150) rows.push(['Nearest town', near.km < 1 ? near.name : `${near.name}, ${near.km} km`]);

      const node = popupNode({ title: 'What’s here', rows }, [
        {
          label: 'Copy coordinates',
          onClick: () => {
            navigator.clipboard?.writeText(`${lat.toFixed(5)}, ${lng.toFixed(5)}`).then(
              () => notify('Coordinates copied'),
              () => notify('Couldn’t copy; select the text instead'),
            );
          },
        },
      ]);
      popupRef.current?.remove();
      popupRef.current = new ml.Popup({ maxWidth: '300px', offset: 6 }).setLngLat([lng, lat]).setDOMContent(node).addTo(map);

      // Elevation arrives a moment later; fill it into the open popup.
      const cell = [...node.querySelectorAll('dt')].find((dt) => dt.textContent === 'Elevation')?.nextElementSibling;
      sampleElevations([[lng, lat]], fetchDemRaster, 12)
        .then(([e]) => { if (cell) cell.textContent = Number.isNaN(e) ? 'unavailable' : `${Math.round(e).toLocaleString('en-US')} m`; })
        .catch(() => { if (cell) cell.textContent = 'unavailable'; });
    },
    [map, ml, notify],
  );

  // ---- map interaction ------------------------------------------------------------
  useEffect(() => {
    toolActiveRef.current = tool !== null;
    map.getCanvas().style.cursor = tool ? 'crosshair' : '';
    if (tool) popupRef.current?.remove();
    const drawing = tool === 'measure' || tool === 'route';
    let dragging: number | null = null;
    let dragged = false;
    let pressTimer: ReturnType<typeof setTimeout> | null = null;

    const onClick = (e: MapMouseEvent) => {
      if (dragged) { dragged = false; return; }
      if (toolRef.current === 'inspect') return showInfo(e.lngLat, e.point);
      if (toolRef.current === 'rings') {
        // The index holds places in Nepal only: a centre outside would count nothing across the border.
        if (!pointInNepal(e.lngLat.lng, e.lngLat.lat)) return notify('Rings are counted around spots inside Nepal.');
        return setRingCentre([e.lngLat.lng, e.lngLat.lat]);
      }
      if (toolRef.current === 'compare') {
        map.getCanvas().style.cursor = 'progress';
        void districtAt(e.lngLat.lng, e.lngLat.lat).then((name) => {
          if (toolRef.current !== 'compare') return;
          if (!name) return notify('Click a district inside Nepal.');
          // From the latest state: two quick clicks each fill their own slot.
          setCmp((c) => (name === c.a || name === c.b ? c : { ...c, [c.next]: name, next: c.next === 'a' ? 'b' : 'a' }));
        }, () => notify('Could not load the district outlines just now. Try again.'))
          .finally(() => { if (toolRef.current === 'compare') map.getCanvas().style.cursor = 'crosshair'; });
        return;
      }
      if (!drawing) return;
      const d = draftRef.current;
      if (toolRef.current === 'measure') {
        if (closedRef.current) return;
        if (d.length >= 3) {
          const first = map.project(d[0]);
          if (Math.hypot(first.x - e.point.x, first.y - e.point.y) < 14) return setClosed(true);
        }
      }
      // A tap on an existing point is a grab, not a new point.
      if (d.length && map.getLayer('tool-draft-hit') && map.queryRenderedFeatures(e.point, { layers: ['tool-draft-hit'] }).length) return;
      setDraft([...d, [e.lngLat.lng, e.lngLat.lat]]);
    };

    const startDrag = (e: MapLayerMouseEvent | MapLayerTouchEvent) => {
      if (!drawing) return;
      const index = e.features?.[0]?.properties?.index;
      if (typeof index !== 'number') return;
      e.preventDefault(); // keep the map from panning
      dragging = index;
    };
    const onDragMove = (e: MapMouseEvent | MapLayerTouchEvent) => {
      if (dragging == null) return;
      dragged = true;
      const next = [...draftRef.current];
      next[dragging] = [e.lngLat.lng, e.lngLat.lat];
      setDraft(next);
    };
    const endDrag = () => {
      dragging = null;
      // A click follows mouseup: let it see `dragged`, then clear it.
      setTimeout(() => { dragged = false; }, 0);
    };
    const onVertexContext = (e: MapLayerMouseEvent) => {
      if (!drawing) return;
      const index = e.features?.[0]?.properties?.index;
      if (typeof index !== 'number') return;
      e.preventDefault();
      (e.originalEvent as MouseEvent).stopPropagation();
      setDraft(draftRef.current.filter((_, i) => i !== index));
      if (draftRef.current.length - 1 < 3) setClosed(false);
    };

    // Right-click / long-press anywhere (no drawing tool) → what's here.
    const onContext = (e: MapMouseEvent) => {
      if (drawing) return;
      e.preventDefault();
      showInfo(e.lngLat, e.point);
    };
    const cancelPress = () => { if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; } };
    const onTouchStart = (e: MapLayerTouchEvent) => {
      cancelPress();
      if (drawing || e.originalEvent.touches.length !== 1) return;
      const { lngLat, point } = e;
      pressTimer = setTimeout(() => showInfo(lngLat, point), 650);
    };

    map.on('click', onClick);
    map.on('mousedown', 'tool-draft-hit', startDrag);
    map.on('touchstart', 'tool-draft-hit', startDrag);
    map.on('mousemove', onDragMove);
    map.on('touchmove', onDragMove);
    map.on('mouseup', endDrag);
    map.on('touchend', endDrag);
    map.on('contextmenu', 'tool-draft-hit', onVertexContext);
    map.on('contextmenu', onContext);
    map.on('touchstart', onTouchStart);
    map.on('touchmove', cancelPress);
    map.on('touchend', cancelPress);
    map.on('movestart', cancelPress);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && toolRef.current) setTool(null);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      cancelPress();
      map.off('click', onClick);
      map.off('mousedown', 'tool-draft-hit', startDrag);
      map.off('touchstart', 'tool-draft-hit', startDrag);
      map.off('mousemove', onDragMove);
      map.off('touchmove', onDragMove);
      map.off('mouseup', endDrag);
      map.off('touchend', endDrag);
      map.off('contextmenu', 'tool-draft-hit', onVertexContext);
      map.off('contextmenu', onContext);
      map.off('touchstart', onTouchStart);
      map.off('touchmove', cancelPress);
      map.off('touchend', cancelPress);
      map.off('movestart', cancelPress);
      window.removeEventListener('keydown', onKey);
    };
  }, [map, tool, showInfo, toolActiveRef, notify]);

  // Leaving a drawing tool discards its unfinished draft.
  useEffect(() => {
    if (tool !== 'measure' && tool !== 'route') {
      setDraft([]);
      setClosed(false);
      setEditingId(null);
    }
  }, [tool]);

  // ---- actions ----------------------------------------------------------------------
  const pickTool = (t: Tool) => {
    setDraft([]);
    setClosed(false);
    setEditingId(null);
    setTool((cur) => (cur === t ? null : t));
  };

  const finishRoute = () => {
    if (draft.length < 2) return;
    const before = tracks.find((t) => t.id === editingId);
    const track: Track = {
      id: editingId ?? newId(),
      name: editingName ?? `Route ${++routeCount.current}`,
      points: draft,
      // An edited saved route keeps its link to the account and offers "Save changes".
      ...(before?.savedId ? { savedId: before.savedId, dirty: true } : {}),
    };
    setTracks((cur) => upsertTrack(cur, track));
    setSelectedId(track.id);
    setTool(null);
    // The routes list is in the dock: make room for it.
    setDataOpen(false);
    setImageOpen(false);
  };

  // The original stays in the list (just not drawn) while its points are
  // edited as the draft; only Finish writes the change back.
  const editTrack = (t: Track) => {
    setTool('route');
    setDraft(t.points);
    setEditingId(t.id);
  };

  const fit = (points: LngLat[]) => {
    const b = boundsOf(points);
    if (b) map.fitBounds(b, { padding: { top: 70, bottom: 220, left: 70, right: 70 }, maxZoom: 14, duration: 800 });
  };

  const importFiles = async (files: FileList | File[]) => {
    const all = Array.from(files);
    const isTable = await Promise.all(all.map(async (f) => isTableFile(f.name, /\.txt$/i.test(f.name) ? await f.slice(0, 2000).text() : '')));
    const tables = all.filter((_, i) => isTable[i]);
    if (tables.length) {
      const problem = await myData.openFile(tables[0]);
      setTool(null);
      setDataOpen(true);
      if (problem) notify(problem);
      if (tables.length === all.length) return;
    }
    const added: Track[] = [];
    let unreadable = 0;
    for (const file of all.filter((_, i) => !isTable[i])) {
      if (file.size > MAX_FILE_BYTES) { unreadable++; continue; }
      const found = parseTrackFile(file.name, await file.text());
      if (found.length === 0) unreadable++;
      added.push(...found);
    }
    if (added.length) {
      setTracks((cur) => [...cur, ...added]);
      // The routes list is in the dock: make room for it.
      if (!tables.length) setDataOpen(false);
      setImageOpen(false);
      setSelectedId(added[0].id);
      fit(added.flatMap((t) => t.points));
    }
    const total = all.length - tables.length;
    if (added.length === 0) notify(total > 1 ? 'No tracks found in those files. GPX, KML and GeoJSON lines are supported.' : 'No track found in that file. GPX, KML and GeoJSON lines are supported.');
    else if (unreadable) notify(`Added ${added.length} track${added.length === 1 ? '' : 's'}; ${unreadable} file${unreadable === 1 ? '' : 's'} had nothing usable.`);
    else notify(`Added ${added.length} track${added.length === 1 ? '' : 's'}.`);
  };

  // Drop files anywhere on the map.
  useEffect(() => {
    const el = map.getContainer();
    const over = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); };
    const drop = (e: DragEvent) => {
      if (!e.dataTransfer?.files.length) return;
      e.preventDefault();
      void importFiles(e.dataTransfer.files);
    };
    el.addEventListener('dragover', over);
    el.addEventListener('drop', drop);
    return () => {
      el.removeEventListener('dragover', over);
      el.removeEventListener('drop', drop);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);

  const locate = () => {
    if (!navigator.geolocation) return notify('This browser can’t share your location.');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const at: [number, number] = [pos.coords.longitude, pos.coords.latitude];
        meRef.current?.remove();
        const dot = document.createElement('div');
        dot.style.cssText = `width:16px;height:16px;border-radius:50%;background:#2563eb;border:3px solid #fff;box-shadow:0 0 0 2px rgba(37,99,235,.35)`;
        dot.setAttribute('aria-label', 'Your location');
        meRef.current = new ml.Marker({ element: dot }).setLngLat(at).addTo(map);
        map.flyTo({ center: at, zoom: Math.max(map.getZoom(), 13), duration: 1200 });
        // Once the map has settled there (at once, for a visitor who asks for less motion): what is
        // around and the forecast. Only the latest press counts.
        const mine = ++locatedRef.current;
        map.once('idle', () => { if (mine === locatedRef.current) props.onLocated?.({ lng: at[0], lat: at[1] }); });
        notify(`You are here, to within about ${formatDistance(pos.coords.accuracy)}.`);
      },
      (err) => notify(err.code === err.PERMISSION_DENIED
        ? 'Location is blocked. Allow location access for this site in your browser to use this.'
        : 'Couldn’t get your location right now.'),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
    );
  };

  const onSearchPick = (p: Place) => {
    popupRef.current?.remove();
    props.onSearchCard?.();
    if (p.bbox) map.fitBounds([[p.bbox[0], p.bbox[1]], [p.bbox[2], p.bbox[3]]], { padding: 60, maxZoom: 13, duration: 900 });
    else map.flyTo({ center: [p.lon, p.lat], zoom: Math.max(map.getZoom(), searchZoom(p)), duration: 900 });
    // A place to see is on the Sights layer: switch it on, so its pin and its neighbours are there.
    if (p.kind === 'sight') props.onShowOverlay?.('sights');
    popupRef.current = new ml.Popup({ maxWidth: '260px', offset: 8 })
      .setLngLat([p.lon, p.lat])
      .setDOMContent(popupNode({
        title: p.name,
        subtitle: [p.nameNe, p.detail].filter(Boolean).join(' · ') || undefined,
        rows: [],
        ...(p.kind === 'trek' && p.slug ? { links: trekLinks(p.slug) } : {}),
        ...(p.kind === 'sight' && p.wiki ? { link: { href: wikipediaUrl(p.wiki), label: 'Wikipedia' } } : {}),
      }))
      .addTo(map);
  };

  const onProfileHover = useCallback(
    (pt: LngLat | null) => {
      (map.getSource('tool-marker') as GeoJSONSource | undefined)?.setData(
        fc(pt ? [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: pt } }] : []),
      );
    },
    [map],
  );

  // ---- saved routes (signed-in members) --------------------------------------
  // One request per route at a time: a double click must not save twice.
  const withBusy = useMemo(() => singleFlight(setBusy), []);

  const unlinkSaved = (savedId: string) =>
    setTracks((cur) => cur.map((x) => (x.savedId === savedId ? { ...x, savedId: undefined, dirty: undefined } : x)));

  const saveTrack = (t: Track) =>
    withBusy(t.id, async () => {
      const created = t.savedId ? null : await saved.save(t.name, t.points);
      const r = created ?? (await saved.update(t.savedId as string, { points: t.points }));
      if (r.ok) {
        const savedId = created?.ok ? created.value.id : (t.savedId as string);
        setTracks((cur) => cur.map((x) => (x.id === t.id ? { ...x, savedId, dirty: false } : x)));
        notify(r.value.simplified ? 'Saved to your account (simplified to fit).' : 'Saved to your account.');
      } else if (r.status === 401) {
        notify('Sign in again to save this route.');
      } else if (r.status === 404 && t.savedId) {
        unlinkSaved(t.savedId);
        notify('That saved route no longer exists. Save it again to keep it.');
      } else {
        notify(r.error);
      }
    });

  const showSaved = (route: { id: string }, missing = 'That saved route no longer exists.') =>
    withBusy(route.id, async () => {
      const r = await saved.load(route.id);
      if (!r.ok) {
        notify(loadFailureNotice(r.status, missing, r.error));
        if (r.status === 404) saved.reload();
        return;
      }
      const track: Track = { id: newId(), name: r.value.name, points: r.value.points, savedId: route.id };
      setTracks((cur) => (cur.some((x) => x.savedId === route.id) ? cur : [...cur, track]));
      setSelectedId(track.id);
      fit(track.points);
    });

  const deleteSaved = (route: SavedRouteSummary) => {
    if (!window.confirm(`Delete “${route.name}” from your account? This can’t be undone.`)) return;
    void withBusy(route.id, async () => {
      const r = await saved.remove(route.id);
      if (r.ok || r.status === 404) {
        unlinkSaved(route.id);
        notify('Deleted from your account.');
      } else {
        notify(r.status === 401 ? 'Sign in again to manage your saved routes.' : r.error);
      }
    });
  };

  // A link to one saved route (`#r=<id>`): put it on the map once we know who is asking.
  useEffect(() => {
    if (!props.openSavedId || openedSaved.current) return;
    if (saved.status === 'loading') return;
    openedSaved.current = true;
    const unavailable = 'That saved route isn’t available on this account.';
    if (saved.status === 'signed-out') notify('Sign in to open that saved route.');
    else void showSaved({ id: props.openSavedId }, unavailable);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.openSavedId, saved.status]);

  // Each time the saved list arrives: routes that came back from the link
  // after a reload are recognised as saved, and a route whose saved copy was
  // deleted elsewhere stops claiming to be saved.
  useEffect(() => {
    if (saved.status !== 'ready') return;
    setTracks((cur) => reconcileWithSaved(cur, saved.routes));
  }, [saved.status, saved.routes]);

  // Opening the list asks for it afresh: routes saved or deleted on another
  // device show up without a page reload.
  const toggleSaved = () => {
    setImageOpen(false);
    setDataOpen(false);
    if (!savedOpen && saved.status !== 'loading') saved.reload();
    setSavedOpen(!savedOpen);
  };

  // Sign in and come straight back to this view, with whatever fits in the link.
  const signIn = (e: React.MouseEvent) => {
    e.preventDefault();
    // A saved route they came to open is still waiting: carry its id along.
    window.location.assign(signInHref(window.location.pathname, window.location.hash, saved.status === 'signed-out' ? props.openSavedId : null));
  };

  const savedOffMap = saved.routes.filter((r) => !tracks.some((t) => t.savedId === r.id));

  const exportTracks = (format: 'gpx' | 'kml' | 'geojson') => {
    const list = tracks.filter((t) => !hidden.includes(t.id));
    if (!list.length) return;
    const base = list.length === 1 ? list[0].name.replace(/[^\w\- ]+/g, '').trim() || 'route' : 'onnepal-routes';
    if (format === 'gpx') download(`${base}.gpx`, 'application/gpx+xml', toGPX(list));
    else if (format === 'kml') download(`${base}.kml`, 'application/vnd.google-earth.kml+xml', toKML(list));
    else download(`${base}.geojson`, 'application/geo+json', toGeoJSON(list));
  };

  // A toolbar button: an icon, named by its description for screen readers
  // and in a tooltip beside it on hover, keyboard focus or (briefly) a tap.
  const showTip = (key: ToolButtonKey, el: HTMLElement, forMs?: number) => {
    if (tipTimer.current) clearTimeout(tipTimer.current);
    const shell = el.closest('.nmap-tools')?.parentElement;
    if (!shell) return;
    const b = el.getBoundingClientRect();
    setTip({ key, top: b.top - shell.getBoundingClientRect().top + b.height / 2 });
    if (forMs) tipTimer.current = setTimeout(() => setTip(null), forMs);
  };
  const hideTip = () => { if (tipTimer.current) clearTimeout(tipTimer.current); setTip(null); };
  // Scrolling the column moves the buttons: follow the focused one (the
  // browser scrolls it into view when tabbed to), otherwise close the tip.
  const onToolsScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const focused = document.activeElement;
    const key = focused instanceof HTMLElement && e.currentTarget.contains(focused) && focused.matches(':focus-visible') ? focused.dataset.tool : undefined;
    if (key && key in TOOL_BUTTONS) showTip(key as ToolButtonKey, focused as HTMLElement);
    else hideTip();
  };
  useEffect(() => () => { if (tipTimer.current) clearTimeout(tipTimer.current); }, []);
  const toolButton = (key: ToolButtonKey, icon: React.ReactNode, onClick: () => void, pressed?: boolean) => (
    <button
      type="button"
      data-tool={key}
      className="nmap-btn nmap-tool"
      aria-pressed={pressed}
      aria-label={TOOL_BUTTONS[key].description}
      onClick={onClick}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') showTip(key, e.currentTarget); }}
      onPointerLeave={(e) => { if (e.pointerType === 'mouse') hideTip(); }}
      onPointerDown={(e) => { if (e.pointerType !== 'mouse') showTip(key, e.currentTarget, 1600); }}
      onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) showTip(key, e.currentTarget); }}
      onBlur={hideTip}
      onKeyDown={(e) => { if (e.key === 'Escape') hideTip(); }}
    >
      {icon}
    </button>
  );

  const draftLength = useMemo(() => lineLengthMeters(closed ? [...draft, draft[0]] : draft), [draft, closed]);
  const showDock = tool !== null || tracks.length > 0 || savedOpen || dataOpen || imageOpen;

  return (
    <>
      <div className="nmap-card nmap-tools" role="toolbar" aria-label="Map tools" aria-orientation="vertical" onScroll={onToolsScroll}>
        {toolButton('measure', <Ruler aria-hidden="true" />, () => pickTool('measure'), tool === 'measure')}
        {toolButton('route', <PenLine aria-hidden="true" />, () => pickTool('route'), tool === 'route')}
        {toolButton('inspect', <MapPin aria-hidden="true" />, () => pickTool('inspect'), tool === 'inspect')}
        {toolButton('rings', <CircleDot aria-hidden="true" />, () => { setDataOpen(false); setImageOpen(false); pickTool('rings'); }, tool === 'rings' || ringCentre !== null)}
        {toolButton('compare', <Columns2 aria-hidden="true" />, () => { setDataOpen(false); setImageOpen(false); pickTool('compare'); }, tool === 'compare' || cmp.a !== null)}
        {toolButton('import', <Upload aria-hidden="true" />, () => { hideTip(); fileRef.current?.click(); })}
        {toolButton('data', <Table2 aria-hidden="true" />, () => { setTool(null); setImageOpen(false); setDataOpen(!dataOpen); }, dataOpen || myData.on)}
        {toolButton('image', <ImageDown aria-hidden="true" />, () => { setTool(null); setDataOpen(false); setImageOpen(!imageOpen); }, imageOpen)}
        {toolButton('saved', <Bookmark aria-hidden="true" />, toggleSaved, savedOpen)}
        {toolButton('locate', <LocateFixed aria-hidden="true" />, locate)}
        <input
          ref={fileRef}
          type="file"
          hidden
          multiple
          accept=".gpx,.kml,.geojson,.json,application/gpx+xml,application/vnd.google-earth.kml+xml,application/geo+json"
          onChange={(e) => { if (e.target.files?.length) void importFiles(e.target.files); e.target.value = ''; }}
        />
      </div>

      {tip && (
        <div className="nmap-tooltip" aria-hidden="true" style={{ top: tip.top }}>
          <strong>{tooltipParts(tip.key).title}</strong>
          {tooltipParts(tip.key).detail && <span>{tooltipParts(tip.key).detail}</span>}
        </div>
      )}

      <SearchBox onPick={onSearchPick} />

      {showDock && (
        <section className="nmap-card nmap-dock" aria-label={tool ? 'Tool' : 'Routes'}>
          {tool === 'measure' && (
            <>
              <div className="nmap-dock-head">
                <strong>Measure</strong>
                <span style={{ display: 'flex', gap: 12 }}>
                  <button type="button" className="nmap-link" disabled={!draft.length} onClick={() => { setClosed(false); setDraft(draft.slice(0, -1)); }}>Undo</button>
                  <button type="button" className="nmap-link" disabled={!draft.length} onClick={() => { setDraft([]); setClosed(false); }}>Clear</button>
                  <button type="button" className="nmap-link" onClick={() => setTool(null)}>Done</button>
                </span>
              </div>
              {draft.length < 2 ? (
                <p className="nmap-hint">Click the map to add points. Click the first point again to close a shape and get its area. Drag a point to move it.</p>
              ) : (
                <div className="nmap-stats" aria-live="polite">
                  <span>{closed ? 'Perimeter' : 'Distance'} <strong>{formatDistance(draftLength)}</strong></span>
                  {closed && <span>Area <strong>{formatArea(polygonAreaSqMeters(draft))}</strong></span>}
                  {!closed && draft.length >= 3 && <span className="nmap-hint">Click the first point to measure area</span>}
                </div>
              )}
              {closed && draft.length >= 3 && <AreaStatsPanel ring={draft} />}
            </>
          )}

          {tool === 'route' && (
            <>
              <div className="nmap-dock-head">
                <strong>{editingName ? `Editing ${editingName}` : 'Draw a route'}</strong>
                <span style={{ display: 'flex', gap: 12 }}>
                  <button type="button" className="nmap-link" disabled={!draft.length} onClick={() => setDraft(draft.slice(0, -1))}>Undo</button>
                  <button type="button" className="nmap-link" onClick={() => setTool(null)}>Cancel</button>
                  <button type="button" className="nmap-btn" data-active="true" disabled={draft.length < 2} onClick={finishRoute}>Finish</button>
                </span>
              </div>
              {draft.length < 2 ? (
                <p className="nmap-hint">Click or tap along your route. Drag a point to move it; remove one with right-click, or Undo the last. Finish to see the elevation profile.</p>
              ) : (
                <div className="nmap-stats" aria-live="polite">
                  <span>Distance so far <strong>{formatDistance(draftLength)}</strong></span>
                  <span>{draft.length} points</span>
                </div>
              )}
            </>
          )}

          {tool === 'inspect' && (
            <div className="nmap-dock-head">
              <p className="nmap-hint"><Crosshair aria-hidden="true" style={{ width: 14, height: 14, display: 'inline', verticalAlign: '-2px' }} /> Click anywhere for coordinates, elevation and the municipality. Right-click or long-press does the same at any time.</p>
              <button type="button" className="nmap-link" onClick={() => setTool(null)}>Done</button>
            </div>
          )}

          {tool === 'rings' && (
            <RingsPanel centre={ringCentre} radii={ringRadii} onRadii={setRingRadii} onClear={() => setRingCentre(null)} onDone={() => setTool(null)} />
          )}

          {tool === 'compare' && (
            <ComparePanel
              a={cmp.a}
              b={cmp.b}
              onSwap={() => setCmp((c) => ({ a: c.b, b: c.a, next: c.next === 'a' ? 'b' : 'a' }))}
              onClear={() => setCmp({ a: null, b: null, next: 'a' })}
              onDone={() => setTool(null)}
            />
          )}

          {tool === null && dataOpen && <MyDataPanel api={myData} onClose={() => setDataOpen(false)} />}
          {tool === null && !dataOpen && imageOpen && <SaveImagePanel map={map} imageKey={imageKey} onClose={() => setImageOpen(false)} />}

          {tool === null && !dataOpen && !imageOpen && tracks.length > 0 && (
            <>
              <div className="nmap-dock-head">
                <strong>Routes</strong>
                <span style={{ display: 'flex', gap: 12 }}>
                  <span className="nmap-hint">Export:</span>
                  <button type="button" className="nmap-link" onClick={() => exportTracks('gpx')}>GPX</button>
                  <button type="button" className="nmap-link" onClick={() => exportTracks('kml')}>KML</button>
                  <button type="button" className="nmap-link" onClick={() => exportTracks('geojson')}>GeoJSON</button>
                </span>
              </div>
              {tracks.map((t) => {
                const isHidden = hidden.includes(t.id);
                return (
                  <div key={t.id} className="nmap-row">
                    <span style={{ opacity: isHidden ? 0.5 : 1, fontWeight: t.id === selectedId ? 600 : 400 }}>{t.name} · {formatDistance(lineLengthMeters(t.points))}</span>
                    <button type="button" className="nmap-link" onClick={() => { setHidden((h) => h.filter((x) => x !== t.id)); setSelectedId(t.id); fit(t.points); }}>Profile</button>
                    {t.points.length <= 400 && <button type="button" className="nmap-link" onClick={() => editTrack(t)}>Edit</button>}
                    <button type="button" className="nmap-link" onClick={() => setHidden((h) => (isHidden ? h.filter((x) => x !== t.id) : [...h, t.id]))}>{isHidden ? 'Show' : 'Hide'}</button>
                    <button type="button" className="nmap-link" aria-label={`Remove ${t.name} from the map`} onClick={() => { setTracks((cur) => cur.filter((x) => x.id !== t.id)); if (selectedId === t.id) setSelectedId(null); }}>Remove</button>
                    {(() => {
                      const state = routeSaveState(saved.status, t);
                      if (state === 'saved') return <span className="nmap-saved">Saved</span>;
                      if (state === 'loading') return <span className="nmap-saved" aria-hidden="true">…</span>;
                      if (state !== 'save' && state !== 'changed') return null;
                      return <button type="button" className="nmap-link nmap-save" disabled={busy.includes(t.id)} aria-label={state === 'changed' ? `Save changes to ${t.name}` : `Save ${t.name} to your account`} onClick={() => void saveTrack(t)}>{busy.includes(t.id) ? 'Saving…' : state === 'changed' ? 'Save changes' : 'Save'}</button>;
                    })()}
                  </div>
                );
              })}
              {selected && <ProfilePanel key={selected.id} points={selected.points} onHover={onProfileHover} />}
              {saved.status === 'error' && !savedOpen && (
                <p className="nmap-hint nmap-saved-note">Couldn’t reach your account, so routes can’t be saved right now. <button type="button" className="nmap-link" onClick={() => saved.reload()}>Retry</button></p>
              )}
              {saved.status === 'signed-out' && !savedOpen && (
                <p className="nmap-hint nmap-saved-note"><Link className="nmap-link" href="/login?next=/map" onClick={signIn}>Sign in</Link> to keep routes on all your devices</p>
              )}
            </>
          )}

          {tool === null && !dataOpen && !imageOpen && savedOpen && (
            <div className={tracks.length > 0 ? 'nmap-saved-block' : undefined}>
              <div className="nmap-dock-head">
                <strong>My saved routes</strong>
                <button type="button" className="nmap-link" onClick={() => setSavedOpen(false)}>Close</button>
              </div>
              {saved.status === 'loading' && <p className="nmap-hint">Loading…</p>}
              {saved.status === 'signed-out' && (
                <p className="nmap-hint"><Link className="nmap-link" href="/login?next=/map" onClick={signIn}>Sign in</Link> to keep routes on all your devices</p>
              )}
              {saved.status === 'error' && (
                <p className="nmap-hint">Couldn’t load your saved routes. <button type="button" className="nmap-link" onClick={() => saved.reload()}>Retry</button></p>
              )}
              {saved.status === 'ready' && saved.routes.length === 0 && (
                <p className="nmap-hint">Nothing saved yet. Draw or import a route, then press Save.</p>
              )}
              {saved.status === 'ready' && saved.routes.length > 0 && savedOffMap.length === 0 && (
                <p className="nmap-hint">All your saved routes are on the map.</p>
              )}
              {saved.status === 'ready' && savedOffMap.map((r) => (
                <div key={r.id} className="nmap-row">
                  <span>{r.name} · {formatDistance(r.lengthM)}</span>
                  <button type="button" className="nmap-link" disabled={busy.includes(r.id)} aria-label={`Show ${r.name} on the map`} onClick={() => void showSaved(r)}>Show</button>
                  <button type="button" className="nmap-link" disabled={busy.includes(r.id)} aria-label={`Delete ${r.name} from your account`} onClick={() => deleteSaved(r)}>Delete</button>
                </div>
              ))}
              {saved.status === 'ready' && saved.routes.length > 0 && (
                <p className="nmap-hint nmap-saved-note"><Link className="nmap-link" href="/saved">Rename or download them</Link> on your Saved page</p>
              )}
            </div>
          )}
        </section>
      )}
    </>
  );
}

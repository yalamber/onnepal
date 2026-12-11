'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { GeoJSONSource, LineLayerSpecification, Map as MlMap } from 'maplibre-gl';
import { decodePolyline } from '@/lib/map/hash';
import {
  ANY_TREK, HEIGHT_BANDS, LENGTH_BANDS, PROVINCES, SORTS, filterTreks, finderSummary, trekLine,
  type TrekFilter, type TrekFinderItem,
} from '@/lib/treks/finder';
import '@/components/ui/combobox.css';

const EMPTY = { type: 'FeatureCollection' as const, features: [] };
const MATCH = 'finder-match';
/** Matches that OnNepal traced: they are not in the trek tiles, so their lines are fetched. */
const TRACED = 'finder-traced';
const PICK = 'finder-pick';
const GLOW: NonNullable<LineLayerSpecification['paint']> = { 'line-color': '#0e7490', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 4, 12, 9], 'line-opacity': 0.45 };

type Line = Array<[number, number]>;
const lineMemo = new Map<string, Promise<Line[]>>();
/** A trek's line, from the same static file its page draws. */
function trekLines(slug: string): Promise<Line[]> {
  let lines = lineMemo.get(slug);
  if (!lines) {
    lines = fetch(`/map-assets/treks/${slug}.json`)
      .then((r) => (r.ok ? (r.json() as Promise<{ sections: string[] }>) : Promise.reject(new Error(String(r.status)))))
      .then((g) => g.sections.map((s) => decodePolyline(s)).filter((s) => s.length >= 2));
    lines.catch(() => lineMemo.delete(slug)); // not kept: the next press tries again
    lineMemo.set(slug, lines);
  }
  return lines;
}
const asFeature = (lines: Line[]) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'MultiLineString' as const, coordinates: lines } });

/**
 * "Find a trek": filter the treks by length, highest point and province;
 * the matches are highlighted on the map, and picking one goes to it and
 * draws its line, with links to its page and its GPX file.
 */
export function TrekFinder({ map, onClose, notify }: {
  map: MlMap;
  onClose: () => void;
  notify: (message: string) => void;
}) {
  const [items, setItems] = useState<TrekFinderItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<TrekFilter>(ANY_TREK);
  const [picked, setPicked] = useState<string | null>(null);
  const [top, setTop] = useState(104);
  const pickRef = useRef(0);
  const boxRef = useRef<HTMLElement>(null);

  useEffect(() => {
    let live = true;
    fetch('/api/treks/finder')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => { if (live) setItems((d as { treks: TrekFinderItem[] }).treks ?? []); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, []);

  // Sit just under the row of layer buttons, however many lines it takes (it rewraps when the
  // window, the layers panel or the homepage's side panel changes the room it has).
  useEffect(() => {
    const shell = map.getContainer().parentElement;
    const chips = shell?.querySelector('.nmap-chips');
    if (!shell || !chips) return;
    const place = () => setTop(Math.round(chips.getBoundingClientRect().bottom - shell.getBoundingClientRect().top) + 6);
    place();
    const watch = new ResizeObserver(place);
    watch.observe(chips);
    return () => watch.disconnect();
  }, [map]);

  const found = useMemo(() => filterTreks(items ?? [], filter), [items, filter]);
  const filtering = filter.length !== 'any' || filter.height !== 'any' || filter.province !== '';

  // Two layers of our own: a glow under every match, and the picked trek's line.
  useEffect(() => {
    const before = map.getLayer('ov-treks-label') ? 'ov-treks-label' : undefined;
    map.addLayer({
      id: MATCH, type: 'line', source: 'overlays', 'source-layer': 'treks', filter: ['in', ['get', 'osm_id'], ['literal', []]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: GLOW,
    }, before);
    map.addSource(TRACED, { type: 'geojson', data: EMPTY });
    map.addLayer({ id: TRACED, type: 'line', source: TRACED, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: GLOW }, before);
    map.addSource(PICK, { type: 'geojson', data: EMPTY });
    map.addLayer({ id: `${PICK}-casing`, type: 'line', source: PICK, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 7, 'line-opacity': 0.9 } }, before);
    map.addLayer({ id: PICK, type: 'line', source: PICK, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#0f1419', 'line-width': 3.5 } }, before);
    return () => {
      // Leaving the page removes the map before this runs: then there is nothing left to take off it.
      try {
        for (const id of [PICK, `${PICK}-casing`, TRACED, MATCH]) if (map.getLayer(id)) map.removeLayer(id);
        for (const id of [PICK, TRACED]) if (map.getSource(id)) map.removeSource(id);
      } catch { /* the map is gone */ }
    };
  }, [map]);

  useEffect(() => {
    if (!map.getLayer(MATCH)) return;
    // With no filter set every trek "matches": the glow would only repeat the trek layer.
    map.setFilter(MATCH, ['in', ['get', 'osm_id'], ['literal', filtering ? found.flatMap((t) => t.ids) : []]]);
    // The few OnNepal traced are not in the tiles: their lines are fetched and glow the same way.
    let live = true;
    const traced = filtering ? found.filter((t) => t.traced) : [];
    void Promise.all(traced.map((t) => trekLines(t.slug).catch(() => [] as Line[]))).then((all) => {
      if (live) (map.getSource(TRACED) as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: all.filter((l) => l.length).map(asFeature) });
    });
    return () => { live = false; };
  }, [map, found, filtering]);

  // Only the provinces that have a trek are offered.
  const provinces = useMemo(() => PROVINCES.filter((p) => (items ?? []).some((t) => t.provinces.includes(p))), [items]);

  const pick = (t: TrekFinderItem) => {
    const mine = ++pickRef.current;
    setPicked(t.slug);
    trekLines(t.slug)
      .then((lines) => {
        if (mine !== pickRef.current) return; // another trek was picked meanwhile
        (map.getSource(PICK) as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: [asFeature(lines)] });
      })
      .catch(() => notify('That trek’s line could not be loaded just now.'));
  };

  // Go to the picked trek once the panel has its new shape (on a phone it shrinks to the one trek),
  // so the trek lands in the part of the map that is not covered.
  useEffect(() => {
    const t = picked ? (items ?? []).find((i) => i.slug === picked) : undefined;
    const shell = map.getContainer().parentElement?.getBoundingClientRect();
    const panel = boxRef.current?.getBoundingClientRect();
    if (!t || !shell || !panel) return;
    const sheet = panel.width >= shell.width - 2; // across the bottom, as on a phone
    const layers = map.getContainer().parentElement?.querySelector('.nmap-layers')?.getBoundingClientRect().width ?? 0;
    const pad = sheet
      ? { top: 110, bottom: Math.round(shell.bottom - panel.top) + 24, left: 104 /* the tool column */, right: 30 }
      : { top: 130, bottom: 60, left: Math.round(panel.right - shell.left) + 40, right: layers && shell.width - panel.right - layers >= 300 ? Math.round(layers) + 24 : 60 };
    // Never more padding than map: with too little room left, the trek is simply centred in what there is.
    if (shell.height - pad.top - pad.bottom < 90) pad.top = 20;
    if (shell.height - pad.top - pad.bottom < 90) pad.bottom = Math.max(0, shell.height - pad.top - 90);
    if (shell.width - pad.left - pad.right < 90) { pad.left = 30; pad.right = 30; }
    map.fitBounds([[t.bbox[0], t.bbox[1]], [t.bbox[2], t.bbox[3]]], { padding: pad, maxZoom: 13, duration: 900 });
  }, [map, picked, items]);

  const set = (patch: Partial<TrekFilter>) => {
    setFilter((f) => ({ ...f, ...patch }));
    setPicked(null);
    pickRef.current++;
    (map.getSource(PICK) as GeoJSONSource | undefined)?.setData(EMPTY);
  };

  return (
    <section ref={boxRef} className="nmap-card nmap-finder" data-picked={picked != null} style={{ top }} aria-labelledby="nmap-finder-h">
      <header className="nmap-finder-head">
        <h2 id="nmap-finder-h">Find a trek</h2>
        <button type="button" className="nmap-btn" onClick={onClose} aria-label="Close the trek finder"><X aria-hidden="true" /></button>
      </header>
      <div className="nmap-finder-filters">
        <select className="dd-select" aria-label="Length" value={filter.length} onChange={(e) => set({ length: e.target.value as TrekFilter['length'] })}>
          {LENGTH_BANDS.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
        </select>
        <select className="dd-select" aria-label="Highest point" value={filter.height} onChange={(e) => set({ height: e.target.value as TrekFilter['height'] })}>
          {HEIGHT_BANDS.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
        </select>
        <select className="dd-select" aria-label="Province" value={filter.province} onChange={(e) => set({ province: e.target.value })}>
          <option value="">Any province</option>
          {(provinces.length ? provinces : PROVINCES).map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <select className="dd-select" aria-label="Sort by" value={filter.sort} onChange={(e) => set({ sort: e.target.value as TrekFilter['sort'] })}>
          {SORTS.map((s) => <option key={s.key} value={s.key}>Sort: {s.label.toLowerCase()}</option>)}
        </select>
      </div>
      <p className="nmap-finder-count" role="status">
        {failed ? 'The list of treks could not be loaded. Close this and try again.' : items == null ? 'Loading the treks…' : finderSummary(found.length, filter)}
      </p>
      {picked && (
        <button type="button" className="nmap-finder-back" onClick={() => set({})}>
          Back to {found.length === 1 ? 'the list' : `all ${found.length} treks`}
        </button>
      )}
      <ul className="nmap-finder-list">
        {found.map((t) => (
          <li key={t.slug} data-picked={picked === t.slug}>
            <button type="button" className="nmap-finder-item" aria-pressed={picked === t.slug} onClick={() => pick(t)}>
              <span className="nmap-finder-name">{t.name}</span>
              <span className="nmap-finder-line">{trekLine(t)}</span>
            </button>
            {picked === t.slug && (
              <p className="nmap-finder-links">
                <a href={`/treks/${t.slug}`}>Trek page</a>
                <a href={`/treks/${t.slug}.gpx`} download>GPX</a>
                <a href={`/treks/${t.slug}.kml`} download>KML</a>
              </p>
            )}
          </li>
        ))}
      </ul>
      <p className="nmap-finder-note">Lengths and heights are as mapped in OpenStreetMap; some routes are mapped only in part. A trek&rsquo;s page says how complete it is.</p>
    </section>
  );
}

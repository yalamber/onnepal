'use client';

import { useEffect, useState } from 'react';
import type { GeoJSONSource, Map as MlMap } from 'maplibre-gl';
import type { Feature } from 'geojson';
import type { LngLat } from '@/lib/map/geo';
import { RING_SETS, RINGS_NOTE, circleRing, countText, nearestText, ringCounts, ringLabel, ringsCsvRows, usableRadii, type KindRings } from '@/lib/map/rings';
import { locate } from '@/lib/coords';
import { csvCell } from '@/lib/data-join';
import { loadNearby } from './place-card';
import { loadLevels } from './level-index';
import { AreaStatsPanel } from './area-stats-panel';

const INK = '#0f1419';
const fc = (features: Feature[]) => ({ type: 'FeatureCollection' as const, features });

/** The rings' source and layers, added once to a map. */
export function addRingLayers(map: MlMap) {
  if (map.getSource('tool-rings')) return;
  map.addSource('tool-rings', { type: 'geojson', data: fc([]) });
  map.addLayer({ id: 'tool-rings-line', type: 'line', source: 'tool-rings', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': INK, 'line-width': 1.6, 'line-dasharray': [3, 2], 'line-opacity': 0.85 } });
  map.addLayer({
    id: 'tool-rings-label', type: 'symbol', source: 'tool-rings', filter: ['all', ['==', ['geometry-type'], 'Point'], ['has', 'label']],
    layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Medium'], 'text-size': 12, 'text-allow-overlap': true, 'text-ignore-placement': true },
    paint: { 'text-color': INK, 'text-halo-color': '#ffffff', 'text-halo-width': 2 },
  });
  map.addLayer({ id: 'tool-rings-centre', type: 'circle', source: 'tool-rings', filter: ['all', ['==', ['geometry-type'], 'Point'], ['!', ['has', 'label']]], paint: { 'circle-radius': 6, 'circle-color': '#ffffff', 'circle-stroke-color': INK, 'circle-stroke-width': 2.5 } });
}

/** Draws the rings (or clears them, with no centre). */
export function drawRings(map: MlMap, centre: LngLat | null, radii: number[]) {
  const features: Feature[] = [];
  if (centre) {
    for (const r of usableRadii(radii)) {
      const ring = circleRing(centre, r);
      features.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: ring } });
      // The label sits where the circle crosses north of the centre (the ring's first point).
      features.push({ type: 'Feature', properties: { label: ringLabel(r) }, geometry: { type: 'Point', coordinates: ring[0] } });
    }
    features.push({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: centre } });
  }
  (map.getSource('tool-rings') as GeoJSONSource | undefined)?.setData(fc(features));
}

export function RingsPanel({ centre, radii, onRadii, onClear, onDone }: {
  centre: LngLat | null;
  radii: number[];
  onRadii: (r: number[]) => void;
  onClear: () => void;
  onDone: () => void;
}) {
  // Counts carry the key they were worked out for: new headings never sit over old figures.
  const [result, setResult] = useState<{ key: string; counts: KindRings[] } | null>(null);
  const [place, setPlace] = useState<string | null>(null);
  const [state, setState] = useState<'idle' | 'working' | 'failed'>('idle');
  const [attempt, setAttempt] = useState(0);
  const rs = usableRadii(radii);
  const key = centre ? `${centre[0].toFixed(6)},${centre[1].toFixed(6)}|${rs.join(',')}` : '';
  const counts = result && result.key === key ? result.counts : null;

  useEffect(() => {
    setResult(null);
    setPlace(null);
    if (!centre) { setState('idle'); return; }
    let live = true;
    setState('working');
    const [lng, lat] = centre;
    loadNearby(lat, lng).then((features) => {
      if (!live) return;
      // A square of the index that could not be read would undercount: then no counts at all.
      if (!features) { setState('failed'); return; }
      setResult({ key, counts: ringCounts({ lat, lng }, rs, features) });
      setState('idle');
    }).catch(() => { if (live) setState('failed'); });
    loadLevels().then(({ index, nation }) => {
      if (!live) return;
      const p = locate(lng, lat, index, nation);
      if (p.kind === 'in' || p.kind === 'hole') setPlace(`${p.level.name} ${p.level.type}, ${p.level.district}`);
      else if (p.kind === 'gap') setPlace(`near ${p.level.name} ${p.level.type}, ${p.level.district} (on a boundary: check)`);
      else setPlace('outside Nepal');
    }).catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);

  const download = () => {
    if (!centre || !counts) return;
    const rows = ringsCsvRows({ lng: centre[0], lat: centre[1] }, rs, counts, new Date().toISOString().slice(0, 10), place);
    const url = URL.createObjectURL(new Blob([`﻿${rows.map((r) => r.map((c) => csvCell(c)).join(',')).join('\r\n')}\r\n`], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'rings-on-onnepal.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const outer = centre && rs.length ? circleRing(centre, rs[rs.length - 1], 64).slice(0, -1) : null;

  return (
    <>
      <div className="nmap-dock-head">
        <strong>Rings</strong>
        <span style={{ display: 'flex', gap: 12 }}>
          <button type="button" className="nmap-link" disabled={!centre} onClick={onClear}>Clear</button>
          <button type="button" className="nmap-link" onClick={onDone}>Done</button>
        </span>
      </div>
      <div className="nmap-rings-sets" role="group" aria-label="Ring distances">
        {RING_SETS.map((set) => {
          const on = set.join(',') === rs.join(',');
          return (
            <button key={set.join(',')} type="button" className="nmap-btn" data-active={on ? 'true' : undefined} aria-pressed={on} onClick={() => onRadii(set)}>
              {set.join(', ')} km
            </button>
          );
        })}
      </div>
      {!centre ? (
        <p className="nmap-hint">Click the map to put the centre of the rings there. Click again to move it.</p>
      ) : (
        <div aria-live="polite">
          <p className="nmap-hint nmap-rings-where">
            Centre {centre[1].toFixed(5)}, {centre[0].toFixed(5)}{place ? `, ${place}` : ''}. Click elsewhere to move it.
          </p>
          {state === 'working' && <p className="nmap-hint">Counting…</p>}
          {state === 'failed' && <p className="nmap-hint">Could not load the places around here just now, so nothing is counted. <button type="button" className="nmap-link" onClick={() => setAttempt((n) => n + 1)}>Try again</button></p>}
          {counts && (
            <table className="nmap-rings-table">
              <thead>
                <tr><th scope="col">Mapped</th>{rs.map((r) => <th key={r} scope="col">within {r} km</th>)}<th scope="col">Nearest</th></tr>
              </thead>
              <tbody>
                {counts.map((c) => (
                  <tr key={c.kind}>
                    <th scope="row">{c.many}</th>
                    {c.within.map((n, i) => <td key={rs[i]} data-none={n === 0 ? 'true' : undefined}>{countText(n)}</td>)}
                    <td className="nmap-rings-nearest">{nearestText(c.nearest)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="nmap-hint nmap-rings-note">{RINGS_NOTE} © OpenStreetMap contributors.</p>
          {counts && <p><button type="button" className="nmap-link" onClick={download}>Download as CSV</button></p>}
          {outer && <AreaStatsPanel ring={outer} />}
        </div>
      )}
    </>
  );
}

'use client';

import { useEffect, useRef, useState } from 'react';
import type { LngLat } from '@/lib/map/geo';
import { polygonAreaSqMeters } from '@/lib/map/geo';
import { boxOf, cellsInBox, countPlaces, heightSummary, heightZoom, inRing, sampleGrid, selfIntersects, shareOfBox, sharePct, shares, thin, type PlaceCounts } from '@/lib/map/area-stats';
import { decodeNation, indexLevels, locate, type LevelIndex, type LevelShape } from '@/lib/coords';
import { sampleElevations } from '@/lib/map/elevation';
import { fetchDemRaster } from '@/lib/map/dem-raster';
import type { NearbyFile } from '@/lib/map/nearby';
import { POPULATION, POPULATION_YEAR, roundPeople } from '@/lib/population';
import { csvCell } from '@/lib/data-join';

interface Stats {
  areaKm2: number;
  crosses: boolean;
  samples: number;
  outside: number;
  districts: Array<{ key: string; share: number }>;
  levels: Array<{ key: string; share: number }>;
  people: number | null;
  places: PlaceCounts | null;
  heights: ReturnType<typeof heightSummary>;
  sights: string[];
}

// Large and shared by every shape: fetched once a session.
let levelsOnce: Promise<{ index: LevelIndex[]; nation: ReturnType<typeof decodeNation> }> | null = null;
const loadLevels = () => (levelsOnce ??= fetch('/map-assets/locallevels-all.json')
  .then((r) => (r.ok ? r.json() as Promise<{ levels: LevelShape[]; nation?: string[] }> : Promise.reject(new Error(String(r.status)))))
  .then((j) => ({ index: indexLevels(j.levels), nation: decodeNation(j.nation ?? []) }))
  .catch((e) => { levelsOnce = null; throw e; }));

const PLACES: Array<[keyof PlaceCounts, string, string]> = [
  ['hospital', 'Hospitals', 'hospital'], ['pharmacy', 'Pharmacies', 'pharmacy'], ['fuel', 'Petrol pumps', 'petrol pump'],
  ['bank', 'Banks', 'bank'], ['atm', 'Cash machines', 'cash machine'], ['police', 'Police', 'police post'],
];

// Which index squares exist: only those are asked for, and any that fails makes the counts unknown.
let cellsOnce: Promise<Set<string>> | null = null;
const loadCells = () => (cellsOnce ??= fetch('/map-assets/nearby/index.json')
  .then((r) => (r.ok ? r.json() as Promise<{ cells: string[] }> : Promise.reject(new Error(String(r.status)))))
  .then((j) => new Set(j.cells))
  .catch((e) => { cellsOnce = null; throw e; }));

const POP_BY_DISTRICT = new Map(POPULATION.districts.map((d) => [d.name, d.total]));

/** "What is in this area?" for a closed Measure shape. */
export function AreaStatsPanel({ ring }: { ring: LngLat[] }) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [state, setState] = useState<'idle' | 'working' | 'failed'>('idle');
  const [heightsOn, setHeightsOn] = useState(true);

  // A changed shape: the old figures no longer apply.
  const shapeKey = ring.map(([x, y]) => `${x.toFixed(5)},${y.toFixed(5)}`).join(';');
  const current = useRef(shapeKey);
  current.current = shapeKey;
  useEffect(() => { setStats(null); setState('idle'); }, [shapeKey]);

  const run = async () => {
    if (state === 'working') return;
    // A corner dragged while this runs makes its answer another shape's: it is then dropped.
    const asked = shapeKey;
    setState('working');
    try {
      const box = boxOf(ring);
      const pts = sampleGrid(ring, 1500);
      const crosses = selfIntersects(ring);
      // A shape that crosses itself has no area of its own: the share of its box the samples cover stands in.
      const [w, s, e, n] = box;
      const boxKm2 = (e - w) * 111.32 * Math.cos((((s + n) / 2) * Math.PI) / 180) * (n - s) * 110.57;
      const areaKm2 = crosses ? boxKm2 * shareOfBox(ring) : polygonAreaSqMeters(ring) / 1e6;
      const [{ index, nation }, files, sightsJson] = await Promise.all([
        loadLevels(),
        loadCells().then((have) => Promise.all(cellsInBox(box).filter((c) => have.has(c))
          .map((c) => fetch(`/map-assets/nearby/${c}.json`).then((r) => (r.ok ? r.json() as Promise<NearbyFile> : null)).catch(() => null)))),
        fetch('/api/sights').then((r) => (r.ok ? r.json() as Promise<{ sights?: Array<{ name: string; lat: number; lon: number }> }> : null)).catch(() => null),
      ]);
      const placed = pts.map((p) => locate(p[0], p[1], index, nation));
      // A point in a hole of the boundary data (Lumbini's sacred garden) is in Nepal, under the level around it.
      const inNepal = placed.map((p) => (p.kind === 'in' || p.kind === 'gap' || p.kind === 'hole' ? p.level : null));
      const districts = shares(inNepal.map((l) => l && l.district));
      const levels = shares(inNepal.map((l) => l && `${l.name} ${l.type}, ${l.district}`));
      const people = districts.length ? districts.reduce((sum, d) => sum + (POP_BY_DISTRICT.get(d.key) ?? 0), 0) : null;
      // A square that could not be read makes the counts incomplete: then none are given.
      const places = files.some((f) => f === null) ? null : countPlaces(files as NearbyFile[], ring);
      const sights = (sightsJson?.sights ?? []).filter((s) => inRing([s.lon, s.lat], ring)).map((s) => s.name);
      let heights: Stats['heights'] = null;
      if (heightsOn) {
        const sample = thin(pts.filter((_, i) => inNepal[i]), 300);
        heights = heightSummary(await sampleElevations(sample, fetchDemRaster, heightZoom(areaKm2)));
      }
      if (current.current !== asked) { setState('idle'); return; }
      setStats({ areaKm2, crosses, samples: pts.length, outside: inNepal.filter((l) => !l).length, districts, levels, people, places, heights, sights });
      setState('idle');
    } catch {
      if (current.current === asked) setState('failed');
    }
  };

  const download = () => {
    if (!stats) return;
    const rows: Array<Array<string | number>> = [
      ['about', `A shape drawn on onnepal.com/map, ${new Date().toISOString().slice(0, 10)}. Shares are from ${stats.samples} points sampled across it.`],
      [stats.crosses ? 'area_km2_estimated (the shape crosses itself)' : 'area_km2', Math.round(stats.areaKm2 * 100) / 100],
      ...(stats.people !== null ? [['people_in_the_districts_touched (UNFPA projection, CC BY 3.0 IGO; not shared out by area)', stats.people] as [string, number]] : []),
      ...(stats.heights ? [['lowest_m', stats.heights.min], ['highest_m', stats.heights.max], ['middle_m', stats.heights.median]] as Array<[string, number]> : []),
      [],
      ['kind', 'name', 'share_of_area'],
      ...stats.districts.map((d) => ['district', d.key, Math.round(d.share * 1000) / 1000]),
      ...stats.levels.map((l) => ['local level', l.key, Math.round(l.share * 1000) / 1000]),
      [],
      ['places as mapped in OpenStreetMap (ODbL)', 'count'],
      ...(stats.places ? PLACES.map(([k, label]) => [label, stats.places![k]]) : []),
      [],
      ['places to see (Wikidata, CC0)'],
      ...stats.sights.map((s) => [s]),
    ];
    const url = URL.createObjectURL(new Blob([`﻿${rows.map((r) => r.map((c) => csvCell(c)).join(',')).join('\r\n')}\r\n`], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'area-on-onnepal.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (!stats) {
    return (
      <div className="nmap-area" aria-live="polite">
        <div className="nmap-area-row">
          <button type="button" className="nmap-btn" data-active="true" disabled={state === 'working'} onClick={() => void run()}>
            {state === 'working' ? 'Working it out…' : 'What is in this area?'}
          </button>
          <label className="nmap-hint nmap-area-check">
            <input type="checkbox" checked={heightsOn} onChange={(e) => setHeightsOn(e.target.checked)} /> heights too
          </label>
        </div>
        {state === 'working' && <p className="sr-only">Working out what is in the area.</p>}
        {state === 'failed' && <p className="nmap-hint">Could not load what is needed just now. Try again.</p>}
      </div>
    );
  }

  const top = (list: Array<{ key: string; share: number }>, n: number) => (
    <>
      {list.slice(0, n).map((d) => `${d.key} ${sharePct(d.share)}`).join(' · ')}
      {list.length > n ? ` · and ${list.length - n} more` : ''}
    </>
  );

  return (
    <div className="nmap-area" aria-live="polite">
      {stats.districts.length === 0 ? (
        <p className="nmap-hint">This shape is outside Nepal.</p>
      ) : (
        <dl className="nmap-area-list">
          <dt>Districts</dt><dd>{top(stats.districts, 6)}</dd>
          <dt>Local levels</dt><dd>{top(stats.levels, 5)}</dd>
          {stats.outside > 0 && <><dt>Outside Nepal</dt><dd>{sharePct(stats.outside / stats.samples)} of the shape</dd></>}
          {stats.heights && <><dt>Heights</dt><dd>{stats.heights.min.toLocaleString('en-US')} to {stats.heights.max.toLocaleString('en-US')} m, middle {stats.heights.median.toLocaleString('en-US')} m</dd></>}
          {stats.people !== null && (
            <><dt>People</dt><dd>
              The {stats.districts.length === 1 ? 'district' : `${stats.districts.length} districts`} it touches: about {roundPeople(stats.people)} in all ({POPULATION_YEAR} projection by UNFPA, CC BY 3.0 IGO, which runs high). Not shared out by area: the shape&rsquo;s own count is not known.
            </dd></>
          )}
          {stats.places && (
            <><dt>Mapped inside</dt><dd>
              {PLACES.filter(([k]) => stats.places![k] > 0).map(([k, label]) => `${label} ${stats.places![k].toLocaleString('en-US')}`).join(' · ') || 'none of the everyday places we index'}
            </dd></>
          )}
          {stats.sights.length > 0 && <><dt>Places to see</dt><dd>{stats.sights.slice(0, 8).join(' · ')}{stats.sights.length > 8 ? ` · and ${stats.sights.length - 8} more` : ''}</dd></>}
        </dl>
      )}
      <p className="nmap-hint nmap-area-note">
        {stats.crosses ? 'The shape crosses itself: its area is estimated from the points that fall inside it. ' : ''}Shares from {stats.samples.toLocaleString('en-US')} points sampled across the shape. Places as mapped in OpenStreetMap, not a
        complete list; a hospital counts only if tagged and named as one. {stats.heights ? 'Heights from Mapzen terrain tiles, about 30 m across or coarser for large areas.' : ''}
      </p>
      <div className="nmap-area-row">
        <button type="button" className="nmap-link" onClick={download}>Download as CSV</button>
        <button type="button" className="nmap-link" onClick={() => setStats(null)}>Close</button>
      </div>
    </div>
  );
}

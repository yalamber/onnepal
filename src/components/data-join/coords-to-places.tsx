'use client';

import './map-your-data.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { decodePolyline } from '@/lib/map/hash';
import { csvCell, parseTable, projector } from '@/lib/data-join';
import {
  NEAR_BOUNDARY_M, decodeNation, guessCoordColumns, indexLevels, locate, nearestOf, readPoints,
  type CoordColumns, type LevelIndex, type LevelShape, type PairColumn, type Place,
} from '@/lib/coords';
import { sampleElevations } from '@/lib/map/elevation';
import { fetchDemRaster } from '@/lib/map/dem-raster';
import { nepalTowns } from '@/lib/nepal-cities';

const MAX_POINTS = 5000;
/** Heights are read for at most this many points: each needs a tile from outside, about 50 KB. */
const MAX_HEIGHTS = 1000;

/** A tile fetcher that runs at most `n` at a time. */
function limited<T>(get: (z: number, x: number, y: number) => Promise<T>, n: number) {
  let running = 0;
  const queue: Array<() => void> = [];
  const next = () => { running--; queue.shift()?.(); };
  return (z: number, x: number, y: number) => new Promise<T>((resolve, reject) => {
    const go = () => { running++; get(z, x, y).then(resolve, reject).finally(next); };
    if (running < n) go(); else queue.push(go);
  });
}
const WIDTH = 960;
const TOWNS = nepalTowns();

export interface CoordsExample { csv: string }

interface Result {
  line: number; lat: number; lon: number; swapped: boolean; place: Place;
  town: { name: string; km: number } | null; heightM: number | null;
}

/** What to tell the reader about a point, in one short phrase; null when there is nothing to check. */
const levelName = (l: LevelIndex) => `${l.name} ${l.type}`;

function check(r: Result, heights = false): string | null {
  const notes: string[] = [];
  if (r.swapped) notes.push('latitude and longitude were the wrong way round: swapped');
  if (r.place.kind === 'in' && r.place.edgeM < NEAR_BOUNDARY_M) notes.push(`${r.place.edgeM} m from a boundary: check`);
  if (r.place.kind === 'hole') notes.push('in an area the boundary data leaves out');
  if (r.place.kind === 'gap') notes.push(`between two local level outlines, which are simplified: nearest is ${levelName(r.place.level)}, ${r.place.edgeM} m away; check`);
  if (r.place.kind === 'between') notes.push(`outside Nepal's outline, ${r.place.edgeM} m from ${levelName(r.place.level)}: outside Nepal, or on the border`);
  if (r.place.kind === 'outside') notes.push('outside Nepal');
  if (heights && r.heightM === null && r.place.kind !== 'outside') notes.push('height could not be read');
  return notes.length ? notes.join('; ') : null;
}

const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function download(name: string, body: string) {
  const url = URL.createObjectURL(new Blob([`﻿${body}`], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function CoordsToPlaces({ example }: { example: CoordsExample }) {
  const [text, setText] = useState('');
  const [cols, setCols] = useState<CoordColumns | PairColumn | null>(null);
  const [heights, setHeights] = useState(false);
  const [index, setIndex] = useState<LevelIndex[] | null>(null);
  const [nation, setNation] = useState<ReturnType<typeof decodeNation>>([]);
  const [outline, setOutline] = useState<string[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [results, setResults] = useState<Result[] | null>(null);
  const [working, setWorking] = useState(false);

  const rows = useMemo(() => parseTable(text), [text]);
  const header = rows[0] ?? [];

  // A new table: guess its columns again.
  const lastText = useRef('');
  useEffect(() => {
    if (text === lastText.current) return;
    lastText.current = text;
    setResults(null);
    setCols(rows.length >= 2 ? guessCoordColumns(rows) : null);
  }, [text, rows]);

  // The outlines are large: fetched only once there is a table to place.
  useEffect(() => {
    if (index || loadError || rows.length < 2) return;
    let gone = false;
    Promise.all([
      fetch('/map-assets/locallevels-all.json').then((r) => (r.ok ? r.json() as Promise<{ levels: LevelShape[]; nation?: string[] }> : Promise.reject(new Error(String(r.status))))),
      fetch('/map-assets/districts-all.json').then((r) => (r.ok ? r.json() as Promise<{ districts: Array<{ sections: string[] }> }> : Promise.reject(new Error(String(r.status))))),
    ]).then(([ll, dd]) => {
      if (gone) return;
      setNation(decodeNation(ll.nation ?? []));
      setIndex(indexLevels(ll.levels));
      const p = projector(WIDTH);
      setOutline(dd.districts.map((d) => d.sections.map((sec) => `M${decodePolyline(sec).map(([x, y]) => p.at(x, y).join(',')).join('L')}Z`).join('')));
    }).catch(() => { if (!gone) setLoadError(true); });
    return () => { gone = true; };
  }, [rows.length, index, loadError]);

  const read = useMemo(() => (cols && rows.length >= 2 ? readPoints(rows, cols) : null), [rows, cols]);

  // Place every point; heights only when asked for (they need tiles from outside, see the note).
  useEffect(() => {
    if (!index || !read) return;
    let gone = false;
    setWorking(false);
    const pts = read.points.slice(0, MAX_POINTS);
    const placed: Result[] = pts.map((p) => {
      const place = locate(p.lon, p.lat, index, nation);
      // No "nearest town" for a point outside Nepal: the nearest Nepali town to Lhasa says nothing useful.
      const t = place.kind === 'outside' ? null : nearestOf(p.lat, p.lon, TOWNS);
      return { ...p, place, town: t ? { name: t.item.name, km: t.km } : null, heightM: null };
    });
    setResults(placed);
    if (!heights) return;
    setWorking(true);
    const inNepal = placed.filter((r) => r.place.kind !== 'outside').slice(0, MAX_HEIGHTS);
    // Six tiles at a time, each one's time limit starting when it is asked for: thousands at once would
    // mostly time out in the browser's queue.
    sampleElevations(inNepal.map((r) => [r.lon, r.lat] as [number, number]), limited(fetchDemRaster, 6), 12)
      .then((h) => {
        if (gone) return;
        const byLine = new Map(inNepal.map((r, i) => [r.line, Number.isFinite(h[i]) ? Math.round(h[i]) : null]));
        setResults(placed.map((r) => ({ ...r, heightM: byLine.get(r.line) ?? null })));
      })
      .finally(() => { if (!gone) setWorking(false); });
    return () => { gone = true; setWorking(false); };
  }, [index, read, heights, nation]);

  const loadFile = (f: File | undefined) => {
    if (!f) return;
    if (f.size > 5_000_000) { alert('That file is over 5 MB. This tool reads up to 5,000 points.'); return; }
    f.text().then(setText);
  };

  const counts = results && {
    all: results.length,
    inNepal: results.filter((r) => r.place.kind === 'in').length,
    gap: results.filter((r) => r.place.kind === 'gap').length,
    near: results.filter((r) => r.place.kind === 'in' && r.place.edgeM < NEAR_BOUNDARY_M).length,
    swapped: results.filter((r) => r.swapped).length,
    outside: results.filter((r) => r.place.kind === 'outside' || r.place.kind === 'between').length,
    hole: results.filter((r) => r.place.kind === 'hole').length,
  };

  const downloadCsv = () => {
    if (!results) return;
    const width = Math.max(...rows.map((r) => r.length));
    const head = [...Array.from({ length: width }, (_, i) => header[i] || `column_${i + 1}`),
      'province', 'district', 'local_level', 'local_level_type', 'metres_to_boundary', 'nearest_town', 'nearest_town_km', ...(heights ? ['height_m'] : []), 'check'];
    const byLine = new Map(results.map((r) => [r.line, r]));
    const lines = [head.map(csvCell).join(',')];
    rows.slice(1).forEach((row, i) => {
      const r = byLine.get(i + 2);
      // A point in a sliver between simplified outlines gets the nearest level, with the note to check it.
      const l = r && (r.place.kind === 'in' || r.place.kind === 'gap') ? r.place.level : null;
      const cells = [...Array.from({ length: width }, (_, c) => row[c] ?? ''),
        l ? l.province : '', l ? l.district : '', l ? l.name : '', l ? l.type : '',
        r?.place.kind === 'in' ? r.place.edgeM : '', r?.town?.name ?? '', r?.town ? r.town.km.toFixed(1) : '',
        ...(heights ? [r?.heightM ?? ''] : []),
        r ? (check(r, heights) ?? '') : read?.points.some((pt) => pt.line === i + 2) ? `not placed: over ${MAX_POINTS.toLocaleString('en-US')} points` : 'could not read the coordinates'];
      lines.push(cells.map((c) => csvCell(c)).join(','));
    });
    download('points-with-places.csv', `${lines.join('\r\n')}\r\n`);
  };

  const p = projector(WIDTH);

  return (
    <div className="myd">
      <section aria-labelledby="ctp-step1">
        <h2 id="ctp-step1">1. Your points</h2>
        <p className="myd-hint">
          A table with a header row and the latitude and longitude of each point: in two columns (Latitude and Longitude,
          lat and lon, or y and x), or both in one. Decimal degrees (27.7172) or degrees, minutes and seconds
          (27°43&prime;2&Prime;N). Up to {MAX_POINTS.toLocaleString('en-US')} points.
        </p>
        <textarea aria-label="Your points, pasted from a spreadsheet or as CSV" value={text} onChange={(e) => setText(e.target.value)}
          placeholder={'Site,Latitude,Longitude\nSchool A,27.7172,85.3240\n…'} rows={8} spellCheck={false} />
        <div className="myd-row">
          <label className="btn btn-ghost myd-file">
            Choose a CSV file
            <input type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" onChange={(e) => loadFile(e.target.files?.[0])} />
          </label>
          <button type="button" className="btn btn-ghost" onClick={() => setText(example.csv)}>Try it with an example</button>
          {text && <button type="button" className="btn btn-ghost" onClick={() => setText('')}>Clear</button>}
        </div>
        <p className="myd-private">
          Your points stay on your computer: they are placed in your browser and never sent to OnNepal.
        </p>
      </section>

      {rows.length >= 2 && (
        <section aria-labelledby="ctp-step2">
          <h2 id="ctp-step2">2. Columns and heights</h2>
          {!cols && <p className="myd-hint">No latitude and longitude found. Choose the columns:</p>}
          <div className="myd-fields">
            <label>Latitude <select className="dd-select" value={cols && cols.pair === undefined ? cols.lat : ''} onChange={(e) => { const v = Number(e.target.value); setCols({ lat: v, lon: cols && cols.pair === undefined ? cols.lon : (v === 0 ? 1 : 0) }); }}>
              <option value="" disabled>Choose</option>
              {header.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
            </select></label>
            <label>Longitude <select className="dd-select" value={cols && cols.pair === undefined ? cols.lon : ''} onChange={(e) => { const v = Number(e.target.value); setCols({ lon: v, lat: cols && cols.pair === undefined ? cols.lat : (v === 0 ? 1 : 0) }); }}>
              <option value="" disabled>Choose</option>
              {header.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
            </select></label>
            {cols?.pair !== undefined && <p className="myd-hint myd-wide">Reading both from the column “{header[cols.pair]}”.</p>}
          </div>
          <label className="ctp-check">
            <input type="checkbox" checked={heights} onChange={(e) => setHeights(e.target.checked)} />
            <span>
              Also give each point&rsquo;s height. Heights come from public elevation tiles on Amazon&rsquo;s servers
              (Mapzen terrain, about 30 m across): to read them, your browser asks for the tiles your points fall in, which
              shows roughly where they are (to about 10 km), though not the points themselves. Leave this off for
              sensitive locations.
            </span>
          </label>
          {loadError && <p className="myd-hint">The boundaries could not be loaded. Reload the page to try again.</p>}
          {!index && !loadError && <p className="myd-hint">Loading the boundaries of the 753 local levels…</p>}
        </section>
      )}

      {results && counts && (
        <section aria-labelledby="ctp-step3">
          <h2 id="ctp-step3">3. Your points, placed</h2>
          <div className="myd-report" role="status">
            <p><strong>{counts.inNepal} of {counts.all} points</strong> placed in a local level{working ? '; reading heights…' : ''}.</p>
            {counts.near > 0 && <p>{n(counts.near, 'is', 'are')} within {NEAR_BOUNDARY_M} m of a boundary: the boundaries here are simplified to about 30 m, so check {counts.near === 1 ? 'it' : 'these'}.</p>}
            {counts.swapped > 0 && <p>{n(counts.swapped, 'point had', 'points had')} latitude and longitude the wrong way round: swapped.</p>}
            {counts.gap > 0 && <p>{n(counts.gap, 'point falls', 'points fall')} between two local levels&rsquo; simplified outlines, inside Nepal: the nearest is given, to check.</p>}
            {counts.hole > 0 && <p>{n(counts.hole, 'point falls', 'points fall')} in an area the boundary data leaves out (Lumbini&rsquo;s sacred garden is one).</p>}
            {counts.outside > 0 && <p>{n(counts.outside, 'point is', 'points are')} outside Nepal&rsquo;s outline.</p>}
            {read?.metres && <p>These look like projected coordinates in metres (UTM or MUTM easting and northing), not latitude and longitude in degrees. Convert them to degrees (WGS 84) first, in a GIS program.</p>}
            {read && read.bad.length > 0 && <p>Could not read the coordinates on row {read.bad.slice(0, 12).map((b) => b.line).join(', ')}{read.bad.length > 12 ? ` and ${read.bad.length - 12} more` : ''}.</p>}
            {read && read.points.length > MAX_POINTS && <p>Only the first {MAX_POINTS.toLocaleString('en-US')} points were placed.</p>}
            {heights && results.filter((r) => r.place.kind !== 'outside').length > MAX_HEIGHTS && <p>Heights were read for the first {MAX_HEIGHTS.toLocaleString('en-US')} points only.</p>}
          </div>
          {outline && (
            <svg viewBox={`0 0 ${WIDTH} ${p.height}`} className="myd-svg" role="img" aria-label={`Your ${counts.all} points on a map of Nepal`}>
              {outline.map((d, i) => <path key={i} d={d} fill="#f4f2ec" stroke="#d8d4ca" strokeWidth={0.8} />)}
              {results.filter((r) => r.place.kind !== 'outside').map((r) => {
                const [x, y] = p.at(r.lon, r.lat);
                const flagged = check(r, heights) !== null;
                return <circle key={r.line} cx={x} cy={y} r={4} fill={flagged ? '#b45309' : '#0a4a5e'} stroke="#fff" strokeWidth={1}><title>{`Row ${r.line}: ${r.place.kind === 'in' ? levelName(r.place.level) : check(r)}`}</title></circle>;
              })}
            </svg>
          )}
          <div className="myd-row">
            <button type="button" className="btn btn-primary" onClick={downloadCsv} disabled={working}>Download your table with places (CSV)</button>
          </div>
          <div className="ctp-scroll">
            <table className="myd-table ctp-table">
              <thead><tr>
                <th scope="col">Row</th><th scope="col">Local level</th><th scope="col">District</th><th scope="col">Province</th>
                <th scope="col">Nearest town</th>{heights && <th scope="col" className="num">Height</th>}<th scope="col">Check</th>
              </tr></thead>
              <tbody>
                {results.slice(0, 300).map((r) => (
                  <tr key={r.line}>
                    <td>{r.line}</td>
                    <td>{r.place.kind === 'in' ? levelName(r.place.level) : r.place.kind === 'hole' ? `(inside ${levelName(r.place.level)})` : r.place.kind === 'gap' ? `${levelName(r.place.level)}?` : '—'}</td>
                    <td>{r.place.kind === 'in' || r.place.kind === 'gap' ? r.place.level.district : ''}</td>
                    <td>{r.place.kind === 'in' || r.place.kind === 'gap' ? r.place.level.province : ''}</td>
                    <td>{r.town ? `${r.town.name}, ${r.town.km < 10 ? r.town.km.toFixed(1) : Math.round(r.town.km)} km` : ''}</td>
                    {heights && <td className="num">{r.heightM !== null ? `${r.heightM.toLocaleString('en-US')} m` : ''}</td>}
                    <td>{check(r, heights) ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {results.length > 300 && <p className="myd-hint">The first 300 are shown; the download has them all.</p>}
          </div>
        </section>
      )}
    </div>
  );
}

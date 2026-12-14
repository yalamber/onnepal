'use client';

import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import Link from 'next/link';
import type { GeoJSONSource, Map as MlMap, MapMouseEvent, Popup } from 'maplibre-gl';
import { readPoints, locate } from '@/lib/coords';
import type { BreakMethod } from '@/lib/data-join';
import {
  classesFor, columnName, districtOutline, columnValues, districtFill, districtLines, joinTable, labelColumn, placeRows, pointColour, pointFeatures,
  pointsBox, readMyTable, rowDetails, MY_DATA_MAX_ROWS, isTableFile,
} from '@/lib/map/my-data';
import { popupNode } from './feature-popup';
import { DATA_LINK_MAX, dataLinkUrl, dataLinksSupported, packDataLink, unpackDataLink, type DataLink } from '@/lib/map/data-link';
import { loadLevels } from './level-index';

type MapLibre = typeof import('maplibre-gl');
/**
 * A click handler the map asks: with `points` before its own layers, with `districts` after they found nothing.
 * True when it showed something, so the map opens nothing of its own.
 */
export type MapClickHook = MutableRefObject<((e: MapMouseEvent, phase: 'points' | 'districts') => boolean) | null>;

const POINT_COLOUR = '#c2410c';
const MAX_FILE_BYTES = 15 * 1024 * 1024;
const fc = (features: unknown[]) => ({ type: 'FeatureCollection' as const, features }) as GeoJSON.FeatureCollection;

/**
 * Room around fitted points: clear of the tool column, the search row and layer buttons, the dock and an open
 * layers panel, as they lie on this map. Scaled down when that leaves too little, so the fit never fails.
 */
function fitPadding(map: MlMap) {
  const box = map.getContainer().getBoundingClientRect();
  const frame = map.getContainer().parentElement ?? map.getContainer();
  const rect = (sel: string) => {
    const el = frame.querySelector(sel);
    const r = el?.getBoundingClientRect();
    return r && r.width > 0 && r.height > 0 ? r : null;
  };
  const tools = rect('.nmap-tools');
  const chips = rect('.nmap-chips') ?? rect('.nmap-search');
  const dock = rect('.nmap-dock');
  const layers = rect('.nmap-layers');
  const pad = {
    left: (tools ? tools.right - box.left : 0) + 24,
    top: (chips ? chips.bottom - box.top : 0) + 24,
    right: (layers ? box.right - layers.left : 0) + 24,
    bottom: (dock ? box.bottom - dock.top : 0) + 24,
  };
  const sx = Math.min(1, (box.width * 0.7) / (pad.left + pad.right));
  const sy = Math.min(1, (box.height * 0.7) / (pad.top + pad.bottom));
  return { left: Math.round(pad.left * sx), right: Math.round(pad.right * sx), top: Math.round(pad.top * sy), bottom: Math.round(pad.bottom * sy) };
}

export { isTableFile };

export function useMyData(map: MlMap, ml: MapLibre, clickHook: MapClickHook) {
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [nameCol, setNameCol] = useState(0);
  const [valueCol, setValueCol] = useState<number | null>(null);
  const [labelCol, setLabelCol] = useState<number | null>(null);
  const [k, setK] = useState(5);
  const [method, setMethod] = useState<BreakMethod>('quantile');
  const popupRef = useRef<Popup | null>(null);
  /** Columns a link asked for: used in place of the guess for the table it brought. */
  const pending = useRef<DataLink | null>(null);

  const table = useMemo(() => readMyTable(text), [text]);
  const { rows, kind } = table;

  // A new table: guess its columns again (or take the ones its link gave).
  useEffect(() => {
    popupRef.current?.remove();
    const asked = pending.current && pending.current.text === text ? pending.current : null;
    pending.current = null;
    if (asked && table.kind) {
      const width = Math.max(0, ...table.rows.map((r) => r.length));
      const col = (c: number | null) => (c !== null && c < width ? c : null);
      if (table.kind === 'districts') setNameCol(col(asked.nameCol) ?? table.nameCol);
      if (table.kind === 'points') setLabelCol(col(asked.labelCol));
      const v = col(asked.valueCol);
      setValueCol(v !== null && table.valueCols.includes(v) ? v : table.kind === 'districts' ? (table.valueCols[0] ?? null) : null);
      setK(asked.k);
      setMethod(asked.method);
      return;
    }
    if (table.kind === 'districts') {
      setNameCol(table.nameCol);
      setValueCol(table.valueCols[0] ?? null);
    } else if (table.kind === 'points' && table.coords) {
      const skip = table.coords.pair !== undefined ? [table.coords.pair] : [table.coords.lat, table.coords.lon];
      setLabelCol(labelColumn(table.rows, skip));
      setValueCol(null);
    }
  }, [table]); // eslint-disable-line react-hooks/exhaustive-deps

  const coordSkip = table.coords ? (table.coords.pair !== undefined ? [table.coords.pair] : [table.coords.lat, table.coords.lon]) : [];
  const join = useMemo(() => (kind === 'districts' && valueCol !== null ? joinTable(rows, nameCol, valueCol) : null), [kind, rows, nameCol, valueCol]);
  const read = useMemo(() => (kind === 'points' && table.coords ? readPoints(rows, table.coords) : null), [kind, rows, table.coords]);
  const values = useMemo(
    () => (join ? join.rows.map((r) => r.value) : read && valueCol !== null ? columnValues(rows, valueCol) : []),
    [join, read, rows, valueCol],
  );
  const classes = useMemo(
    () => (kind === 'districts' || valueCol !== null ? classesFor(values, k, method) : null),
    [kind, valueCol, values, k, method],
  );
  const features = useMemo(
    () => (read ? pointFeatures(rows, read, labelCol, valueCol, classes) : []),
    [read, rows, labelCol, valueCol, classes],
  );
  const lines = useMemo(() => (join ? districtLines(join) : new Map<string, number>()), [join]);

  // ---- layers -----------------------------------------------------------------
  useEffect(() => {
    if (!map.getSource('mydata-points')) {
      map.addSource('mydata-points', { type: 'geojson', data: fc([]) });
      // Beneath the basemap's labels (the first is the contour labels), so names stay readable over the colours.
      const firstName = map.getStyle().layers?.find((l) => l.type === 'symbol' && !l.id.startsWith('ov-'))?.id;
      map.addLayer({ id: 'mydata-fill', type: 'fill', source: 'overlays', 'source-layer': 'districts', layout: { visibility: 'none' }, paint: { 'fill-color': 'rgba(0,0,0,0)', 'fill-opacity': 0.78 } }, firstName);
      map.addLayer({ id: 'mydata-line', type: 'line', source: 'overlays', 'source-layer': 'districts', layout: { visibility: 'none' }, paint: { 'line-color': 'rgba(0,0,0,0)', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.9, 11, 1.8], 'line-opacity': 0.7 } }, firstName);
      map.addLayer({ id: 'mydata-pts-ring', type: 'circle', source: 'mydata-points', layout: { visibility: 'none' }, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, 4.5, 12, 8], 'circle-color': '#ffffff' } });
      map.addLayer({ id: 'mydata-pts', type: 'circle', source: 'mydata-points', layout: { visibility: 'none' }, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, 3, 12, 6], 'circle-color': POINT_COLOUR } });
    }
  }, [map]);

  useEffect(() => {
    const show = (id: string, on: boolean) => { if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none'); };
    const districtsOn = kind === 'districts' && join !== null && classes !== null;
    show('mydata-fill', districtsOn);
    show('mydata-line', districtsOn);
    if (districtsOn) {
      map.setPaintProperty('mydata-fill', 'fill-color', districtFill(join, classes) as never);
      map.setPaintProperty('mydata-line', 'line-color', districtOutline(join) as never);
    }
    const pointsOn = kind === 'points' && features.length > 0;
    show('mydata-pts', pointsOn);
    show('mydata-pts-ring', pointsOn);
    (map.getSource('mydata-points') as GeoJSONSource | undefined)?.setData(fc(pointsOn ? features : []));
    if (pointsOn) map.setPaintProperty('mydata-pts', 'circle-color', pointColour(classes, POINT_COLOUR) as never);
  }, [map, kind, join, classes, features]);

  // A new table: bring it into view.
  const fitted = useRef('');
  useEffect(() => {
    if (!text || fitted.current === text) return;
    if (kind === 'points' && features.length) {
      fitted.current = text;
      const b = pointsBox(features);
      if (b) map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: fitPadding(map), maxZoom: 13, duration: 800 });
    } else if (kind === 'districts' && join?.rows.length) {
      fitted.current = text;
      map.fitBounds([[80.05, 26.34], [88.21, 30.45]], { padding: 40, duration: 800 });
    }
  }, [map, text, kind, features, join]);

  // ---- clicks -----------------------------------------------------------------------
  // The map asks twice: for points before its own layers (they sit on top), for districts only after
  // its own layers found nothing, so a coloured district never hides a hospital or a trek beneath it.
  const byLine = useMemo(() => new Map(features.map((f) => [f.properties.line, f.geometry.coordinates])), [features]);
  useEffect(() => {
    const pad = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches ? 14 : 6;
    clickHook.current = (e, phase) => {
      if (phase === 'points') popupRef.current?.remove();
      if (phase === 'points' && kind === 'points' && map.getLayer('mydata-pts')) {
        const { x, y } = e.point;
        const near = map.queryRenderedFeatures([[x - pad, y - pad], [x + pad, y + pad]], { layers: ['mydata-pts'] });
        if (!near.length) return false;
        // The nearest dot, at its position as given (the rendered one is rounded to the tile grid).
        let best: { line: number; at: [number, number]; d: number } | null = null;
        for (const f of near) {
          const line = Number(f.properties?.line);
          const at = byLine.get(line);
          if (!at) continue;
          const p = map.project(at);
          const d = Math.hypot(p.x - x, p.y - y);
          if (!best || d < best.d) best = { line, at, d };
        }
        if (!best) return false;
        const { line, at } = best;
        const skip = [...coordSkip, ...(labelCol === null ? [] : [labelCol])];
        const label = labelCol === null ? '' : (rows[line - 1]?.[labelCol] ?? '').trim().slice(0, 60);
        const node = popupNode({ title: label || `Row ${line}`, subtitle: `Line ${line} of your table`, rows: rowDetails(rows, line, skip) });
        // Where the point is comes a moment later, from the local level outlines.
        let dl = node.querySelector('dl');
        if (!dl) { dl = document.createElement('dl'); const sub = node.querySelector('.ne'); node.insertBefore(dl, sub ? sub.nextSibling : null); }
        const waitDt = document.createElement('dt'); waitDt.textContent = 'Place';
        const waitDd = document.createElement('dd'); waitDd.textContent = '…';
        dl.appendChild(waitDt);
        dl.appendChild(waitDd);
        popupRef.current = new ml.Popup({ maxWidth: '300px', offset: 8 }).setLngLat(at).setDOMContent(node).addTo(map);
        const list = dl;
        loadLevels().then(({ index, nation }) => {
          waitDt.remove();
          waitDd.remove();
          for (const [k2, v] of placeRows(locate(at[0], at[1], index, nation))) {
            const dt = document.createElement('dt'); dt.textContent = k2;
            const dd = document.createElement('dd'); dd.textContent = v;
            list.appendChild(dt);
            list.appendChild(dd);
          }
        }).catch(() => { waitDd.textContent = 'unavailable'; });
        return true;
      }
      if (phase === 'districts' && kind === 'districts' && join && map.getLayer('mydata-fill')) {
        const hit = map.queryRenderedFeatures(e.point, { layers: ['mydata-fill'] })[0];
        const name = hit?.properties?.name ? String(hit.properties.name) : null;
        const line = name ? lines.get(name) : undefined;
        if (!name || line === undefined) return false;
        const given = rows[line - 1]?.[nameCol] ?? '';
        const node = popupNode({
          title: `${name} District`,
          subtitle: `Line ${line} of your table${given.trim() && given.trim() !== name ? `, as “${given.trim()}”` : ''}`,
          rows: rowDetails(rows, line, [nameCol]),
        });
        popupRef.current?.remove();
        popupRef.current = new ml.Popup({ maxWidth: '300px', offset: 8 }).setLngLat(e.lngLat).setDOMContent(node).addTo(map);
        return true;
      }
      return false;
    };
    return () => { clickHook.current = null; };
  }, [map, ml, clickHook, kind, join, lines, rows, nameCol, labelCol, byLine, coordSkip.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  const openFile = async (file: File) => {
    if (file.size > MAX_FILE_BYTES) return 'That file is too large: up to 15 MB.';
    setFileName(file.name);
    setText(await file.text());
    return null;
  };

  /** Opens a table carried in a link; false if the link's table cannot be read. */
  const openLink = async (value: string) => {
    const d = await unpackDataLink(value);
    if (!d) return false;
    pending.current = d;
    setFileName(d.file);
    setText(d.text);
    return true;
  };

  /** A link to this view with the table in it, or null when the table is too large for one. */
  const makeLink = async () => (!dataLinksSupported() ? Promise.reject(new Error('unsupported')) : packDataLink({ text, file: fileName, nameCol, valueCol, labelCol, k, method })
    .then((packed) => (packed ? dataLinkUrl(window.location.origin, '/map', window.location.hash, packed) : null)));

  const clear = () => {
    popupRef.current?.remove();
    pending.current = null;
    setText('');
    setFileName(null);
    fitted.current = '';
  };

  return {
    text, setText, fileName, openFile, openLink, makeLink, clear, table, kind, rows, join, read, classes, features,
    nameCol, setNameCol, valueCol, setValueCol, labelCol, setLabelCol, k, setK, method, setMethod, coordSkip,
    on: kind !== null,
  };
}

export type MyDataApi = ReturnType<typeof useMyData>;

/** The panel: paste or open a table, choose its columns, read the key. */
export function MyDataPanel({ api, onClose }: { api: MyDataApi; onClose: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [linkState, setLinkState] = useState<{ text: string; note: string; url?: string } | null>(null);
  const { rows, kind, join, read, classes, table } = api;
  const shareNote = linkState && linkState.text === api.text ? linkState : null;
  // Google's ad script, where it runs, runs in this page too: say so, and where there is none.
  const [adsHere, setAdsHere] = useState(false);
  useEffect(() => { setAdsHere(!!document.getElementById('adsbygoogle-js')); }, [api.text]);

  const share = async () => {
    const asked = api.text;
    let url: string | null;
    try { url = await api.makeLink(); } catch {
      setLinkState({ text: asked, note: 'This browser cannot make these links. Try a recent Chrome, Edge, Firefox or Safari, or send the file itself.' });
      return;
    }
    if (url === null) {
      setLinkState({ text: asked, note: `This table is too large to go in a link (over ${DATA_LINK_MAX.toLocaleString('en-US')} characters packed). Send the file itself instead.` });
      return;
    }
    let copied = false;
    try { await navigator.clipboard.writeText(url); copied = true; } catch { /* shown below to copy by hand */ }
    setLinkState({ text: asked, url, note: copied ? 'Link copied.' : 'Copy this link:' });
  };
  const cols = Array.from({ length: Math.max(0, ...rows.map((r) => r.length)) }, (_, c) => c);
  const valueChoices = table.valueCols;

  return (
    <div className="nmap-mydata">
      <div className="nmap-dock-head">
        <strong>Your data</strong>
        <span style={{ display: 'flex', gap: 12 }}>
          {api.text && <button type="button" className="nmap-link" onClick={api.clear}>Clear</button>}
          <button type="button" className="nmap-link" onClick={onClose}>Close</button>
        </span>
      </div>

      {!api.text && (
        <p className="nmap-hint">
          Paste a table from a spreadsheet, or open a CSV file (or drop it on the map). Rows with latitude and longitude become points,
          each placed in its local level; a column of district names with figures colours the districts.
        </p>
      )}
      {!api.fileName && (
        <textarea
          className="nmap-mydata-text"
          rows={api.text ? 3 : 4}
          aria-label="Your table: paste or type it here"
          placeholder={'District\tSchools\nKaski\t412\nChitwan\t388'}
          value={api.text}
          onChange={(e) => api.setText(e.target.value)}
        />
      )}
      {!api.text && (
        <div className="nmap-area-row">
          <button type="button" className="nmap-btn" onClick={() => fileRef.current?.click()}>Open a CSV file</button>
          <input
            ref={fileRef}
            type="file"
            hidden
            accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
            onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setError(await api.openFile(f)); }}
          />
        </div>
      )}
      {error && <p className="nmap-hint" role="alert">{error}</p>}

      {api.text && (
        <div className="nmap-area">
          <p className="nmap-hint" aria-live="polite">
            {api.fileName ? `${api.fileName}: ` : ''}
            {kind === 'points' && read && `${read.points.length.toLocaleString('en-US')} point${read.points.length === 1 ? '' : 's'} on the map. Click one for its row and where it is.`}
            {kind === 'districts' && join && `${join.rows.length} of 77 districts coloured. Click one for its row.`}
            {kind === null && 'No coordinates or district names found in this table. It needs a heading row, then a column of latitudes and one of longitudes, or a column of district names and one of figures.'}
            {table.cut > 0 && ` Only the first ${MY_DATA_MAX_ROWS.toLocaleString('en-US')} rows are drawn.`}
          </p>

          {kind === 'points' && read && (read.bad.length > 0 || read.metres || read.points.some((p) => p.swapped)) && (
            <p className="nmap-hint">
              {read.metres
                ? 'Most coordinates look like metres (UTM or MUTM), not degrees: convert them to latitude and longitude first. '
                : read.bad.length > 0 ? `${read.bad.length} row${read.bad.length === 1 ? '' : 's'} had no coordinates we could read (first: line ${read.bad[0].line}). ` : ''}
              {(() => { const n = read.points.filter((p) => p.swapped).length; return n > 0 && `${n} ${n === 1 ? 'row had its latitude and longitude the wrong way round; it was' : 'rows had latitude and longitude the wrong way round; they were'} swapped.`; })()}
            </p>
          )}

          {kind === 'districts' && join && (join.unmatched.length > 0 || join.rows.some((r) => r.how === 'close')) && (
            <p className="nmap-hint">
              {join.unmatched.length > 0 && `Not matched: ${join.unmatched.slice(0, 6).map((u) => `“${u.given}”${u.suggestion ? ` (${u.suggestion.name}?)` : ''}`).join(', ')}${join.unmatched.length > 6 ? ` and ${join.unmatched.length - 6} more` : ''}. `}
              {join.rows.some((r) => r.how === 'close') && `Read as near spellings, check: ${join.rows.filter((r) => r.how === 'close').map((r) => `“${r.given}” as ${r.name}`).join(', ')}.`}
            </p>
          )}

          {kind !== null && (
            <div className="nmap-area-row">
              {kind === 'districts' && (
                <label className="nmap-area-check">
                  Districts
                  <select className="dd-select" value={api.nameCol} onChange={(e) => api.setNameCol(Number(e.target.value))}>
                    {cols.map((c) => <option key={c} value={c}>{columnName(rows, c)}</option>)}
                  </select>
                </label>
              )}
              {kind === 'points' && (
                <label className="nmap-area-check">
                  Names
                  <select className="dd-select" value={api.labelCol ?? ''} onChange={(e) => api.setLabelCol(e.target.value === '' ? null : Number(e.target.value))}>
                    <option value="">Row numbers</option>
                    {cols.filter((c) => !api.coordSkip.includes(c)).map((c) => <option key={c} value={c}>{columnName(rows, c)}</option>)}
                  </select>
                </label>
              )}
              <label className="nmap-area-check">
                {kind === 'points' ? 'Colour by' : 'Figures'}
                <select className="dd-select" value={api.valueCol ?? ''} onChange={(e) => api.setValueCol(e.target.value === '' ? null : Number(e.target.value))}>
                  {kind === 'points' && <option value="">One colour</option>}
                  {valueChoices.map((c) => <option key={c} value={c}>{columnName(rows, c)}</option>)}
                </select>
              </label>
              {classes && (
                <>
                  <label className="nmap-area-check">
                    Classes
                    <select className="dd-select" value={api.k} onChange={(e) => api.setK(Number(e.target.value))}>
                      {[3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </label>
                  <label className="nmap-area-check">
                    Split
                    <select className="dd-select" value={api.method} onChange={(e) => api.setMethod(e.target.value as BreakMethod)}>
                      <option value="quantile">Equal counts</option>
                      <option value="equal">Equal steps</option>
                    </select>
                  </label>
                </>
              )}
            </div>
          )}

          {classes && (
            <ul className="nmap-mydata-key" aria-label={`Key: ${api.valueCol !== null ? columnName(rows, api.valueCol) : ''}`}>
              {classes.colours.map((c, i) => (
                <li key={c}><i style={{ background: c }} aria-hidden="true" />{classes.labels[i]} <span>({classes.counts[i]})</span></li>
              ))}
            </ul>
          )}

          {kind !== null && (
            <div className="nmap-mydata-share">
              <button type="button" className="nmap-link" onClick={() => void share()}>Copy a link with this table</button>
              {shareNote && (
                <p className="nmap-hint" role="status">
                  {shareNote.note}
                  {shareNote.url && shareNote.note !== 'Link copied.' && (
                    <input className="nmap-mydata-url" readOnly value={shareNote.url} aria-label="Link with your table" onFocus={(e) => e.currentTarget.select()} />
                  )}
                  {shareNote.url && ' The link holds your whole table: anyone you give it to can read every row, and it stays in the browser history of whoever opens it. It is not sent to OnNepal; it goes where you send it.'}
                </p>
              )}
            </div>
          )}

          <p className="nmap-hint nmap-area-note">
            Your table stays in this browser: nothing is sent to OnNepal. It is gone when you leave the page.{' '}
            {adsHere && <>This page also runs Google’s ad script; the tools linked here run none. </>}
            {kind === 'points'
              ? <>For every point’s place in a file, use <Link className="nmap-link" href="/coordinates-to-places">Coordinates to places</Link>.</>
              : <>For a map to download, use <Link className="nmap-link" href="/map-your-data">Put your data on the map</Link>.</>}
          </p>
        </div>
      )}
    </div>
  );
}


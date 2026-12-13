'use client';

import './map-your-data.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { decodePolyline } from '@/lib/map/hash';
import {
  NO_DATA, breaks, classLabels, classOf, csvCell, guessColumns, joinTable, palette, parseTable, projector, shortNumber,
  type BreakMethod,
} from '@/lib/data-join';

interface Shape { slug: string; name: string; province: string; sections: string[] }
interface Drawn { slug: string; name: string; province: string; d: string }

const WIDTH = 960;

/** The example: people per km² by district, from the UNFPA projection the site already holds. */
export interface ExampleTable { csv: string; title: string; source: string }

function pathsFor(shapes: Shape[]): Drawn[] {
  const p = projector(WIDTH);
  return shapes.map((s) => ({
    slug: s.slug, name: s.name, province: s.province,
    d: s.sections.map((sec) => {
      const pts = decodePolyline(sec).map(([lon, lat]) => p.at(lon, lat));
      return `M${pts.map(([x, y]) => `${x},${y}`).join('L')}Z`;
    }).join(''),
  }));
}

function download(name: string, type: string, body: BlobPart) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const fileSafe = (s: string) => (s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'nepal-map').slice(0, 60);

export function MapYourData({ example }: { example: ExampleTable }) {
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [source, setSource] = useState('');
  const [nameCol, setNameCol] = useState(0);
  const [valueCol, setValueCol] = useState(1);
  const [k, setK] = useState(5);
  const [method, setMethod] = useState<BreakMethod>('quantile');
  const [shapes, setShapes] = useState<Drawn[] | null>(null);
  const [shapeError, setShapeError] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    let gone = false;
    fetch('/map-assets/districts-all.json')
      .then((r) => (r.ok ? (r.json() as Promise<{ districts: Shape[] }>) : Promise.reject(new Error(String(r.status)))))
      .then((j) => { if (!gone) setShapes(pathsFor(j.districts)); })
      .catch(() => { if (!gone) setShapeError(true); });
    return () => { gone = true; };
  }, []);

  const rows = useMemo(() => parseTable(text), [text]);
  const header = rows[0] ?? [];

  // A new table: guess its columns again.
  const lastText = useRef('');
  useEffect(() => {
    if (text === lastText.current || rows.length < 2) return;
    lastText.current = text;
    const g = guessColumns(rows);
    setNameCol(g.name);
    setValueCol(g.values[0] ?? (g.name === 0 ? 1 : 0));
  }, [text, rows]);

  const joined = useMemo(() => (rows.length >= 2 ? joinTable(rows, nameCol, valueCol) : null), [rows, nameCol, valueCol]);
  const values = joined?.rows.map((r) => r.value) ?? [];
  const bounds = useMemo(() => breaks(values, k, method), [values.join(','), k, method]); // eslint-disable-line react-hooks/exhaustive-deps
  const colours = palette(bounds.length + 1);
  const labels = classLabels(bounds);
  const bySlug = new Map((joined?.rows ?? []).map((r) => [r.slug, r]));
  const missing = shapes?.filter((s) => !bySlug.has(s.slug)) ?? [];
  const close = joined?.rows.filter((r) => r.how === 'close') ?? [];
  const valueName = header[valueCol] || 'Value';
  const mapTitle = title.trim() || valueName;
  const p = projector(WIDTH);
  // The key, four to a row, then the source lines.
  const keyItems = labels.length + (missing.length ? 1 : 0);
  const keyRows = Math.ceil(keyItems / 4);
  const legendTop = p.height + 50;
  const sourceTop = keyRows * 24 + 14;
  const svgHeight = joined ? legendTop + sourceTop + 34 : p.height + 40;

  const loadFile = (f: File | undefined) => {
    if (!f) return;
    if (f.size > 2_000_000) { alert('That file is over 2 MB. A table of 77 districts is far smaller: is it the right file?'); return; }
    f.text().then(setText);
  };

  const svgText = () => {
    const svg = svgRef.current;
    if (!svg) return '';
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    // A file opened on its own needs a size; the page sizes it by CSS.
    clone.setAttribute('width', String(WIDTH));
    clone.setAttribute('height', String(svgHeight));
    clone.removeAttribute('class');
    return `<?xml version="1.0" encoding="UTF-8"?>\n${new XMLSerializer().serializeToString(clone)}`;
  };

  const downloadPng = () => {
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svgText()], { type: 'image/svg+xml' }));
    img.onload = () => {
      const scale = 2;
      const c = document.createElement('canvas');
      c.width = WIDTH * scale;
      c.height = svgHeight * scale;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => b && download(`${fileSafe(mapTitle)}.png`, 'image/png', b));
    };
    img.src = url;
  };

  const downloadCsv = () => {
    const lines = [['district', 'district_slug', 'province', 'name_in_your_table', valueName, 'matched_by', 'class'].map(csvCell).join(',')];
    for (const s of shapes ?? []) {
      const r = bySlug.get(s.slug);
      lines.push([s.name, s.slug, s.province, r?.given ?? '', r ? r.value : '', r ? (r.how === 'name' ? 'name' : 'close spelling') : 'no data', r ? labels[classOf(r.value, bounds)] : ''].map(csvCell).join(','));
    }
    download(`${fileSafe(mapTitle)}-matched.csv`, 'text/csv;charset=utf-8', `﻿${lines.join('\r\n')}\r\n`);
  };

  return (
    <div className="myd">
      <section className="myd-input" aria-labelledby="myd-step1">
        <h2 id="myd-step1">1. Your table</h2>
        <p className="myd-hint">
          One row per district, with a header row: a column of district names (English or Nepali, any common spelling)
          and at least one column of numbers. Paste it from a spreadsheet, or choose a CSV file.
        </p>
        <textarea
          aria-label="Your table, pasted from a spreadsheet or as CSV"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={'District,Households\nKaski,150000\nJhapa,200000\n…'}
          rows={8}
          spellCheck={false}
        />
        <div className="myd-row">
          <label className="btn btn-ghost myd-file">
            Choose a CSV file
            <input type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" onChange={(e) => loadFile(e.target.files?.[0])} />
          </label>
          <button type="button" className="btn btn-ghost" onClick={() => { setText(example.csv); setTitle(example.title); setSource(example.source); }}>
            Try it with an example
          </button>
          {text && <button type="button" className="btn btn-ghost" onClick={() => { setText(''); setTitle(''); setSource(''); }}>Clear</button>}
        </div>
        <p className="myd-private">Your table stays on your computer: it is read and drawn in your browser and never sent to OnNepal.</p>
      </section>

      {joined && (
        <section className="myd-settings" aria-labelledby="myd-step2">
          <h2 id="myd-step2">2. What to map</h2>
          <div className="myd-fields">
            <label>District names <select className="dd-select" value={nameCol} onChange={(e) => setNameCol(Number(e.target.value))}>
              {header.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
            </select></label>
            <label>Numbers <select className="dd-select" value={valueCol} onChange={(e) => setValueCol(Number(e.target.value))}>
              {header.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
            </select></label>
            <label>Classes <select className="dd-select" value={k} onChange={(e) => setK(Number(e.target.value))}>
              {[3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
            </select></label>
            <label>Split by <select className="dd-select" value={method} onChange={(e) => setMethod(e.target.value as BreakMethod)}>
              <option value="quantile">About as many districts in each</option>
              <option value="equal">Equal steps</option>
            </select></label>
            <label className="myd-wide">Title <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={valueName} maxLength={60} /></label>
            <label className="myd-wide">Source of your figures <input value={source} onChange={(e) => setSource(e.target.value)} placeholder="Who published the numbers, and when" maxLength={120} /></label>
          </div>

          <div className="myd-report" role="status">
            <p><strong>{joined.rows.length} of 77 districts</strong> matched{missing.length ? `; ${missing.length} have no figure and are drawn grey` : ''}.</p>
            {close.length > 0 && <p>Matched by a close spelling, check these: {close.map((r) => `“${r.given}” as ${r.name}`).join(', ')}.</p>}
            {joined.unmatched.length > 0 && (
              <ul>
                {joined.unmatched.map((u) => (
                  <li key={u.line}>
                    Line {u.line}, “{u.given}”: {u.reason === 'split'
                      ? 'this district was split in two in 2015; name the half (East or West)'
                      : u.suggestion ? `not a district we know. Did you mean ${u.suggestion.name}?` : 'not a district we know'}
                  </li>
                ))}
              </ul>
            )}
            {joined.totals.length > 0 && <p>Left out as a total or a province: {joined.totals.join(', ')}.</p>}
            {joined.noValue.length > 0 && <p>No number on line {joined.noValue.map((n) => n.line).join(', ')}.</p>}
            {joined.repeated.length > 0 && <p>Named twice, first row used: {joined.repeated.join(', ')}.</p>}
          </div>
        </section>
      )}

      <section className="myd-map" aria-labelledby="myd-step3">
        <h2 id="myd-step3">{joined ? '3. Your map' : 'The map'}</h2>
        {shapeError && <p className="myd-hint">The district outlines could not be loaded. Reload the page to try again.</p>}
        {shapes && (
          <svg
            ref={svgRef}
            viewBox={`0 0 ${WIDTH} ${svgHeight}`}
            role="img"
            aria-label={joined ? `${mapTitle}, by district of Nepal` : 'The 77 districts of Nepal'}
            className="myd-svg"
            fontFamily="Inter Tight, Inter, Helvetica, Arial, sans-serif"
          >
            <rect width={WIDTH} height={svgHeight} fill="#ffffff" />
            {joined && <text x={0} y={22} fontSize={22} fontWeight={600} fill="#14181c">{mapTitle}</text>}
            <g transform={`translate(0,${joined ? 40 : 0})`}>
              {shapes.map((s) => {
                const r = bySlug.get(s.slug);
                const fill = r ? colours[classOf(r.value, bounds)] : NO_DATA;
                return (
                  <path key={s.slug} d={s.d} fill={joined ? fill : '#f4f2ec'} stroke="#ffffff" strokeWidth={0.9} strokeLinejoin="round">
                    <title>{r ? `${s.name}: ${shortNumber(r.value)}` : `${s.name}${joined ? ': no figure' : ''}`}</title>
                  </path>
                );
              })}
            </g>
            {joined && (
              <g transform={`translate(0,${legendTop})`} fontSize={13} fill="#3a4148">
                {labels.map((l, i) => (
                  <g key={i} transform={`translate(${(i % 4) * 240},${Math.floor(i / 4) * 24})`}>
                    <rect width={14} height={14} rx={3} fill={colours[i]} stroke="rgba(0,0,0,0.15)" />
                    <text x={20} y={12}>{l}</text>
                  </g>
                ))}
                {missing.length > 0 && (
                  <g transform={`translate(${(labels.length % 4) * 240},${Math.floor(labels.length / 4) * 24})`}>
                    <rect width={14} height={14} rx={3} fill={NO_DATA} stroke="rgba(0,0,0,0.15)" />
                    <text x={20} y={12}>no figure</text>
                  </g>
                )}
                <text y={sourceTop} fontSize={12} fill="#5b636b">{source.trim() ? `Figures: ${source.trim()}` : 'Figures: as supplied by the map’s maker'}</text>
                <text y={sourceTop + 20} fontSize={12} fill="#5b636b">District boundaries: Open Knowledge Nepal (MIT), after the Survey Department. Map made with onnepal.com/map-your-data</text>
              </g>
            )}
          </svg>
        )}
        {joined && shapes && (
          <div className="myd-row">
            <button type="button" className="btn btn-primary" onClick={() => download(`${fileSafe(mapTitle)}.svg`, 'image/svg+xml', svgText())}>Download the map (SVG)</button>
            <button type="button" className="btn btn-ghost" onClick={downloadPng}>Download as PNG</button>
            <button type="button" className="btn btn-ghost" onClick={downloadCsv}>Download the matched table (CSV)</button>
          </div>
        )}
      </section>

      {joined && joined.rows.length > 0 && (
        <section aria-labelledby="myd-step4">
          <h2 id="myd-step4">The figures, largest first</h2>
          <table className="myd-table">
            <thead><tr><th scope="col">District</th><th scope="col">In your table</th><th scope="col" className="num">{valueName}</th></tr></thead>
            <tbody>
              {[...joined.rows].sort((a, b) => b.value - a.value).map((r) => (
                <tr key={r.slug}>
                  <td><span className="myd-swatch" style={{ background: colours[classOf(r.value, bounds)] }} aria-hidden="true" />{r.name}</td>
                  <td>{r.given}{r.how === 'close' ? ' (close spelling)' : ''}</td>
                  <td className="num">{shortNumber(r.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}

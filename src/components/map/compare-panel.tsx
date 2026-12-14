'use client';

import { useEffect, useState } from 'react';
import type { FilterSpecification, Map as MlMap } from 'maplibre-gl';
import { districtSlug } from '@/lib/districts/rules';
import type { CompareRow } from '@/lib/districts/compare';
import { locate } from '@/lib/coords';
import { loadLevels } from './level-index';

/** The two districts' colours on the map and in the table's headings. */
export const COMPARE_COLOURS = { a: '#0e7490', b: '#b45309' } as const;
const NONE = '\u0000'; // matches no district

/** The outlines of the two districts, added once to a map (on the districts tiles the overlays already carry). */
export function addCompareLayers(map: MlMap) {
  if (map.getLayer('cmp-fill-a') || !map.getSource('overlays')) return;
  for (const side of ['a', 'b'] as const) {
    const colour = COMPARE_COLOURS[side];
    const filter = ['==', ['get', 'name'], NONE] as FilterSpecification;
    map.addLayer({ id: `cmp-fill-${side}`, type: 'fill', source: 'overlays', 'source-layer': 'districts', filter, paint: { 'fill-color': colour, 'fill-opacity': 0.12 } });
    map.addLayer({ id: `cmp-line-${side}`, type: 'line', source: 'overlays', 'source-layer': 'districts', filter, layout: { 'line-join': 'round' }, paint: { 'line-color': colour, 'line-width': 3 } });
  }
}

/** Outlines the districts picked (a name as the boundary files spell it), or none. */
export function drawCompare(map: MlMap, a: string | null, b: string | null) {
  for (const [side, name] of [['a', a], ['b', b]] as const) {
    const filter = ['==', ['get', 'name'], name ?? NONE] as FilterSpecification;
    if (map.getLayer(`cmp-fill-${side}`)) map.setFilter(`cmp-fill-${side}`, filter);
    if (map.getLayer(`cmp-line-${side}`)) map.setFilter(`cmp-line-${side}`, filter);
  }
}

/** The district a spot is in, as the boundary files spell it; null outside Nepal (or if the outlines cannot be read). */
export async function districtAt(lng: number, lat: number): Promise<string | null> {
  const { index, nation } = await loadLevels();
  const p = locate(lng, lat, index, nation);
  return p.kind === 'in' || p.kind === 'gap' || p.kind === 'hole' ? p.level.district : null;
}

interface Answer { a: { slug: string; name: string }; b: { slug: string; name: string }; rows: CompareRow[]; note: string }

const Swatch = ({ colour }: { colour: string }) => (
  <span aria-hidden="true" style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: colour, marginRight: 6, verticalAlign: '0' }} />
);

export function ComparePanel({ a, b, onSwap, onClear, onDone }: {
  a: string | null;
  b: string | null;
  onSwap: () => void;
  onClear: () => void;
  onDone: () => void;
}) {
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [state, setState] = useState<'idle' | 'working' | 'failed'>('idle');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setAnswer(null);
    if (!a || !b) { setState('idle'); return; }
    let live = true;
    setState('working');
    fetch(`/api/districts/compare?a=${encodeURIComponent(districtSlug(a))}&b=${encodeURIComponent(districtSlug(b))}`)
      .then((r) => (r.ok ? r.json() as Promise<Answer> : Promise.reject(new Error(String(r.status)))))
      .then((j) => { if (live) { setAnswer(j); setState('idle'); } })
      .catch(() => { if (live) setState('failed'); });
    return () => { live = false; };
  }, [a, b, attempt]);

  const groups = answer ? [...new Set(answer.rows.map((r) => r.group))] : [];

  return (
    <>
      <div className="nmap-dock-head">
        <strong>Compare districts</strong>
        <span style={{ display: 'flex', gap: 12 }}>
          <button type="button" className="nmap-link" disabled={!a || !b} onClick={onSwap}>Swap</button>
          <button type="button" className="nmap-link" disabled={!a && !b} onClick={onClear}>Clear</button>
          <button type="button" className="nmap-link" onClick={onDone}>Done</button>
        </span>
      </div>
      <p className="nmap-hint" aria-live="polite">
        {!a ? 'Click a district on the map.'
          : !b ? <><Swatch colour={COMPARE_COLOURS.a} />{a}. Now click a second district.</>
          : 'Click another district to put it in place of the older of the two.'}
      </p>
      {state === 'working' && <p className="nmap-hint">Loading…</p>}
      {state === 'failed' && <p className="nmap-hint">Could not load the figures just now. <button type="button" className="nmap-link" onClick={() => setAttempt((n) => n + 1)}>Try again</button></p>}
      {answer && (
        <>
          <table className="nmap-cmp-table">
            <caption className="sr-only">{answer.a.name} and {answer.b.name}, side by side</caption>
            <thead>
              <tr>
                <td />
                <th scope="col"><Swatch colour={COMPARE_COLOURS.a} />{answer.a.name}</th>
                <th scope="col"><Swatch colour={COMPARE_COLOURS.b} />{answer.b.name}</th>
              </tr>
            </thead>
            {groups.map((g) => (
              <tbody key={g}>
                <tr className="nmap-cmp-group"><th scope="rowgroup" colSpan={3}>{g}</th></tr>
                {answer.rows.filter((r) => r.group === g).map((r) => (
                  <tr key={r.label}>
                    <th scope="row">{r.label}</th>
                    <td>{r.a}</td>
                    <td>{r.b}</td>
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
          <p className="nmap-hint nmap-rings-note">{answer.note} Population: UNFPA (CC BY 3.0 IGO). Mapped places: © OpenStreetMap contributors.</p>
          <p className="nmap-hint">
            <a className="nmap-link" href={`/districts/compare?a=${answer.a.slug}&b=${answer.b.slug}`}>Open as a page</a>
            {' · '}
            <a className="nmap-link" href={`/district/${answer.a.slug}`}>{answer.a.name}</a>
            {' · '}
            <a className="nmap-link" href={`/district/${answer.b.slug}`}>{answer.b.name}</a>
          </p>
        </>
      )}
    </>
  );
}

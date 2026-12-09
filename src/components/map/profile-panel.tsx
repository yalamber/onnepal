'use client';

import { useEffect, useMemo, useState } from 'react';
import { densify, profileStats, sampleElevations } from '@/lib/map/elevation';
import { fetchDemRaster } from '@/lib/map/dem-raster';
import { formatDistance, lineLengthMeters, type LngLat } from '@/lib/map/geo';

const W = 600;
const H = 120;
const PAD = { l: 38, r: 6, t: 8, b: 16 };

interface Sample { pt: LngLat; dist: number; elev: number }

/** DEM zoom by route length: detail for day walks, fewer tiles for long treks. */
function demZoom(meters: number): number {
  if (meters > 300_000) return 10;
  if (meters > 80_000) return 11;
  return 12;
}

export function ProfilePanel({ points, onHover }: { points: LngLat[]; onHover: (pt: LngLat | null) => void }) {
  const [samples, setSamples] = useState<Sample[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const total = useMemo(() => lineLengthMeters(points), [points]);

  useEffect(() => {
    let stale = false;
    setSamples(null);
    setFailed(false);
    setHover(null);
    const line = densify(points);
    sampleElevations(line.map((s) => s.pt), fetchDemRaster, demZoom(total))
      .then((elev) => {
        if (stale) return;
        if (elev.every(Number.isNaN)) setFailed(true);
        else setSamples(line.map((s, i) => ({ ...s, elev: elev[i] })));
      })
      .catch(() => !stale && setFailed(true));
    return () => {
      stale = true;
    };
  }, [points, total]);

  useEffect(() => () => onHover(null), [onHover]);

  if (failed) return <p className="nmap-hint">Elevation data couldn’t be loaded for this route right now.</p>;
  if (!samples) return <p className="nmap-hint">Reading elevations…</p>;

  const stats = profileStats(samples.map((s) => s.elev));
  const span = Math.max(stats.max - stats.min, 20);
  const x = (d: number) => PAD.l + (total === 0 ? 0 : d / total) * (W - PAD.l - PAD.r);
  const y = (e: number) => PAD.t + (1 - (e - stats.min) / span) * (H - PAD.t - PAD.b);
  const valid = samples.filter((s) => !Number.isNaN(s.elev));
  const line = valid.map((s, i) => `${i === 0 ? 'M' : 'L'}${x(s.dist).toFixed(1)},${y(s.elev).toFixed(1)}`).join('');
  const area = `${line}L${x(valid[valid.length - 1].dist).toFixed(1)},${H - PAD.b}L${x(valid[0].dist).toFixed(1)},${H - PAD.b}Z`;
  const gaps = samples.length - valid.length;
  const at = hover != null ? valid[hover] : null;

  const move = (clientX: number, target: SVGSVGElement) => {
    const box = target.getBoundingClientRect();
    const d = ((((clientX - box.left) / box.width) * W - PAD.l) / (W - PAD.l - PAD.r)) * total;
    let best = 0;
    for (let i = 1; i < valid.length; i++) if (Math.abs(valid[i].dist - d) < Math.abs(valid[best].dist - d)) best = i;
    setHover(best);
    onHover(valid[best].pt);
  };

  return (
    <div>
      <div className="nmap-stats">
        <span>Distance <strong>{formatDistance(total)}</strong></span>
        <span>Climb <strong>{stats.ascent.toLocaleString('en-US')} m</strong></span>
        <span>Descent <strong>{stats.descent.toLocaleString('en-US')} m</strong></span>
        <span>Low <strong>{Math.round(stats.min).toLocaleString('en-US')} m</strong></span>
        <span>High <strong>{Math.round(stats.max).toLocaleString('en-US')} m</strong></span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: '100%', height: 'auto', marginTop: 6, touchAction: 'none', cursor: 'crosshair' }}
        role="img"
        aria-label={`Elevation profile: ${formatDistance(total)}, climbing ${stats.ascent} metres and descending ${stats.descent} metres, between ${Math.round(stats.min)} and ${Math.round(stats.max)} metres.`}
        onPointerMove={(e) => move(e.clientX, e.currentTarget)}
        onPointerDown={(e) => move(e.clientX, e.currentTarget)}
        onPointerLeave={() => { setHover(null); onHover(null); }}
      >
        <path d={area} fill="var(--accent)" fillOpacity="0.16" />
        <path d={line} fill="none" stroke="var(--accent)" strokeWidth="1.8" strokeLinejoin="round" />
        <text x={PAD.l - 4} y={y(stats.max) + 4} textAnchor="end" fontSize="10" fill="var(--ink-500)">{Math.round(stats.max)}</text>
        <text x={PAD.l - 4} y={y(stats.min)} textAnchor="end" fontSize="10" fill="var(--ink-500)">{Math.round(stats.min)}</text>
        <text x={PAD.l} y={H - 3} fontSize="10" fill="var(--ink-500)">0</text>
        <text x={W - PAD.r} y={H - 3} textAnchor="end" fontSize="10" fill="var(--ink-500)">{formatDistance(total)}</text>
        {at && (
          <g>
            <line x1={x(at.dist)} x2={x(at.dist)} y1={PAD.t} y2={H - PAD.b} stroke="var(--ink-900)" strokeWidth="1" />
            <circle cx={x(at.dist)} cy={y(at.elev)} r="3.5" fill="var(--ink-900)" />
          </g>
        )}
      </svg>
      <p className="nmap-hint" aria-live="polite">
        {at
          ? `${Math.round(at.elev).toLocaleString('en-US')} m at ${formatDistance(at.dist)}`
          : gaps > 0
            ? 'Some stretches have no elevation data; totals skip them.'
            : 'Hover or drag along the profile to find a spot on the map. Heights are from a ~30 m terrain model.'}
      </p>
    </div>
  );
}

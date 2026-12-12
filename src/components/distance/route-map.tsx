'use client';

import { useEffect, useState } from 'react';
import NepalMapLoader from '@/components/map/nepal-map-loader';
import { decodePolyline } from '@/lib/map/hash';
import type { LngLat } from '@/lib/map/geo';

/** The road between two towns on a view-only map. */
export function RouteMap({ file }: { file: string }) {
  const [line, setLine] = useState<LngLat[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(file)
      .then((r) => (r.ok ? (r.json() as Promise<{ line: string }>) : Promise.reject(new Error(String(r.status)))))
      .then((g) => {
        const pts = decodePolyline(g.line);
        if (pts.length < 2) throw new Error('empty line');
        if (!cancelled) setLine(pts);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [file]);

  if (failed) return <p className="dist-note">The map couldn’t load. The distance above does not depend on it.</p>;
  if (!line) {
    return (
      <>
        <div className="nmap-placeholder nmap-embed" role="status">Loading the map…</div>
        <noscript><p className="dist-note">The map needs JavaScript. The rest of this page works without it.</p></noscript>
      </>
    );
  }
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const [x, y] of line) { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); }
  const padX = Math.max(0.03, (e - w) * 0.08);
  const padY = Math.max(0.03, (n - s) * 0.12);
  return <NepalMapLoader embed={{ sections: [line], bbox: [w - padX, s - padY, e + padX, n + padY], base: 'streets' }} />;
}

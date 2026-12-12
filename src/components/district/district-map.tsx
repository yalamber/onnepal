'use client';

import { useEffect, useState } from 'react';
import NepalMapLoader from '@/components/map/nepal-map-loader';
import { decodePolyline } from '@/lib/map/hash';
import type { LngLat } from '@/lib/map/geo';

/**
 * A view-only map framed on a district, its edge drawn as a line, with
 * local levels, health facilities and peaks. Not the treks: their lines are
 * drawn the same colour as the edge. The edge is a small static
 * file; if it cannot be read the map still shows, without the line.
 */
export function DistrictMap({ slug, bbox, kind = 'districts' }: {
  slug: string;
  bbox: [number, number, number, number];
  /** Whose outline: a district's, or a province's (drawn with its districts). */
  kind?: 'districts' | 'provinces';
}) {
  // null until the outline has been tried: the map takes its lines once, when it starts.
  const [sections, setSections] = useState<LngLat[][] | null>(null);
  useEffect(() => {
    let live = true;
    // Eight seconds at most: a stalled request must not leave the page without its map.
    fetch(`/map-assets/${kind}/${slug}.json`, { signal: AbortSignal.timeout(8000) })
      .then((r) => (r.ok ? (r.json() as Promise<{ sections: string[] }>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => { if (live) setSections(d.sections.map((s) => decodePolyline(s)).filter((s) => s.length >= 3)); })
      .catch(() => { if (live) setSections([]); });
    return () => { live = false; };
  }, [slug, kind]);

  return (
    <>
      {sections == null
        ? <div className="nmap-placeholder nmap-embed" role="status">Loading the map…</div>
        : <NepalMapLoader embed={{ sections, bbox, base: 'streets', overlays: kind === 'provinces' ? ['districts', 'peaks'] : ['locallevels', 'health', 'peaks'] }} />}
      <noscript><p className="city-note">The map needs JavaScript. The rest of this page works without it.</p></noscript>
    </>
  );
}

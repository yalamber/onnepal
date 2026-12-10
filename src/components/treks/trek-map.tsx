'use client';

import { useEffect, useState } from 'react';
import NepalMapLoader from '@/components/map/nepal-map-loader';
import { decodePolyline } from '@/lib/map/hash';
import type { LngLat } from '@/lib/map/geo';
import type { TrekGeometry } from '@/lib/treks/types';

/** The trek's mapped sections on a view-only map. */
export function TrekMap({ slug, bbox }: { slug: string; bbox: [number, number, number, number] }) {
  const [sections, setSections] = useState<LngLat[][] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/map-assets/treks/${slug}.json`)
      .then((r) => (r.ok ? (r.json() as Promise<TrekGeometry>) : Promise.reject(new Error(String(r.status)))))
      .then((g) => {
        if (!cancelled) setSections(g.sections.map((s) => decodePolyline(s)).filter((s) => s.length >= 2));
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (failed) return <p className="trek-note">The map couldn’t load. The downloads above still work.</p>;
  if (!sections) {
    return (
      <>
        <div className="nmap-placeholder nmap-embed" role="status">Loading the map…</div>
        <noscript><p className="trek-note">The map needs JavaScript. Everything else on this page, including the downloads, works without it.</p></noscript>
      </>
    );
  }
  return <NepalMapLoader embed={{ sections, bbox }} />;
}

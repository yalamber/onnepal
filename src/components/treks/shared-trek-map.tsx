'use client';

import { useMemo } from 'react';
import NepalMapLoader from '@/components/map/nepal-map-loader';
import { decodePolyline } from '@/lib/map/hash';

/** A member-shared trek on a view-only map. */
export function SharedTrekMap({ geometry, bbox }: { geometry: string; bbox: [number, number, number, number] }) {
  const points = useMemo(() => decodePolyline(geometry), [geometry]);
  if (points.length < 2) return null;
  return (
    <>
      <NepalMapLoader embed={{ sections: [points], bbox }} />
      <noscript><p className="trek-note">The map needs JavaScript. Everything else on this page, including the downloads, works without it.</p></noscript>
    </>
  );
}

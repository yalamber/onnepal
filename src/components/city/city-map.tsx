'use client';

import NepalMapLoader from '@/components/map/nepal-map-loader';

/** A view-only map centred on a city: boundaries, places to see, clinics, treks and peaks; click a feature for details. */
export function CityMap({ lat, lon }: { lat: number; lon: number }) {
  const dLat = 0.075;
  const dLon = 0.1;
  return (
    <>
      <NepalMapLoader
        embed={{ sections: [], bbox: [lon - dLon, lat - dLat, lon + dLon, lat + dLat], base: 'streets', overlays: ['locallevels', 'health', 'treks', 'peaks', 'sights'] }}
      />
      <noscript><p className="city-note">The map needs JavaScript. The rest of this page works without it.</p></noscript>
    </>
  );
}

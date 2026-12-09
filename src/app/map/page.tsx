import type { Metadata } from 'next';
import Link from 'next/link';
import NepalMapLoader from '@/components/map/nepal-map-loader';

export const metadata: Metadata = {
  title: 'Map of Nepal — Trekking Routes, Peaks, Boundaries & Live Data',
  description:
    'An open-source interactive map of Nepal: provinces, districts and all 753 local levels, trekking routes, peaks, health facilities, live earthquakes, fires and air quality. Measure distances, draw routes with elevation profiles, import and export GPX/KML.',
  alternates: { canonical: 'https://onnepal.com/map' },
};

export default function MapPage() {
  return (
    <main className="nmap-page" aria-label="Map of Nepal">
      <h1 className="sr-only">Map of Nepal</h1>
      <NepalMapLoader />
      <noscript>
        <p className="page-shell py-10">The map needs JavaScript. The same data is available as tables under <Link href="/data">Data</Link>.</p>
      </noscript>
    </main>
  );
}

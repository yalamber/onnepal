/// <reference types="vite/client" />
'use client';

import type { OverlayKey } from '@/lib/map/hash';
import { lazy, Suspense, useEffect, useState } from 'react';
import type { MapEmbed } from './nepal-map';
import type { Spotlight } from '@/lib/map/spotlight-cycle';

// The map (MapLibre, styles, tools) is a large chunk that only this page
// needs: load it on demand so it never ships with the rest of the site.
// The import is compiled out of the server build (import.meta.env.SSR is a
// build-time constant): MapLibre is browser-only, and pulling it into the
// worker bundle makes the Cloudflare upload fail.
const NepalMap = import.meta.env.SSR ? null : lazy(() => import('./nepal-map'));

const placeholder = (
  <div className="nmap-placeholder" role="status">Loading the map…</div>
);

export default function NepalMapLoader({ embed, spotlights, offerLayers }: { embed?: MapEmbed; spotlights?: Spotlight[]; offerLayers?: readonly OverlayKey[] } = {}) {
  // Render the map only in the browser: it needs WebGL and window.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const waiting = embed ? <div className="nmap-placeholder nmap-embed" role="status">Loading the map…</div> : placeholder;
  if (!mounted || !NepalMap) return waiting;
  return <Suspense fallback={waiting}><NepalMap embed={embed} spotlights={spotlights} offerLayers={offerLayers} /></Suspense>;
}

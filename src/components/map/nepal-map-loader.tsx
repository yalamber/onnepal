/// <reference types="vite/client" />
'use client';

import { lazy, Suspense, useEffect, useState } from 'react';

// The map (MapLibre, styles, tools) is a large chunk that only this page
// needs: load it on demand so it never ships with the rest of the site.
// The import is compiled out of the server build (import.meta.env.SSR is a
// build-time constant): MapLibre is browser-only, and pulling it into the
// worker bundle makes the Cloudflare upload fail.
const NepalMap = import.meta.env.SSR ? null : lazy(() => import('./nepal-map'));

const placeholder = (
  <div
    role="status"
    style={{ height: 'calc(100dvh - 65px)', minHeight: 320, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ink-500)', fontSize: 14, background: 'var(--paper-2)' }}
  >
    Loading the map…
  </div>
);

export default function NepalMapLoader() {
  // Render the map only in the browser: it needs WebGL and window.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted || !NepalMap) return placeholder;
  return <Suspense fallback={placeholder}><NepalMap /></Suspense>;
}

'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { ADSENSE_CLIENT, adsAllowed } from '@/lib/ads';

/** Loads Google AdSense's script once, on the first page that may carry ads (`adsAllowed`). */
export function AdsScript() {
  // Read only to run again after a move to another page.
  const path = usePathname();
  useEffect(() => {
    // The address itself, not `path`: vinext's usePathname gives "/" on the first render of any page.
    const loaded = document.getElementById('adsbygoogle-js');
    if (!adsAllowed(window.location.pathname, window.location.hash)) {
      // A script cannot be unloaded: arriving here in-app with it running, load the page afresh without it.
      if (loaded) window.location.reload();
      return;
    }
    if (loaded) return;
    const s = document.createElement('script');
    s.id = 'adsbygoogle-js';
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`;
    document.head.appendChild(s);
  }, [path]);
  return null;
}

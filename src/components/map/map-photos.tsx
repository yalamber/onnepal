'use client';

import { useEffect, useRef, useState } from 'react';
import type { Map as MlMap, Marker } from 'maplibre-gl';
import type { MapPhoto } from '@/lib/photos/map-photos';
import { tileCredit } from '@/lib/photos/gallery';
import { declutter } from '@/lib/map/place-card';
import { PhotoViewer } from '@/components/photos/photo-viewer';
import '@/components/photos/photos.css';

/** Pins nearer than this to one already shown wait until the visitor zooms in. */
const GAP = 58;

/**
 * The photos as small pictures on the map, each at its trek or town.
 * Pressing one opens it large with its caption and full credit. Pins that
 * would sit on top of each other are held back until the map is zoomed in.
 */
export function MapPhotos({ map, ml, notify }: {
  map: MlMap;
  ml: typeof import('maplibre-gl');
  notify: (message: string) => void;
}) {
  const [pins, setPins] = useState<MapPhoto[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const notifyRef = useRef(notify);
  notifyRef.current = notify;

  useEffect(() => {
    let live = true;
    // Never cached: members' photos are among them, and one taken down must be gone at once.
    fetch('/api/map/photos', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => { if (live) setPins((d as { photos: MapPhoto[] }).photos ?? []); })
      .catch(() => { if (live) notifyRef.current('The photos could not be loaded just now.'); });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (pins.length === 0) return;
    const markers: Marker[] = pins.map((p, i) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'nmap-photo';
      el.setAttribute('aria-label', `Photo: ${p.item.caption}${p.item.placeName ? `, ${p.item.placeName}` : ''}. ${tileCredit(p.item)}. Open it.`);
      el.title = `${p.item.placeName ?? p.item.caption} (photo: ${tileCredit(p.item)})`;
      const img = document.createElement('img');
      // A pin copy that is missing falls back to the photo's ordinary small copy, once.
      img.addEventListener('error', () => { if (img.src !== p.item.small) img.src = p.item.small; }, { once: true });
      img.src = p.thumb;
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.width = 44;
      img.height = 44;
      el.appendChild(img);
      el.addEventListener('click', (e) => { e.stopPropagation(); setOpen(i); });
      return new ml.Marker({ element: el }).setLngLat([p.lon, p.lat]).addTo(map);
    });
    // Show the pins that have room; the rest wait for a closer look.
    const layout = () => {
      const keep = declutter(pins.map((p) => { const q = map.project([p.lon, p.lat]); return [q.x, q.y]; }), GAP);
      markers.forEach((m, i) => { m.getElement().hidden = !keep[i]; });
    };
    layout();
    map.on('moveend', layout);
    return () => { map.off('moveend', layout); markers.forEach((m) => m.remove()); };
  }, [map, ml, pins]);

  return <PhotoViewer items={pins.map((p) => p.item)} index={open} onStep={setOpen} onClose={() => setOpen(null)} />;
}

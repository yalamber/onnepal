'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { Map as MlMap, Marker } from 'maplibre-gl';
import type { MapPhoto } from '@/lib/photos/map-photos';
import { groupAt, tileCredit } from '@/lib/photos/gallery';
import { declutter } from '@/lib/map/place-card';
import { PhotoViewer } from '@/components/photos/photo-viewer';
import '@/components/photos/photos.css';

/** Pins nearer than this to one already shown wait until the visitor zooms in. */
const GAP = 58;

/**
 * The photos as small pictures on the map, each at its trek or town.
 * Pressing one opens it large with its caption and full credit (a pin is
 * too small to carry the credit itself: it is in the pin's label, and the
 * viewer shows it in full). Photos of the same place share one pin with a
 * count. Pins that would sit on top of each other are held back until the
 * map is zoomed in.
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

  // One pin per place: a town's page photo and its members' photos share a spot, and
  // would otherwise sit exactly on top of each other at every zoom.
  const places = useMemo(() => groupAt(pins), [pins]);
  const ordered = useMemo(() => places.flat(), [places]);

  useEffect(() => {
    if (places.length === 0) return;
    let first = 0;
    const markers: Marker[] = places.map((group) => {
      const p = group[0];
      const start = first;
      first += group.length;
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'nmap-photo';
      const where = p.item.placeName ?? p.item.caption;
      el.setAttribute('aria-label', group.length > 1
        ? `${group.length} photos: ${where}. Open them.`
        : `Photo: ${p.item.caption}${p.item.placeName ? `, ${p.item.placeName}` : ''}. ${tileCredit(p.item)}. Open it.`);
      el.title = group.length > 1 ? `${where}: ${group.length} photos` : `${where} (photo: ${tileCredit(p.item)})`;
      const img = document.createElement('img');
      img.alt = '';
      img.width = 44;
      img.height = 44;
      // Before the address: a pin still waiting for a closer zoom does not fetch its picture.
      img.loading = 'lazy';
      img.decoding = 'async';
      // A pin copy that is missing falls back to the photo's ordinary small copy, once.
      img.addEventListener('error', () => { if (img.src !== p.item.small) img.src = p.item.small; }, { once: true });
      img.src = p.thumb;
      el.appendChild(img);
      if (group.length > 1) {
        const count = document.createElement('span');
        count.className = 'nmap-photo-count';
        count.setAttribute('aria-hidden', 'true');
        count.textContent = String(group.length);
        el.appendChild(count);
      }
      el.addEventListener('click', (e) => { e.stopPropagation(); setOpen(start); });
      return new ml.Marker({ element: el }).setLngLat([p.lon, p.lat]).addTo(map);
    });
    // Show the pins that have room; the rest wait for a closer look.
    const layout = () => {
      const keep = declutter(places.map(([p]) => { const q = map.project([p.lon, p.lat]); return [q.x, q.y]; }), GAP);
      markers.forEach((m, i) => { m.getElement().hidden = !keep[i]; });
    };
    layout();
    map.on('moveend', layout);
    return () => { map.off('moveend', layout); markers.forEach((m) => m.remove()); };
  }, [map, ml, places]);

  return <PhotoViewer items={ordered.map((p) => p.item)} index={open} onStep={setOpen} onClose={() => setOpen(null)} />;
}

/**
 * The photos as pins for the map: each trek's photo at the middle of its
 * route, each Nepal town's at the town. Cities abroad are outside the map.
 * Server only: it reads the trek and city tables.
 */
import { trekBySlug } from '@/lib/treks';
import { cityCoords } from '@/lib/nepal-cities';
import type { GalleryItem } from './gallery';

export interface MapPhoto { lat: number; lon: number; item: GalleryItem }

export function mapPhotos(items: GalleryItem[]): MapPhoto[] {
  const out: MapPhoto[] = [];
  for (const item of items) {
    if (!item.place || item.group === 'abroad') continue;
    const [kind, slug] = item.place.split(':');
    if (kind === 'trek') {
      const t = trekBySlug(slug);
      if (t) out.push({ lon: t.mid[0], lat: t.mid[1], item });
    } else {
      const at = cityCoords(slug);
      if (at) out.push({ lon: at.lon, lat: at.lat, item });
    }
  }
  return out;
}

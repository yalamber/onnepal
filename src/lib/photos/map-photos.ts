/**
 * The photos as pins for the map: each trek's photo at the middle of its
 * route, each Nepal town's at the town. Cities abroad are outside the map.
 * Server only: it reads the trek and city tables.
 */
import { trekBySlug } from '@/lib/treks';
import { cityCoords } from '@/lib/nepal-cities';
import type { GalleryItem } from './gallery';

export interface MapPhoto {
  lat: number;
  lon: number;
  /** A small square copy for the pin: 240 px for a page photo, the 800 px copy for a member's. */
  thumb: string;
  item: GalleryItem;
}

const thumbOf = (item: GalleryItem) => (item.from === 'commons' ? item.small.replace(/-800\.jpg$/, '-240.jpg') : item.small);

export function mapPhotos(items: GalleryItem[]): MapPhoto[] {
  const out: MapPhoto[] = [];
  for (const item of items) {
    if (!item.place || item.group === 'abroad') continue;
    const [kind, slug] = item.place.split(':');
    if (kind === 'trek') {
      const t = trekBySlug(slug);
      if (t) out.push({ lon: t.mid[0], lat: t.mid[1], thumb: thumbOf(item), item });
    } else {
      const at = cityCoords(slug);
      if (at) out.push({ lon: at.lon, lat: at.lat, thumb: thumbOf(item), item });
    }
  }
  return out;
}

import { haversineMeters } from '@/lib/map/geo';
import { TREKS, type TrekEntry } from './index';

/**
 * Treks whose mapped area comes within `km` of a point, nearest first.
 * Distance is to the nearest edge of the trek's bounding box, so it is a
 * "reaches about this close" figure, not a walking distance.
 */
export function treksNear(lat: number, lon: number, km: number, limit = 8): Array<{ trek: TrekEntry; km: number }> {
  const out: Array<{ trek: TrekEntry; km: number }> = [];
  for (const trek of TREKS) {
    const [w, s, e, n] = trek.bbox;
    const nearest: [number, number] = [Math.min(e, Math.max(w, lon)), Math.min(n, Math.max(s, lat))];
    const d = haversineMeters([lon, lat], nearest) / 1000;
    if (d <= km) out.push({ trek, km: Math.round(d) });
  }
  return out.sort((a, b) => a.km - b.km || b.trek.lengthKm - a.trek.lengthKm).slice(0, limit);
}

/**
 * "Rings": circles at set distances around a spot, and how many hospitals and everyday places lie inside
 * each, from the index of nearby places (`nearby.ts`, the one the clicked-spot card reads). Pure and tested.
 *
 * Distances are straight lines, not by road or path: the panel says so. The index only vouches for places
 * within NEARBY_REACH_KM of a spot, so no ring may be wider. Places are as mapped in OpenStreetMap: a count
 * is what volunteers have added, not a register, and a count of nothing is "none mapped", never "0".
 */
import type { LngLat } from './geo';
import { NEARBY_REACH_KM, type NearbyFeature } from './nearby';
import { away, far } from './place-card';

/** The sets of rings offered, in km; the middle one is the default. */
export const RING_SETS: number[][] = [[1, 2, 5], [5, 10, 20], [10, 20, 40]];
export const DEFAULT_RINGS = RING_SETS[1];

/** The kinds counted, in the order shown, with their names one and many. */
export const RING_KINDS: Array<{ kind: string; one: string; many: string }> = [
  { kind: 'hospital', one: 'Hospital', many: 'Hospitals' },
  { kind: 'pharmacy', one: 'Pharmacy', many: 'Pharmacies' },
  { kind: 'fuel', one: 'Petrol pump', many: 'Petrol pumps' },
  { kind: 'bank', one: 'Bank', many: 'Banks' },
  { kind: 'atm', one: 'Cash machine', many: 'Cash machines' },
  { kind: 'police', one: 'Police', many: 'Police' },
];

export const RINGS_NOTE = 'Straight-line distances, not by road or path. Places inside Nepal only, as mapped in OpenStreetMap: not a complete list, and a place nobody has mapped is not counted, nor anything across the border. Hospitals are only those named as hospitals.';

/** Radii that the index can vouch for, smallest first, without repeats. */
export function usableRadii(radii: number[]): number[] {
  return [...new Set(radii.filter((r) => Number.isFinite(r) && r > 0 && r <= NEARBY_REACH_KM))].sort((a, b) => a - b);
}

/** A circle on the ground as a closed ring of points (the destination-point formula on a sphere). */
export function circleRing(center: LngLat, km: number, steps = 96): LngLat[] {
  const rad = Math.PI / 180;
  const d = km / 6371;
  const [lng0, lat0] = center;
  const φ1 = lat0 * rad, λ1 = lng0 * rad;
  const ring: LngLat[] = [];
  for (let i = 0; i < steps; i++) {
    const θ = (i / steps) * 2 * Math.PI;
    const φ2 = Math.asin(Math.sin(φ1) * Math.cos(d) + Math.cos(φ1) * Math.sin(d) * Math.cos(θ));
    const λ2 = λ1 + Math.atan2(Math.sin(θ) * Math.sin(d) * Math.cos(φ1), Math.cos(d) - Math.sin(φ1) * Math.sin(φ2));
    ring.push([Math.round((λ2 / rad) * 1e6) / 1e6, Math.round((φ2 / rad) * 1e6) / 1e6]);
  }
  ring.push(ring[0]);
  return ring;
}

export interface KindRings {
  kind: string;
  one: string;
  many: string;
  /** How many lie within each radius (each count includes the smaller rings'). */
  within: number[];
  /** The nearest within the index's reach (NEARBY_REACH_KM), which can lie beyond the widest ring. */
  nearest: { name: string | null; km: number; way: string } | null;
}

/** For each kind, how many places lie within each radius of the centre, and the nearest. */
export function ringCounts(center: { lat: number; lng: number }, radii: number[], features: NearbyFeature[]): KindRings[] {
  const rs = usableRadii(radii);
  const widest = rs[rs.length - 1] ?? 0;
  return RING_KINDS.map(({ kind, one, many }) => {
    const within = rs.map(() => 0);
    let nearest: KindRings['nearest'] = null;
    for (const f of features) {
      if (f.kind !== kind) continue;
      const d = away(center, f);
      if (d.km > NEARBY_REACH_KM) continue;
      if (d.km <= widest) rs.forEach((r, i) => { if (d.km <= r) within[i]++; });
      if (!nearest || d.km < nearest.km) nearest = { name: f.name, ...d };
    }
    return { kind, one, many, within, nearest };
  });
}

/** A count as shown: "none mapped" for nothing. */
export const countText = (n: number) => (n > 0 ? n.toLocaleString('en-US') : 'none mapped');

/** "Kanti Children's Hospital, 2.3 km NE", or "2.3 km NE" for a place with no name. */
export function nearestText(n: KindRings['nearest']): string {
  if (!n) return `none within ${NEARBY_REACH_KM} km`;
  return `${n.name ? `${n.name}, ` : ''}${far(n.km)} ${n.way}`;
}

/** The radii as labels for the map ("5 km"). */
export const ringLabel = (km: number) => `${km} km`;

/** Rows for the CSV download: a few lines saying what it is, a blank line, then the table. */
export function ringsCsvRows(center: { lat: number; lng: number }, radii: number[], counts: KindRings[], isoDate: string, place: string | null): Array<Array<string | number>> {
  const rs = usableRadii(radii);
  return [
    ['about', `Places within set distances of ${center.lat.toFixed(5)}, ${center.lng.toFixed(5)}${place ? ` (${place})` : ''}, from onnepal.com/map on ${isoDate}.`],
    ['note', RINGS_NOTE],
    ['source', 'OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright)'],
    [],
    ['kind', ...rs.map((r) => `within_${r}_km`), `nearest_name (within ${NEARBY_REACH_KM} km)`, 'nearest_km'],
    ...counts.map((c) => [c.many, ...c.within, c.nearest?.name ?? '', c.nearest ? Math.round(c.nearest.km * 100) / 100 : '']),
  ];
}

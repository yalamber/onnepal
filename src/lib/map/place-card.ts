/**
 * What the map says about a spot when it is clicked (and no marker was
 * hit): the local level it is in, the nearest town, its height and
 * coordinates. The forecast is added by the map once it arrives. Also the
 * list of one-tap layer buttons. Pure and tested.
 */
import type { OverlayKey } from './hash';
import type { PopupContent } from './overlays';
import { pointInNepal } from '@/lib/open-data-extra';
import { NEARBY_REACH_KM, type NearbyFeature } from './nearby';
import { districtSlug } from '@/lib/districts/rules';

export type { NearbyFeature };
/** Said under the "nearest" rows: where they come from and what they are not. */
export const NEAREST_NOTE = 'Nearest places mapped in OpenStreetMap, in a straight line. Not a complete list.';

type Admin = { name?: unknown; type?: unknown; district?: unknown; province?: unknown } | null | undefined;
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** A town further than this is not "near" the spot in any useful sense. */
const NEAR_KM = 150;

export function placeCardContent({ lat, lng, admin, district: districtUnder, near }: {
  lat: number;
  lng: number;
  /** The local level under the spot, when its tiles are loaded and it is in one. */
  admin: Admin;
  /** The district under the spot: known further out than local levels, and inside national parks. */
  district?: { name?: unknown; province?: unknown } | null;
  near: { slug: string; name: string; km: number } | null;
}): PopupContent {
  const name = str(admin?.name);
  const type = str(admin?.type);
  const district = str(admin?.district) ?? str(districtUnder?.name);
  const province = str(admin?.province) ?? str(districtUnder?.province);
  const inNepal = !!name || !!district || pointInNepal(lng, lat);
  const rows: [string, string][] = [];
  // A Nepali town is not "near" a spot in another country.
  const town = inNepal && near && near.km <= NEAR_KM ? near : null;
  if (town) rows.push(['Nearest town', town.km < 1 ? town.name : `${town.name}, ${Math.round(town.km)} km`]);
  rows.push(['Elevation', '…'], ['Coordinates', `${lat.toFixed(5)}, ${lng.toFixed(5)}`]);
  const where = [name && district ? `${district} district` : null, province ? `${province} Province` : null].filter(Boolean).join(', ');
  return {
    title: name ? `${name}${type ? ` ${type}` : ''}` : district ? `${district} district` : inNepal ? 'This spot' : 'Outside Nepal',
    ...(where ? { subtitle: where } : {}),
    rows,
    ...(town || district ? {
      links: [
        ...(town ? [{ href: `/city/${town.slug}`, label: `${town.name} page` }] : []),
        ...(district ? [{ href: `/district/${districtSlug(district)}`, label: `${district} district` }] : []),
      ],
    } : {}),
  };
}

/** Listed only as far as the index of nearby places can vouch that nothing is nearer. */
const NEAREST_KM = NEARBY_REACH_KM;
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

export function away(from: { lat: number; lng: number }, to: { lat: number; lng: number }): { km: number; way: string } {
  const rad = Math.PI / 180;
  const dLat = (to.lat - from.lat) * rad;
  const dLng = (to.lng - from.lng) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(from.lat * rad) * Math.cos(to.lat * rad) * Math.sin(dLng / 2) ** 2;
  const km = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const bearing = (Math.atan2(Math.sin(dLng) * Math.cos(to.lat * rad), Math.cos(from.lat * rad) * Math.sin(to.lat * rad) - Math.sin(from.lat * rad) * Math.cos(to.lat * rad) * Math.cos(dLng)) / rad + 360) % 360;
  return { km, way: COMPASS[Math.round(bearing / 45) % 8] };
}

/** 430 m, 1.1 km, 12 km: never "1000 m" or "10.0 km". */
export const far = (km: number) => {
  const m = Math.max(10, Math.round((km * 1000) / 10) * 10);
  if (m < 1000) return `${m} m`;
  const tenths = Math.round(km * 10) / 10;
  return tenths < 10 ? `${tenths.toFixed(1)} km` : `${Math.round(km)} km`;
};

/**
 * The nearest hospital, petrol pump, cash machine (or bank), pharmacy and
 * police post to a spot, from the places known around it (`nearby.ts`):
 * rows of [what, "name, how far and which way"]. Straight-line distance.
 */
export function nearestEssentials(from: { lat: number; lng: number }, features: NearbyFeature[]): [string, string][] {
  const nearest = (kinds: string[]) => {
    let best: { f: NearbyFeature; km: number; way: string } | null = null;
    for (const f of features) {
      if (!kinds.includes(f.kind)) continue;
      const d = away(from, f);
      if (d.km <= NEAREST_KM && (!best || d.km < best.km)) best = { f, ...d };
    }
    return best;
  };
  const rows: [string, string][] = [];
  const add = (label: string, hit: ReturnType<typeof nearest>) => {
    if (hit) rows.push([label, `${hit.f.name ? `${hit.f.name}, ` : ''}${far(hit.km)} ${hit.way}`]);
  };
  add('Hospital', nearest(['hospital']));
  add('Petrol pump', nearest(['fuel']));
  const atm = nearest(['atm']);
  const bank = nearest(['bank']);
  if (atm && (!bank || atm.km <= bank.km)) add('Cash machine', atm); else add('Bank', bank);
  add('Pharmacy', nearest(['pharmacy']));
  add('Police', nearest(['police']));
  return rows;
}

/** The layers that get a one-tap button on the map, in the order shown. */
export const QUICK_LAYERS: Array<{ key: OverlayKey; label: string }> = [
  { key: 'whatson', label: "What's on" },
  { key: 'news', label: 'News' },
  { key: 'treks', label: 'Treks' },
  { key: 'peaks', label: 'Peaks' },
  { key: 'sights', label: 'Sights' },
  { key: 'health', label: 'Hospitals' },
  { key: 'fuel', label: 'Petrol' },
  { key: 'money', label: 'Banks & ATMs' },
  { key: 'pharmacy', label: 'Pharmacies' },
  { key: 'quakes', label: 'Earthquakes' },
  { key: 'fires', label: 'Fires' },
  { key: 'air', label: 'Air' },
  { key: 'weather', label: 'Weather' },
  { key: 'rain', label: 'Recent rain' },
];

/**
 * Which of a set of pins to show so that none sits on another: taken in
 * order (the first has priority), each is kept if it is at least `gap`
 * pixels from every pin already kept. Run again when the map moves: pins
 * hidden on a map of the whole country appear as the visitor zooms in.
 */
export function declutter(points: Array<[number, number]>, gap: number): boolean[] {
  const kept: Array<[number, number]> = [];
  return points.map((p) => {
    if (kept.some((k) => Math.hypot(k[0] - p[0], k[1] - p[1]) < gap)) return false;
    kept.push(p);
    return true;
  });
}

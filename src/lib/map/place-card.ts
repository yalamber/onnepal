/**
 * What the map says about a spot when it is clicked (and no marker was
 * hit): the local level it is in, the nearest town, its height and
 * coordinates. The forecast is added by the map once it arrives. Also the
 * list of one-tap layer buttons. Pure and tested.
 */
import type { OverlayKey } from './hash';
import type { PopupContent } from './overlays';
import { pointInNepal } from '@/lib/open-data-extra';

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
    ...(town ? { links: [{ href: `/city/${town.slug}`, label: `${town.name} page` }] } : {}),
  };
}

/** The layers that get a one-tap button on the map, in the order shown. */
export const QUICK_LAYERS: Array<{ key: OverlayKey; label: string }> = [
  { key: 'treks', label: 'Treks' },
  { key: 'peaks', label: 'Peaks' },
  { key: 'health', label: 'Hospitals' },
  { key: 'quakes', label: 'Earthquakes' },
  { key: 'fires', label: 'Fires' },
  { key: 'air', label: 'Air' },
  { key: 'weather', label: 'Weather' },
];

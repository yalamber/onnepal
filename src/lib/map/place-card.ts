/**
 * What the map says about a spot when it is clicked (and no marker was
 * hit): the local level it is in, the nearest town, its height and
 * coordinates. The forecast is added by the map once it arrives. Also the
 * list of one-tap layer buttons. Pure and tested.
 */
import type { OverlayKey } from './hash';
import type { PopupContent } from './overlays';

type Admin = { name?: unknown; type?: unknown; district?: unknown; province?: unknown } | null | undefined;
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** A town further than this is not "near" the spot in any useful sense. */
const NEAR_KM = 150;

export function placeCardContent({ lat, lng, admin, near }: {
  lat: number;
  lng: number;
  admin: Admin;
  near: { slug: string; name: string; km: number } | null;
}): PopupContent {
  const name = str(admin?.name);
  const type = str(admin?.type);
  const district = str(admin?.district);
  const province = str(admin?.province);
  const inNepalBox = lat >= 26.3 && lat <= 30.5 && lng >= 80 && lng <= 88.3;
  const rows: [string, string][] = [];
  const town = near && near.km <= NEAR_KM ? near : null;
  if (town) rows.push(['Nearest town', town.km < 1 ? town.name : `${town.name}, ${Math.round(town.km)} km`]);
  rows.push(['Elevation', '…'], ['Coordinates', `${lat.toFixed(5)}, ${lng.toFixed(5)}`]);
  const where = [district ? `${district} district` : null, province ? `${province} Province` : null].filter(Boolean).join(', ');
  return {
    title: name ? `${name}${type ? ` ${type}` : ''}` : inNepalBox ? 'This spot' : 'Outside Nepal',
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

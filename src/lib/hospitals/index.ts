/**
 * The hospitals OpenStreetMap has by name, each in its district: for
 * /data/hospitals and the district pages. Written by
 * scripts/map/build-districts.ts from the same health file as the map.
 *
 * A "hospital" here is a place tagged as one whose own name says so
 * (`healthType` in src/lib/map/overpass.ts): health posts and clinics that
 * carry the hospital tag are not listed. It is not a register: a hospital
 * nobody has mapped, or mapped under a name that does not say what it is,
 * is missing, and nothing here says a hospital is open or what it treats.
 * Derived from OpenStreetMap, so offered under the same licence (ODbL).
 */
import data from './index.json';

export interface Hospital { name: string; nameNe?: string; lat: number; lon: number; district: string }

const file = data as unknown as { built: string; hospitals: Hospital[] };
export const HOSPITALS = file.hospitals;
export const HOSPITALS_BUILT = file.built;

export const HOSPITALS_NOTE = 'Hospitals as mapped and named in OpenStreetMap: not a register. A place is listed if it is tagged as a hospital and its own name says it is one; health posts and clinics are left out, and so is any hospital nobody has mapped yet. Nothing here says a hospital is open, or what it treats.';
export const ODBL = { name: 'Open Database License (ODbL) 1.0', url: 'https://opendatacommons.org/licenses/odbl/1-0/' };
/** Nepal's emergency numbers. */
export const EMERGENCY = [['Ambulance', '102'], ['Police', '100'], ['Fire', '101']] as const;

const BY_DISTRICT = new Map<string, Hospital[]>();
for (const h of HOSPITALS) BY_DISTRICT.set(h.district, [...(BY_DISTRICT.get(h.district) ?? []), h]);

/** A district's hospitals, A to Z. */
export const hospitalsIn = (district: string): Hospital[] => BY_DISTRICT.get(district) ?? [];

/** A name that is only the word says nothing: shown as what it is. */
export function hospitalLabel(h: Pick<Hospital, 'name'>): string {
  return /^(the\s+)?hospital$/i.test(h.name.trim()) ? 'A hospital (no name mapped)' : h.name.trim();
}

/** The full map at the hospital, close in, with the health layer on. */
export function hospitalMapHref(h: Pick<Hospital, 'lat' | 'lon'>): string {
  return `/map#map=15.5/${h.lat.toFixed(5)}/${h.lon.toFixed(5)}/0/0&o=health`;
}

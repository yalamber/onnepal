/**
 * The large earthquakes on record around Nepal since 1900: magnitude 6 and
 * above inside the same box as the recent list. Read from the USGS
 * catalogue, which for the years before 1973 serves the ISC-GEM Global
 * Instrumental Earthquake Catalogue. The two have different terms and each
 * event says which it is from:
 *   - USGS: public domain (a work of the US government);
 *   - ISC-GEM: CC BY-SA 3.0, so a list that includes its events is offered
 *     on the same terms (`ISC_GEM`).
 * Only what the catalogue holds is shown (magnitude, time, place, depth):
 * no deaths or damage, which it does not carry. Pure: the fetch is in
 * open-data.ts.
 */
export const BIG_QUAKES_SINCE = 1900;
export const BIG_QUAKES_MIN_MAG = 6;
export const ISC_GEM = {
  name: 'ISC-GEM Global Instrumental Earthquake Catalogue',
  by: 'International Seismological Centre and GEM Foundation',
  /** The citation the catalogue asks for (without a year: we cannot tell which edition USGS serves). */
  citation: 'International Seismological Centre, ISC-GEM Earthquake Catalogue, https://doi.org/10.31905/d808b825',
  url: 'https://www.isc.ac.uk/iscgem/',
  license: 'CC BY-SA 3.0',
  licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
};
/**
 * The catalogue is not complete for the early years, by its own account: it
 * was built systematically only for the larger earthquakes of those decades.
 * Said wherever the list is shown; never call the list "every" earthquake.
 */
export const BIG_QUAKES_NOTE = 'The catalogued earthquakes of magnitude 6 and above since 1900. The record is not complete for the early decades: before 1960 it was built systematically only from about magnitude 6¼, and before 1918 only from about 7.5, so smaller ones from those years are mostly missing, and the size and place of early ones are less certain.';
/** What OnNepal changed: the licence of the older events asks that changes be named. */
/** The same, for a copy that carries the catalogue's own times and magnitudes (the CSV file). */
export const BIG_QUAKES_FILE_CHANGES = 'Changes by OnNepal: names in general use added to a few; place names tidied; depths left out for events before 1973, where the catalogue often holds an assumed value, not a measured one. Times (UTC) and magnitudes are the catalogue\'s.';
export const BIG_QUAKES_CHANGES = 'Changes by OnNepal: names in general use added to a few; place names tidied; dates given by Nepal\'s calendar (for a few, a day later than the catalogue\'s UTC date); magnitudes shown to one decimal. Depths are left out for events before 1973, where the catalogue often holds an assumed value, not a measured one.';

export interface BigQuake {
  id: string;
  mag: number;
  timeMs: number;
  /** The name it is generally known by, for the few that have one. */
  name: string | null;
  /** Where it was, as the catalogue words it; null when the catalogue gives a title in its place. */
  place: string | null;
  depthKm: number | null;
  lat: number;
  lon: number;
  url: string;
  source: 'usgs' | 'isc-gem';
}

/** The same box as the recent list (open-data.ts), which is Nepal with a margin. */
const BOX = { minlatitude: 26.3, maxlatitude: 30.5, minlongitude: 80.0, maxlongitude: 88.3 };

export function bigQuakesUrl(): string {
  const q = new URLSearchParams({
    format: 'geojson', starttime: `${BIG_QUAKES_SINCE}-01-01`, minmagnitude: String(BIG_QUAKES_MIN_MAG), orderby: 'time',
    ...Object.fromEntries(Object.entries(BOX).map(([k, v]) => [k, String(v)])),
  });
  return `https://earthquake.usgs.gov/fdsnws/event/1/query?${q}`;
}

/** The catalogue's ids: letters and digits, and for its "official" records an underscore. Anything else is not an id. */
export const EVENT_ID = /^[a-z0-9_]+$/i;

/** Names in general use, by the catalogue's own id. Only those not in doubt. */
const NAMES: Record<string, string> = {
  iscgem904745: 'Bihar–Nepal earthquake',
  us20002926: 'Gorkha earthquake',
  usp0003k6t: 'Udayapur earthquake',
  usp0001959: 'Bajhang earthquake',
  usp000j88b: 'Sikkim earthquake',
  us6000pi9w: 'Tingri earthquake',
};

/** Place names the catalogue has stored with their accents lost ("Kod?ri??"). */
const MENDED: Record<string, string> = { 'Kod?ri??': 'Kodari', 'B?glung': 'Baglung', 'B?geshwar': 'Bageshwar', 'Dh?rchula': 'Dharchula' };

/**
 * A place as the catalogue gives it, made readable: accents folded to plain
 * letters, known damaged names mended, and anything still damaged cut back
 * to the country after the comma rather than shown with question marks.
 */
export function cleanPlace(place: string | null | undefined): string {
  let s = (place ?? '').trim();
  for (const [bad, good] of Object.entries(MENDED)) s = s.split(bad).join(good);
  s = s.normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (s.includes('?')) s = s.includes(',') ? s.slice(s.lastIndexOf(',') + 1).trim() : '';
  // "1934 Bihar-Nepal Earthquake": the year is in the date already.
  s = s.replace(/^\d{4}\s+/, '');
  return s || 'Nepal region';
}

/** The catalogue's answer as our list, largest first; events it has not classed as earthquakes are left out. */
export function parseBigQuakes(geojson: unknown): BigQuake[] {
  const features = (geojson as { features?: unknown } | null)?.features;
  if (!Array.isArray(features)) return [];
  const out: BigQuake[] = [];
  for (const f of features as Array<{ id?: unknown; properties?: Record<string, unknown>; geometry?: { coordinates?: unknown } }>) {
    const p = f?.properties ?? {};
    const c = Array.isArray(f?.geometry?.coordinates) ? (f.geometry.coordinates as unknown[]) : [];
    const id = typeof f?.id === 'string' ? f.id : '';
    const [lon, lat, depth] = c;
    if (!EVENT_ID.test(id) || typeof p.mag !== 'number' || typeof p.time !== 'number' || typeof lat !== 'number' || typeof lon !== 'number') continue;
    if (p.mag < BIG_QUAKES_MIN_MAG || (p.type != null && p.type !== 'earthquake')) continue;
    // For a few famous events the catalogue gives a title ("1934 Bihar-Nepal Earthquake") where the
    // place would be: that is a name, not a place.
    const worded = cleanPlace(typeof p.place === 'string' ? p.place : null);
    const titled = /earthquake$/i.test(worded);
    out.push({
      id, mag: p.mag, timeMs: p.time,
      name: NAMES[id] ?? (titled ? worded.replace(/Earthquake$/, 'earthquake') : null),
      place: titled ? null : worded,
      depthKm: typeof depth === 'number' && Number.isFinite(depth) ? depth : null,
      lat, lon,
      // Built from the id, never taken from the answer: it is rendered as a link.
      url: `https://earthquake.usgs.gov/earthquakes/eventpage/${id}`,
      source: id.startsWith('iscgem') ? 'isc-gem' : 'usgs',
    });
  }
  return out.sort((a, b) => b.mag - a.mag || b.timeMs - a.timeMs);
}

/** 15 January 1934, by Nepal's calendar day. */
export function quakeDate(timeMs: number): string {
  return new Date(timeMs).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kathmandu' });
}
export const quakeYear = (timeMs: number): number => Number(new Date(timeMs).toLocaleDateString('en-GB', { year: 'numeric', timeZone: 'Asia/Kathmandu' }));

/** "Gorkha earthquake" or, with no name, where it was. */
export const quakeTitle = (q: Pick<BigQuake, 'name' | 'place'>): string => q.name ?? q.place ?? 'Earthquake';

/**
 * The 2015 Gorkha earthquake sequence, as the USGS catalogue lists it: every
 * event of magnitude 4 and above inside a box around the rupture area, from
 * the main shock to a year later. Pure, and tested; the table itself is
 * committed (`index.json`, written by `scripts/data/build-gorkha.ts`).
 *
 * The catalogue does not say which events are aftershocks, so the page says
 * "in the area and the year that followed", never "aftershocks". Its
 * magnitudes are of different types (most small ones body-wave, the large
 * ones moment), and are shown as given. No deaths or damage: the catalogue
 * does not hold them.
 */
import { EVENT_ID, cleanPlace } from '../big-quakes';

export const GORKHA_BOX = { south: 27.2, north: 28.8, west: 84.0, east: 86.8 } as const;
export const GORKHA_START = '2015-04-25T06:11:00Z';
export const GORKHA_END = '2016-04-25T06:11:00Z';
export const GORKHA_MAIN = 'us20002926';
export const GORKHA_MIN_MAG = 4;

export interface GorkhaQuake { id: string; mag: number; magType: string | null; timeMs: number; lat: number; lon: number; depthKm: number | null; place: string | null }

export const GORKHA_NOTE = 'Every earthquake of magnitude 4 and above that the USGS catalogue lists inside the box 27.2–28.8°N, 84.0–86.8°E, from the main shock on 25 April 2015 to a year later. The catalogue does not say which of them were aftershocks, and small ones in the first hours, when shocks overlapped, may be missing. Magnitudes are as the catalogue gives them, and are of different kinds: most are body-wave magnitudes, and the five largest are moment magnitudes. A depth of exactly 10 km is often the catalogue\'s stand-in where the depth could not be worked out.';

export function gorkhaUrl(): string {
  const q = new URLSearchParams({
    format: 'geojson', starttime: GORKHA_START, endtime: GORKHA_END,
    minlatitude: String(GORKHA_BOX.south), maxlatitude: String(GORKHA_BOX.north),
    minlongitude: String(GORKHA_BOX.west), maxlongitude: String(GORKHA_BOX.east),
    minmagnitude: String(GORKHA_MIN_MAG), eventtype: 'earthquake', orderby: 'time-asc',
  });
  return `https://earthquake.usgs.gov/fdsnws/event/1/query?${q}`;
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** The catalogue's answer as rows, oldest first; rows that are not whole, outside the box or the year, are left out. */
export function parseGorkha(payload: unknown): GorkhaQuake[] {
  const features = (payload as { features?: unknown[] } | null)?.features;
  if (!Array.isArray(features)) return [];
  const [from, to] = [Date.parse(GORKHA_START), Date.parse(GORKHA_END)];
  const out: GorkhaQuake[] = [];
  for (const f of features as Array<{ id?: unknown; properties?: Record<string, unknown>; geometry?: { coordinates?: unknown[] } }>) {
    const p = f?.properties ?? {};
    const [lon, lat, depth] = (f?.geometry?.coordinates ?? []) as unknown[];
    if (typeof f?.id !== 'string' || !EVENT_ID.test(f.id) || !finite(p.mag) || !finite(p.time) || !finite(lat) || !finite(lon)) continue;
    if (p.mag < GORKHA_MIN_MAG || p.time < from || p.time >= to) continue;
    if (typeof p.type === 'string' && p.type !== 'earthquake') continue;
    if (lat < GORKHA_BOX.south || lat > GORKHA_BOX.north || lon < GORKHA_BOX.west || lon > GORKHA_BOX.east) continue;
    const place = cleanPlace(typeof p.place === 'string' ? p.place : null);
    out.push({
      id: f.id, mag: Math.round(p.mag * 10) / 10, magType: typeof p.magType === 'string' ? p.magType : null, timeMs: p.time,
      lat: Math.round(lat * 1e4) / 1e4, lon: Math.round(lon * 1e4) / 1e4,
      depthKm: finite(depth) ? Math.round(depth * 10) / 10 : null,
      place: place && place !== 'Nepal' ? place : null,
    });
  }
  return out.sort((a, b) => a.timeMs - b.timeMs);
}

/** How many of each whole magnitude: 4.x, 5.x, 6.x, 7.x. */
export function byMagnitude(quakes: readonly GorkhaQuake[]): Array<{ from: number; count: number }> {
  const bands = [4, 5, 6, 7];
  return bands.map((from) => ({ from, count: quakes.filter((q) => q.mag >= from && q.mag < from + 1).length }));
}

/** Events in each month of the year, counted by Nepal's calendar day. */
export function byMonth(quakes: readonly GorkhaQuake[]): Array<{ month: string; count: number }> {
  const key = (ms: number) => new Date(ms + (5 * 60 + 45) * 60_000).toISOString().slice(0, 7);
  const counts = new Map<string, number>();
  for (const q of quakes) counts.set(key(q.timeMs), (counts.get(key(q.timeMs)) ?? 0) + 1);
  const out: Array<{ month: string; count: number }> = [];
  for (let d = new Date('2015-04-01T00:00:00Z'); d < new Date('2016-05-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + 1)) {
    const m = d.toISOString().slice(0, 7);
    out.push({ month: m, count: counts.get(m) ?? 0 });
  }
  return out;
}

/** How many came within so many days of the main shock (the main shock included). */
export function within(quakes: readonly GorkhaQuake[], days: number): number {
  const start = quakes.find((q) => q.id === GORKHA_MAIN)?.timeMs ?? Date.parse(GORKHA_START);
  return quakes.filter((q) => q.timeMs < start + days * 86_400_000).length;
}

/** The largest event after the main shock. */
export function largestAfter(quakes: readonly GorkhaQuake[]): GorkhaQuake | undefined {
  return quakes.filter((q) => q.id !== GORKHA_MAIN).reduce<GorkhaQuake | undefined>((best, q) => (!best || q.mag > best.mag ? q : best), undefined);
}

/** The time in Nepal: "25 April 2015, 11:56". */
export function nepalTime(ms: number): string {
  const d = new Date(ms + (5 * 60 + 45) * 60_000);
  const day = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  return `${day}, ${d.toISOString().slice(11, 16)}`;
}

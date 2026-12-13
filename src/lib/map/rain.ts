/**
 * The map's "Rain" layer: NASA's satellite estimate of rainfall (GPM IMERG, early run, a 30-minute
 * average), drawn from NASA's imagery service (GIBS). NASA's data may be reused freely; GIBS asks for
 * the credit given in `RAIN_CREDIT`.
 *
 * Checked before it was built: for Kathmandu on 27 and 28 September 2024, the days of the valley's
 * floods, the daily IMERG layer reads about 8.4 and 5.6 mm an hour, some 335 mm over the two days,
 * against a little over 300 mm at the airport; on a dry December day it reads nothing. It is an
 * estimate for cells about 10 km across, weakest over the high mountains, and some hours old: the key
 * says when, and that it is not a forecast or a warning.
 *
 * Pure: the route asks GIBS which half hour is newest (`parseRainDomain`), the map draws that one.
 */

export const RAIN_LAYER = 'IMERG_Precipitation_Rate_30min';
/** GIBS serves this layer to zoom 6 (cells of a tenth of a degree); the map stretches it beyond. */
export const RAIN_MAX_ZOOM = 6;

export const RAIN_CREDIT =
  'Rain: <a href="https://gpm.nasa.gov/data/imerg" target="_blank" rel="noopener">NASA GPM IMERG</a>, via <a href="https://earthdata.nasa.gov/gibs" target="_blank" rel="noopener">NASA GIBS</a>';

/** The tiles for one half hour (an ISO time such as 2026-12-13T06:30:00Z), or GIBS's newest ("default"). */
export function rainTiles(time: string): string {
  const t = time === 'default' || /^\d{4}-\d\d-\d\dT\d\d:[03]0:00Z$/.test(time) ? time : 'default';
  return `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${RAIN_LAYER}/default/${t}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png`;
}

/**
 * Where GIBS lists the half hours it holds from the start of one day to the end of another. Asked with
 * bare dates it echoes the dates back; with times it gives the newest half hour it holds.
 */
export function rainDomainUrl(fromDay: string, toDay: string): string {
  return `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/1.0.0/${RAIN_LAYER}/default/GoogleMapsCompatible_Level6/all/${fromDay}T00:00:00Z--${toDay}T23:59:59Z.xml`;
}

/** The newest half hour in a GIBS DescribeDomains answer, or null. */
export function parseRainDomain(xml: string): string | null {
  let latest: string | null = null;
  for (const m of xml.matchAll(/<Domain>([^<]*)<\/Domain>/g)) {
    for (const part of m[1].split(',')) {
      const bits = part.trim().split('/');
      const end = bits.length >= 2 ? bits[1] : bits[0];
      if (/^\d{4}-\d\d-\d\dT\d\d:[03]0:00Z$/.test(end) && (!latest || end > latest)) latest = end;
    }
  }
  return latest;
}

/** The key's colours, from GIBS's own scale for this layer (mm an hour). */
export const RAIN_CLASSES: Array<{ label: string; color: string }> = [
  { label: '0.1', color: '#00764e' },
  { label: '1', color: '#c3e400' },
  { label: '2', color: '#ffb006' },
  { label: '5', color: '#ff4730' },
  { label: '10', color: '#e70000' },
  { label: '20+', color: '#9c0000' },
];

const HOUR = 3_600_000;

function nepalClock(ms: number): string {
  const d = new Date(ms + (5 * 60 + 45) * 60_000);
  const h = d.getUTCHours();
  const m = String(d.getUTCMinutes()).padStart(2, '0');
  return `${h % 12 === 0 ? 12 : h % 12}:${m} ${h < 12 ? 'am' : 'pm'}`;
}

/**
 * When the picture is for, by Nepal's clock: "12:15 to 12:45 pm Nepal time, about 6 hours ago". A GIBS time names
 * the start of its half hour. Null for a time that cannot be read.
 */
export function rainWhen(time: string, now: number): string | null {
  const start = Date.parse(time);
  if (!Number.isFinite(start)) return null;
  const end = start + HOUR / 2;
  const ago = Math.max(0, Math.round((now - end) / HOUR));
  const startClock = nepalClock(start);
  const endClock = nepalClock(end);
  // "12:15 to 12:45 pm": the first half's am/pm is dropped when it is the same.
  const from = startClock.slice(-2) === endClock.slice(-2) ? startClock.slice(0, -3) : startClock;
  const day = ago >= 20 ? ` on ${new Date(end + (5 * 60 + 45) * 60_000).toISOString().slice(0, 10)}` : '';
  return `${from} to ${endClock} Nepal time${day}, ${ago < 1 ? 'within the hour' : `about ${ago} hour${ago === 1 ? '' : 's'} ago`}`;
}

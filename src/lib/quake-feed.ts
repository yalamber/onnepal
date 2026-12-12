/**
 * Recent earthquakes as an Atom feed, for feed readers and for services that
 * turn a feed into alerts. Pure, and tested. The events are the USGS
 * catalogue's (public domain); magnitudes are revised as events are
 * reviewed, and the feed says so.
 */
export const QUAKE_FEED_PATH = '/data/earthquakes.atom';
const SITE = 'https://onnepal.com';
const MOST = 50;

interface FeedQuake { id: string; mag: number; place: string | null; timeMs: number; depthKm: number | null; lat: number; lon: number }

/** Text made safe inside XML; characters XML does not allow at all are dropped. */
export function xmlEscape(text: string): string {
  return text
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

const iso = (ms: number) => `${new Date(ms).toISOString().slice(0, 19)}Z`;
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** USGS event ids are letters, digits and underscores: anything else is not put in a link or an id. */
const EVENT_ID = /^[a-z0-9_]{1,40}$/i;

function usable(q: unknown): q is FeedQuake {
  const r = q as Partial<FeedQuake> | null;
  return !!r && typeof r.id === 'string' && EVENT_ID.test(r.id) && finite(r.mag) && finite(r.timeMs) && finite(r.lat) && finite(r.lon)
    && Math.abs(r.lat) <= 90 && Math.abs(r.lon) <= 180 && !Number.isNaN(new Date(r.timeMs).getTime());
}

/** "10 December 2026 at 1:49 pm Nepal time (08:04 UTC)". */
function when(ms: number): string {
  const d = new Date(ms);
  const day = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kathmandu', day: 'numeric', month: 'long', year: 'numeric' }).format(d);
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kathmandu', hour: 'numeric', minute: '2-digit', hour12: true }).format(d).replace(/\s?(am|pm)$/i, (m) => ` ${m.trim().toLowerCase()}`);
  return `${day} at ${time} Nepal time (${d.toISOString().slice(11, 16)} UTC)`;
}

const position = (lat: number, lon: number) => `${Math.abs(lat).toFixed(3)}°${lat < 0 ? 'S' : 'N'}, ${Math.abs(lon).toFixed(3)}°${lon < 0 ? 'W' : 'E'}`;

function entry(q: FeedQuake): string {
  const mag = q.mag.toFixed(1);
  const place = typeof q.place === 'string' ? q.place.trim() : '';
  const depth = finite(q.depthKm) && q.depthKm >= 0 ? `, about ${Math.round(q.depthKm)} km deep` : '';
  return [
    '  <entry>',
    `    <title>${xmlEscape(place ? `Magnitude ${mag}: ${place}` : `Magnitude ${mag} earthquake`)}</title>`,
    `    <id>tag:onnepal.com,2026:earthquake:${q.id}</id>`,
    `    <link rel="alternate" type="text/html" href="https://earthquake.usgs.gov/earthquakes/eventpage/${q.id}"/>`,
    `    <updated>${iso(q.timeMs)}</updated>`,
    `    <published>${iso(q.timeMs)}</published>`,
    `    <summary>${xmlEscape(`Magnitude ${mag}${depth}, on ${when(q.timeMs)}. ${position(q.lat, q.lon)}.`)}</summary>`,
    `    <georss:point>${q.lat} ${q.lon}</georss:point>`,
    '  </entry>',
  ].join('\n');
}

/** The feed: the newest fifty, newest first. With none, a valid feed with nothing in it. */
export function quakeFeed(quakes: readonly unknown[], now: number): string {
  const list = (Array.isArray(quakes) ? quakes : []).filter(usable).sort((a, b) => b.timeMs - a.timeMs).slice(0, MOST);
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<feed xmlns="http://www.w3.org/2005/Atom" xmlns:georss="http://www.georss.org/georss">',
    '  <title>Earthquakes in and around Nepal, magnitude 4 and above</title>',
    '  <subtitle>The last 90 days, from the USGS earthquake catalogue, as listed on OnNepal. Magnitudes are revised as events are reviewed.</subtitle>',
    `  <id>${SITE}${QUAKE_FEED_PATH}</id>`,
    `  <link rel="self" type="application/atom+xml" href="${SITE}${QUAKE_FEED_PATH}"/>`,
    `  <link rel="alternate" type="text/html" href="${SITE}/data/earthquakes"/>`,
    `  <updated>${iso(list[0]?.timeMs ?? now)}</updated>`,
    '  <author>',
    '    <name>USGS Earthquake Hazards Program</name>',
    '    <uri>https://earthquake.usgs.gov</uri>',
    '  </author>',
    '  <rights>Public domain (US government work), from the USGS earthquake catalogue.</rights>',
    ...list.map(entry),
    '</feed>',
    '',
  ].join('\n');
}

import type { Feature, FeatureCollection, Point } from 'geojson';

/**
 * "What's on": festivals and events that are on now or start soon, with the
 * place each can be pinned at. Pure, so the API route, the map layer and the
 * pages all say the same thing.
 *
 * Dates are Nepal's civil dates (YYYY-MM-DD). An event is kept or dropped by
 * its dates, not its status: nobody marks an event "completed" the day after.
 */

export interface WhatsOnPlace {
  name: string;
  lat: number;
  lon: number;
  /** 'site': the place itself. 'town': the centre of the event's town, not its venue. */
  pin: 'site' | 'town';
}

export interface WhatsOnEntry {
  kind: 'festival' | 'event';
  /** A festival's slug, or an event's id. */
  id: string;
  title: string;
  nepaliTitle?: string;
  start: string;
  end: string;
  href: string;
  /** For an event: the town and venue as written, for lists (the pin is the town's centre). */
  city?: string;
  venue?: string;
  places: WhatsOnPlace[];
}

interface FestivalIn { slug: string; name: string; nepaliName?: string; date: string; endDate?: string }
interface PlaceIn { name: string; lat: number; lon: number }
export interface EventIn {
  id: string;
  title: string;
  startDate: string;
  endDate: string | null;
  city: string | null;
  venue: string | null;
  status: string;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;
const utc = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const isDate = (s: unknown): s is string => typeof s === 'string' && ISO.test(s) && !Number.isNaN(utc(s)) && new Date(utc(s)).toISOString().slice(0, 10) === s;

export function addDays(iso: string, days: number): string {
  return new Date(utc(iso) + days * DAY_MS).toISOString().slice(0, 10);
}

const daysBetween = (from: string, to: string) => Math.round((utc(to) - utc(from)) / DAY_MS);

export function buildWhatsOn({ today, days, festivals, places, events, townCoords, behind }: {
  today: string;
  /** How far ahead to look. */
  days: number;
  festivals: readonly FestivalIn[];
  places: Record<string, readonly PlaceIn[]>;
  events: readonly EventIn[];
  /** A Nepal town's centre and the name we list it under, from its name as stored; null if we cannot place it. */
  townCoords: (name: string) => { name: string; lat: number; lon: number } | null;
  /** Cities abroad where the date is still the day before `today` (see `citiesBehindNepal`). */
  behind?: ReadonlySet<string>;
}): WhatsOnEntry[] {
  if (!isDate(today)) return [];
  const until = addDays(today, days);
  const wanted = (start: string, end: string, from = today) => end >= from && start <= until;
  // The list goes by Nepal's date. An event in a city abroad where it is still yesterday is still on.
  const yesterday = addDays(today, -1);
  const out: WhatsOnEntry[] = [];

  for (const f of festivals) {
    const end = f.endDate ?? f.date;
    if (!isDate(f.date) || !isDate(end) || !wanted(f.date, end)) continue;
    const at = Object.hasOwn(places, f.slug) ? places[f.slug] : [];
    out.push({
      kind: 'festival', id: f.slug, title: f.name, ...(f.nepaliName ? { nepaliTitle: f.nepaliName } : {}),
      start: f.date, end, href: `/festival/${f.slug}`,
      places: at.map((p) => ({ name: p.name, lat: p.lat, lon: p.lon, pin: 'site' as const })),
    });
  }

  for (const e of events) {
    if (e.status === 'cancelled' || e.status === 'completed') continue;
    if (!isDate(e.startDate)) continue;
    // An end before the start is a typing slip: treat it as a one-day event.
    const end = isDate(e.endDate) && e.endDate >= e.startDate ? e.endDate : e.startDate;
    const town = e.city?.trim() || null;
    const at = town ? townCoords(town) : null;
    if (!wanted(e.startDate, end, town && behind?.has(town) ? yesterday : today)) continue;
    out.push({
      kind: 'event', id: e.id, title: e.title, start: e.startDate, end, href: `/events/${e.id}`,
      ...(town ? { city: town } : {}),
      ...(e.venue?.trim() ? { venue: e.venue.trim() } : {}),
      places: at ? [{ name: at.name, lat: at.lat, lon: at.lon, pin: 'town' as const }] : [],
    });
  }

  return out.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end) || a.title.localeCompare(b.title));
}

/**
 * True when an event's last day has passed. `today` is Nepal's date; `behind` names the cities
 * abroad where it is still the day before (`citiesBehindNepal`), which keeps an event there on
 * until its own midnight.
 */
export function eventIsOver(
  e: { startDate: string; endDate: string | null; city: string | null },
  today: string,
  behind: ReadonlySet<string>,
): boolean {
  if (!isDate(e.startDate) || !isDate(today)) return false;
  const end = isDate(e.endDate) && e.endDate >= e.startDate ? e.endDate : e.startDate;
  const town = e.city?.trim();
  return end < (town && behind.has(town) ? addDays(today, -1) : today);
}

export interface WhatsOnGroup {
  key: 'now' | 'week' | 'month' | 'later';
  title: string;
  items: WhatsOnEntry[];
}

/** The list in the order a reader plans by: on now, the next 7 days, the next 30, then the rest. */
export function groupWhatsOn(entries: readonly WhatsOnEntry[], today: string, behind?: ReadonlySet<string>): WhatsOnGroup[] {
  const groups: WhatsOnGroup[] = [
    { key: 'now', title: 'On now', items: [] },
    { key: 'week', title: 'In the next 7 days', items: [] },
    { key: 'month', title: 'In the next 30 days', items: [] },
    { key: 'later', title: 'Coming up', items: [] },
  ];
  const yesterday = addDays(today, -1);
  for (const e of entries) {
    // The same rule the list is built by: an event stays while it is still its last day where it is held.
    if (e.end < (e.kind === 'event' && e.city && behind?.has(e.city) ? yesterday : today)) continue;
    const n = daysBetween(today, e.start);
    groups[n <= 0 ? 0 : n <= 7 ? 1 : n <= 30 ? 2 : 3].items.push(e);
  }
  return groups.filter((g) => g.items.length > 0);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "30 Dec", with the year when it is not `today`'s. */
function shortDate(iso: string, today: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}${y === Number(today.slice(0, 4)) ? '' : ` ${y}`}`;
}

/** "30 Dec, in 18 days", "18 to 20 Dec, in 6 days", "On now, until 14 Dec". */
export function whenLabel(today: string, start: string, end: string): string {
  // Listed past Nepal's date because it is held abroad, where it is still that day.
  if (end < today) return `Last day: still ${shortDate(end, today)} there`;
  if (start <= today) {
    if (end === today) return start === today ? 'Today' : 'On now, last day';
    return `${start === today ? 'Starts today' : 'On now'}, until ${shortDate(end, today)}`;
  }
  const n = daysBetween(today, start);
  let span = shortDate(start, today);
  if (end !== start) {
    const sameMonth = start.slice(0, 7) === end.slice(0, 7);
    span = sameMonth ? `${Number(start.slice(8))} to ${shortDate(end, today)}` : `${shortDate(start, today)} to ${shortDate(end, today)}`;
  }
  return n === 1 ? `Tomorrow, ${span}` : `${span}, in ${n} days`;
}

/** Text the map's own fonts can draw: Latin letters, digits and common punctuation. */
const LATIN = /^[\u0020-\u024F\u2010-\u2027]+$/;

/** How far ahead the map layer and its links look. */
export const WHATS_ON_DAYS = 90;

/** True when something with these dates is on now or starts within the layer's window. */
export function inWhatsOnWindow(today: string, start: string, end: string, days = WHATS_ON_DAYS): boolean {
  return end >= today && start <= addDays(today, days);
}

/** Nepal's civil date (YYYY-MM-DD) for an instant. */
export function nepalDay(now: number | Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kathmandu', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));
}

function isEntry(v: unknown): v is WhatsOnEntry {
  if (!v || typeof v !== 'object') return false;
  const e = v as Record<string, unknown>;
  return (e.kind === 'festival' || e.kind === 'event') && typeof e.title === 'string' && typeof e.href === 'string'
    && isDate(e.start) && isDate(e.end) && Array.isArray(e.places);
}

/**
 * The map's pins from /api/whats-on: one per place, carrying everything on
 * there. Several things share a place (three festivals use Tundikhel; every
 * event in a town sits at its centre), so a pin is a place, not a happening.
 */
export function whatsOnToGeoJSON(envelope: unknown, now: number): FeatureCollection<Point> {
  const items = (envelope as { items?: unknown } | null)?.items;
  const today = nepalDay(now);
  const byPlace = new Map<string, { place: WhatsOnPlace; entries: WhatsOnEntry[] }>();
  for (const e of Array.isArray(items) ? items : []) {
    // The list may be a few minutes old (and the map keeps it a while longer): recheck the dates
    // each time the pins are drawn. (Only what has a place is drawn, so Nepal's day is the right one.)
    if (!isEntry(e) || e.end < today) continue;
    for (const p of e.places) {
      if (!p || typeof p.name !== 'string' || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue;
      const key = `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`;
      const at = byPlace.get(key) ?? { place: p, entries: [] };
      at.entries.push(e);
      byPlace.set(key, at);
    }
  }

  const features: Feature<Point>[] = [];
  for (const { place, entries } of byPlace.values()) {
    entries.sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
    const first = entries[0];
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [place.lon, place.lat] },
      properties: {
        place: place.name,
        pin: place.pin,
        // A festival's own site outranks a town-centre pin when both land on one spot.
        kind: entries.some((x) => x.kind === 'festival') ? 'festival' : 'event',
        count: entries.length,
        // The map cannot shape Devanagari: a title with letters outside Latin is labelled by its place.
        label: `${LATIN.test(first.title) ? first.title : place.name}${entries.length > 1 ? ` +${entries.length - 1}` : ''}`,
        now: first.start <= today ? 1 : 0,
        // Feature properties must be flat: the list travels as JSON and the popup reads it back.
        items: JSON.stringify(entries.map((x) => ({ title: x.title, when: whenLabel(today, x.start, x.end), href: x.href }))),
      },
    });
  }
  return { type: 'FeatureCollection', features };
}

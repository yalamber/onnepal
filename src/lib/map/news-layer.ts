/**
 * Browser half of the map's "News" layer: `/api/map/news` (built by `news-pins.ts`) to pins, and a
 * pin's popup. Each pin is a town that recent headlines name, with the headlines listed, each a link
 * to the publisher with its source and age beside it.
 */
import type { Feature, FeatureCollection, Point } from 'geojson';
import { timeAgo } from './spotlight-cycle';

interface Item { title: string; source: string; link: string; lang?: string; publishedAt: number }

const PAGE = /^\/(city|district)\/[a-z0-9-]+$/;

/** Headlines listed in a pin's popup; the rest are counted. */
export const NEWS_POPUP_LIST = 6;

function isWebLink(s: unknown): s is string {
  if (typeof s !== 'string') return false;
  try { return /^https?:$/.test(new URL(s).protocol); } catch { return false; }
}

function isItem(x: unknown): x is Item {
  const i = x as Item;
  return !!i && typeof i.title === 'string' && typeof i.source === 'string' && isWebLink(i.link) && Number.isFinite(i.publishedAt);
}

export function newsToGeoJSON(envelope: unknown, now: number): FeatureCollection<Point> {
  const pins = (envelope as { pins?: unknown } | null)?.pins;
  const features: Feature<Point>[] = [];
  for (const p of Array.isArray(pins) ? pins : []) {
    if (!p || typeof p.name !== 'string' || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue;
    const items = (Array.isArray(p.items) ? p.items : []).filter(isItem);
    if (!items.length) continue;
    // The server sends the newest few and counts them all.
    const total = Number.isInteger(p.total) && p.total >= items.length ? p.total : items.length;
    const district = p.kind === 'district';
    const label = district ? `${p.name} district` : p.name;
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [p.lon, p.lat] },
      properties: {
        name: p.name,
        kind: district ? 'district' : 'town',
        // Our own pages only.
        ...(typeof p.href === 'string' && PAGE.test(p.href) ? { href: p.href } : {}),
        count: total,
        label: total > 1 ? `${label} · ${total}` : label,
        // Newer stories are drawn above older ones where pins meet.
        newest: Math.max(...items.map((i: Item) => i.publishedAt)),
        // Feature properties must be flat: the list travels as JSON and the popup reads it back.
        items: JSON.stringify(items.map((i: Item) => ({ title: i.title, source: i.source, link: i.link, ago: timeAgo(i.publishedAt, now), ...(i.lang === 'np' ? { lang: 'ne' } : {}) }))),
      },
    });
  }
  return { type: 'FeatureCollection', features };
}

export function newsPopup(p: Record<string, unknown>) {
  let items: Array<{ title: string; source: string; link: string; ago: string; lang?: unknown }> = [];
  try {
    const parsed: unknown = JSON.parse(typeof p.items === 'string' ? p.items : '[]');
    if (Array.isArray(parsed)) {
      items = parsed.filter((x) => !!x && typeof x.title === 'string' && typeof x.source === 'string'
        && typeof x.ago === 'string' && isWebLink(x.link));
    }
  } catch { /* no list: the pin still names its town */ }
  const name = typeof p.name === 'string' ? p.name : 'News';
  const district = p.kind === 'district';
  const page = typeof p.href === 'string' && PAGE.test(p.href) ? p.href : null;
  const count = typeof p.count === 'number' && p.count >= items.length ? p.count : items.length;
  const more = count - NEWS_POPUP_LIST;
  return {
    title: district ? `${name} district in the news` : `${name} in the news`,
    subtitle: district
      ? 'Headlines of the last two days that name the district. The pin marks the district, not a place in it, and a story may not have happened there.'
      : 'Headlines that name the town, from the last two days. A story names it; it may not have happened there.',
    rows: [] as [string, string][],
    list: items.slice(0, NEWS_POPUP_LIST).map((i) => ({ label: i.title, text: [i.source, i.ago].filter(Boolean).join(' · '), href: i.link, ...(i.lang === 'ne' ? { lang: 'ne' as const } : {}) })),
    link: more > 0 ? { href: '/news', label: `${more} more, and all the news` } : { href: '/news', label: 'All the news' },
    ...(page ? { links: [{ href: page, label: district ? `About ${name} district` : `About ${name}` }] } : {}),
  };
}

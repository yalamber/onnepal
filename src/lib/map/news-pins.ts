/**
 * The map's "News" layer: recent headlines at the town they name. Server only (the town tables and
 * the headline matcher stay out of the map bundle); the browser half is `news-layer.ts`.
 *
 * A headline is placed by its words (`placeInHeadline`, the rule the "Happening now" cards use), so
 * a pin says a story names the town, not that it happened there. Only towns count: a headline naming
 * only a district (Mustang, Chitwan) has no pin, and one naming a district and then a town goes to the town, as on the "What's on" layer: the district is not a point.
 */
import { nepalTowns } from '../nepal-cities';
import { placeInHeadline } from './spotlight';

export interface NewsIn { link: string; sourceName: string; lang: 'en' | 'np'; title: string; publishedAt: number }

export interface NewsPinItem { title: string; source: string; link: string; lang: 'en' | 'np'; publishedAt: number }
/** `items` holds the newest few; `total` counts every headline that names the town. */
export interface NewsPin { slug: string; name: string; lat: number; lon: number; total: number; items: NewsPinItem[] }

/** How far back the layer reaches. */
export const NEWS_PIN_HOURS = 48;
/** Headlines kept per town, newest first. */
export const NEWS_PIN_ITEMS = 12;

const TOWNS = new Map(nepalTowns().map((t) => [t.slug, t]));
const TOWN_SLUGS: ReadonlySet<string> = new Set(TOWNS.keys());

function isWebLink(s: string): boolean {
  try { return /^https?:$/.test(new URL(s).protocol); } catch { return false; }
}

/** The same story syndicated twice reads the same once case, spaces and punctuation are set aside. */
function sameTitle(s: string): string {
  return s.normalize('NFC').toLowerCase().replace(/[\s\p{P}]+/gu, '');
}

/** Towns named by headlines of the last `hours`, the one with the newest headline first. */
export function newsPins(news: NewsIn[], now: number, hours = NEWS_PIN_HOURS): NewsPin[] {
  const byTown = new Map<string, NewsPin>();
  const seen = new Set<string>();
  // A feed that dates a story in the future is not trusted to be recent.
  const recent = news.filter((n) => n.publishedAt <= now + 3_600_000 && now - n.publishedAt <= hours * 3_600_000);
  for (const n of recent.sort((a, b) => b.publishedAt - a.publishedAt)) {
    if (!isWebLink(n.link) || !n.title.trim()) continue;
    const place = placeInHeadline(n.title, TOWN_SLUGS);
    const town = place ? TOWNS.get(place.slug) : undefined;
    if (!town) continue;
    const key = `${town.slug}:${sameTitle(n.title)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const pin = byTown.get(town.slug) ?? { slug: town.slug, name: town.name, lat: town.lat, lon: town.lon, total: 0, items: [] };
    pin.total++;
    if (pin.items.length < NEWS_PIN_ITEMS) {
      pin.items.push({ title: n.title.trim(), source: n.sourceName, link: n.link, lang: n.lang, publishedAt: n.publishedAt });
    }
    byTown.set(town.slug, pin);
  }
  return [...byTown.values()];
}

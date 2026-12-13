/**
 * The map's "News" layer: recent headlines at the town they name. Server only (the town tables and
 * the headline matcher stay out of the map bundle); the browser half is `news-layer.ts`.
 *
 * A headline is placed by its words (`placeInHeadline`, the rule the "Happening now" cards use), so
 * a pin says a story names the place, not that it happened there. A town is the better answer: a headline
 * naming a district and a town goes to the town. One naming only a district (Rasuwa, Mustang) gets a pin
 * for the district, at a point inside it (`news-names.json`, written by scripts/data/build-district-names.ts),
 * and says the pin marks the district, not a place in it.
 */
import { nepalTowns } from '../nepal-cities';
import DISTRICT_NAMES from '../districts/news-names.json';
import { englishNameRe, nepaliNameRe, placeInHeadline } from './spotlight';

export interface NewsIn { link: string; sourceName: string; lang: 'en' | 'np'; title: string; publishedAt: number }

export interface NewsPinItem { title: string; source: string; link: string; lang: 'en' | 'np'; publishedAt: number }
/** `items` holds the newest few; `total` counts every headline that names the town. */
export interface NewsPin {
  kind: 'town' | 'district';
  slug: string; name: string; lat: number; lon: number;
  /** The place's own page. */
  href: string;
  total: number; items: NewsPinItem[];
}

/** How far back the layer reaches. */
export const NEWS_PIN_HOURS = 48;
/** Headlines kept per town, newest first. */
export const NEWS_PIN_ITEMS = 12;

const TOWNS = new Map(nepalTowns().map((t) => [t.slug, t]));
const TOWN_SLUGS: ReadonlySet<string> = new Set(TOWNS.keys());

type District = (typeof DISTRICT_NAMES.districts)[number];
const DISTRICTS = DISTRICT_NAMES.districts.flatMap((d) => [
  ...d.en.map((n) => ({ d, re: englishNameRe(n) })),
  ...d.ne.map((n) => ({ d, re: nepaliNameRe(n) })),
]);
/**
 * District names that, with these words before or after them, are something else: the Gurkhas and the
 * Gorkha Janmukti Morcha, the football club Manang Marshyangdi, the politician Parbat Gurung, the car.
 */
const NOT_THE_DISTRICT: Record<string, { before?: RegExp; after?: RegExp }> = {
  gorkha: {
    before: /(?:british|indian|ex-|ब्रिटिश|भारतीय)\s*$/i,
    after: /^[\s-]*(?:soldiers?|recruit\w*|regiments?|rifles?|brigade|veterans?|pensions?|welfare|lahure|janmukti|morcha|brewery|सैनिक|भर्ती|पल्टन|राइफल्स|पूर्वसैनिक|पेन्सन|लाहुरे|जनमुक्ति)/i,
  },
  manang: { after: /^\s*(?:marshyangdi|मर्स्याङ्दी|मर्स्याङदी)/i },
  parbat: { after: /^\s*gurung/i },
  mustang: { before: /ford\s*$/i },
};

/** The district a headline names, if any: the first one mentioned. */
export function districtInHeadline(title: string): District | null {
  let best: { d: District; at: number } | null = null;
  for (const { d, re } of DISTRICTS) {
    const m = re.exec(title);
    if (!m || (best && m.index >= best.at)) continue;
    const not = NOT_THE_DISTRICT[d.slug];
    if (not?.before?.test(title.slice(0, m.index)) || not?.after?.test(title.slice(m.index + m[0].length))) continue;
    best = { d, at: m.index };
  }
  return best?.d ?? null;
}

/** Where a headline goes on the map: the town it names, or else the district. */
function placeOf(title: string): Omit<NewsPin, 'total' | 'items'> | null {
  const town = TOWNS.get(placeInHeadline(title, TOWN_SLUGS)?.slug ?? '');
  const d = districtInHeadline(title);
  // The capital is taken only when no other town is named (it is where half the stories are written), so a
  // district outside the valley outranks it: "Rasuwa flood victims protest in Kathmandu" is Rasuwa's story.
  const outranks = town?.slug === 'kathmandu' && d && !VALLEY.has(d.slug);
  if (town && !outranks) return { kind: 'town', slug: town.slug, name: town.name, lat: town.lat, lon: town.lon, href: `/city/${town.slug}` };
  return d ? { kind: 'district', slug: d.slug, name: d.name, lat: d.lat, lon: d.lon, href: `/district/${d.slug}` } : null;
}

const VALLEY = new Set(['kathmandu', 'lalitpur', 'bhaktapur']);

function isWebLink(s: string): boolean {
  try { return /^https?:$/.test(new URL(s).protocol); } catch { return false; }
}

/** The same story syndicated twice reads the same once case, spaces and punctuation are set aside. */
function sameTitle(s: string): string {
  return s.normalize('NFC').toLowerCase().replace(/[\s\p{P}]+/gu, '');
}

/**
 * Where a headline goes on the map, for the "Happening now" cards: the same answer the News layer gives,
 * a town or a district ("Rasuwa district"), or null.
 */
export function placeHeadline(title: string): { key: string; name: string; lat: number; lon: number } | null {
  const p = placeOf(title);
  return p ? { key: `${p.kind}:${p.slug}`, name: p.kind === 'district' ? `${p.name} district` : p.name, lat: p.lat, lon: p.lon } : null;
}

/** Places named by headlines of the last `hours`, the one with the newest headline first. */
export function newsPins(news: NewsIn[], now: number, hours = NEWS_PIN_HOURS): NewsPin[] {
  const byTown = new Map<string, NewsPin>();
  const seen = new Set<string>();
  // A feed that dates a story in the future is not trusted to be recent.
  const recent = news.filter((n) => n.publishedAt <= now + 3_600_000 && now - n.publishedAt <= hours * 3_600_000);
  for (const n of recent.sort((a, b) => b.publishedAt - a.publishedAt)) {
    if (!isWebLink(n.link) || !n.title.trim()) continue;
    const place = placeOf(n.title);
    if (!place) continue;
    const at = `${place.kind}:${place.slug}`;
    const key = `${at}:${sameTitle(n.title)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const pin = byTown.get(at) ?? { ...place, total: 0, items: [] };
    pin.total++;
    if (pin.items.length < NEWS_PIN_ITEMS) {
      pin.items.push({ title: n.title.trim(), source: n.sourceName, link: n.link, lang: n.lang, publishedAt: n.publishedAt });
    }
    byTown.set(at, pin);
  }
  return [...byTown.values()];
}

import { BS_MONTHS, LAST_PUBLISHED_BS_YEAR, monthPath } from './calendar/bs';
import { FESTIVALS } from './festivals';
import { ALL_CITIES, DIASPORA_CITIES } from './nepal-cities';
import { CURRENCY_PAGES } from './forex-pages';
import { allPairPaths } from './distances';
import { TREKS } from './treks';
import { DISTRICTS, PROVINCE_LIST } from './districts';
import { HOR, LOCAL, PA, localHeadHref } from './elections';
import { allOffices } from './offices';

export interface SitemapPath {
  path: string;
  changeFrequency: 'daily' | 'weekly' | 'monthly';
  priority: number;
}

const DATASETS = ['forex', 'gold', 'vegetables', 'fuel', 'air', 'weather', 'earthquakes', 'fires', 'rivers', 'economy', 'society', 'population', 'hospitals', 'neighbours', 'tourism', 'schools'];

/**
 * Every public page whose address is known without the database: the
 * sections, each dataset, each trek, each festival, each city and each district. Sign-in and member
 * pages are deliberately absent.
 */
export function staticSitemapPaths(): SitemapPath[] {
  return [
    { path: '/', changeFrequency: 'daily', priority: 1 },
    { path: '/data', changeFrequency: 'daily', priority: 0.95 },
    { path: '/data/sources', changeFrequency: 'monthly', priority: 0.6 },
    { path: '/data/week', changeFrequency: 'daily', priority: 0.8 },
    { path: '/data/earthquakes/2015', changeFrequency: 'monthly', priority: 0.6 },
    { path: '/map', changeFrequency: 'weekly', priority: 0.9 },
    ...DATASETS.map((slug) => ({
      path: `/data/${slug}`,
      changeFrequency: (slug === 'economy' || slug === 'society' || slug === 'population' || slug === 'tourism' || slug === 'schools' || slug === 'hospitals' || slug === 'neighbours' ? 'monthly' : 'daily') as 'monthly' | 'daily',
      priority: 0.9,
    })),
    ...['news', 'festivals', 'voices', 'diaspora', 'embassies', 'cities', 'districts'].map((section) => ({
      path: `/${section}`, changeFrequency: 'daily' as const, priority: 0.85,
    })),
    { path: '/events', changeFrequency: 'daily', priority: 0.8 },
    { path: '/places', changeFrequency: 'daily', priority: 0.8 },
    { path: '/treks', changeFrequency: 'weekly', priority: 0.85 },
    { path: '/photos', changeFrequency: 'daily', priority: 0.6 },
    { path: '/whats-on', changeFrequency: 'daily', priority: 0.9 },
    { path: '/sights', changeFrequency: 'monthly', priority: 0.8 },
    { path: '/calendar', changeFrequency: 'daily', priority: 0.9 },
    { path: '/holidays', changeFrequency: 'weekly', priority: 0.85 },
    ...CURRENCY_PAGES.map((c) => ({ path: `/data/forex/${c.slug}`, changeFrequency: 'daily' as const, priority: 0.8 })),
    { path: '/distance', changeFrequency: 'monthly', priority: 0.8 },
    { path: '/districts/compare', changeFrequency: 'monthly', priority: 0.6 },
    ...allPairPaths(undefined, { roadOnly: true }).map((path) => ({ path, changeFrequency: 'monthly' as const, priority: 0.6 })),
    { path: '/time', changeFrequency: 'monthly', priority: 0.85 },
    ...DIASPORA_CITIES.map((c) => ({ path: `/time/${c.slug}`, changeFrequency: 'monthly' as const, priority: 0.7 })),
    { path: '/date-converter', changeFrequency: 'monthly', priority: 0.85 },
    { path: '/land-converter', changeFrequency: 'monthly', priority: 0.8 },
    { path: '/map-your-data', changeFrequency: 'monthly', priority: 0.7 },
    { path: '/coordinates-to-places', changeFrequency: 'monthly', priority: 0.7 },
    { path: '/data/map-layers', changeFrequency: 'monthly', priority: 0.7 },
    { path: '/names', changeFrequency: 'monthly', priority: 0.7 },
    { path: '/tools', changeFrequency: 'monthly', priority: 0.8 },
    { path: '/sun', changeFrequency: 'monthly', priority: 0.6 },
    { path: '/number-in-words', changeFrequency: 'monthly', priority: 0.6 },
    { path: '/embed', changeFrequency: 'monthly', priority: 0.5 },
    // The published year and the one before it, month by month; older months are reached from these.
    ...[LAST_PUBLISHED_BS_YEAR, LAST_PUBLISHED_BS_YEAR - 1].flatMap((year) => [
      { path: `/calendar/${year}`, changeFrequency: 'monthly' as const, priority: 0.7 },
      ...BS_MONTHS.map((_, month) => ({ path: monthPath(year, month), changeFrequency: 'monthly' as const, priority: 0.7 })),
    ]),
    ...TREKS.map((t) => ({ path: `/treks/${t.slug}`, changeFrequency: 'monthly' as const, priority: 0.75 })),
    ...FESTIVALS.map((f) => ({ path: `/festival/${f.slug}`, changeFrequency: 'weekly' as const, priority: 0.75 })),
    ...ALL_CITIES.map((c) => ({ path: `/city/${c.slug}`, changeFrequency: 'daily' as const, priority: 0.7 })),
    ...DISTRICTS.map((d) => ({ path: `/district/${d.slug}`, changeFrequency: 'monthly' as const, priority: 0.7 })),
    ...['/elections', '/elections/house-2026', '/elections/local-2022', '/elections/provincial-2022', '/elections/house-2026/members', '/elections/local-2022/mayors-and-chairs', '/offices', '/government', '/government/prime-ministers', '/government/provinces'].map((path) => ({ path, changeFrequency: 'monthly' as const, priority: 0.8 })),
    ...HOR.constituencies.map((c) => ({ path: `/elections/house-2026/${c.slug}`, changeFrequency: 'monthly' as const, priority: 0.6 })),
    ...PA.constituencies.map((c) => ({ path: `/elections/provincial-2022/${c.slug}`, changeFrequency: 'yearly' as const, priority: 0.5 })),
    ...LOCAL.levels.map((l) => ({ path: `/elections/local-2022/${l.slug}`, changeFrequency: 'monthly' as const, priority: 0.5 })),
    ...Object.entries(HOR.who).map(([id, [, name]]) => ({ path: `/candidates/${name || 'candidate'}-h${id}`, changeFrequency: 'monthly' as const, priority: 0.4 })),
    ...LOCAL.levels.flatMap((l) => l.heads.map((h) => ({ path: localHeadHref(h), changeFrequency: 'monthly' as const, priority: 0.4 }))),
    // Every office; ward chairs' own pages are reached from their office (their names are not in the worker's bundle).
    // Named offices are left out (noindex until a holder is recorded, which the sitemap cannot know), and so are the
    // 6,743 ward chairs' offices (noindex: a name and a vote count each, too thin for search).
    ...allOffices().filter((o) => o.ref.kind !== 'named' && o.ref.kind !== 'ward-chair').map((o) => ({ path: o.href, changeFrequency: 'monthly' as const, priority: 0.5 })),
    { path: '/about', changeFrequency: 'monthly' as const, priority: 0.4 },
    { path: '/privacy', changeFrequency: 'monthly' as const, priority: 0.3 },
    ...PROVINCE_LIST.map((p) => ({ path: `/province/${p.slug}`, changeFrequency: 'monthly' as const, priority: 0.75 })),
  ];
}

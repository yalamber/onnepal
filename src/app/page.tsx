import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getPublishedVoices, type VoiceListItem } from '@/lib/db/queries/voices';
import { getNews, getNumbers, type NewsItem, type NumbersSnapshot } from '@/lib/db/queries/daily';
import { getKalimati, getQuakes, getFuelCached, getFiresCached, type KalimatiSnapshot, type QuakesSnapshot } from '@/lib/db/queries/open-data';
import { bsToday } from '@/lib/bs-date';
import { getFestivalHint } from '@/lib/festivals';
import { HEADLINE_STAPLES } from '@/lib/open-data';
import { HomeShell } from '@/components/home/home-shell';
import { HomePanel, type HomePanelData } from '@/components/home/home-panel';
import { buildMapStories } from '@/lib/home/map-stories';

export const revalidate = 60;

/** Headlines for the panel: alternate English and Nepali so neither crowds the other out. */
function interleaveByLang(items: NewsItem[], take: number): NewsItem[] {
  const en = items.filter((i) => i.lang === 'en');
  const np = items.filter((i) => i.lang === 'np');
  const out: NewsItem[] = [];
  let e = 0;
  let n = 0;
  while (out.length < take && (e < en.length || n < np.length)) {
    if (e < en.length) out.push(en[e++]);
    if (out.length < take && n < np.length) out.push(np[n++]);
  }
  return out;
}

/**
 * The homepage is the map, with today's numbers beside it. The panel is
 * rendered here on the server from cached snapshots only (never blocking on
 * an upstream API; the cron keeps them fresh); the map loads in the browser.
 */
export default async function HomePage() {
  const db = getDb(getD1Database());
  const now = new Date();

  const [numbersSnap, kalimati, quakes, newsItems, guides, fuel, fires, voices] = await Promise.all([
    getNumbers(db).catch((e) => { console.error('[home] numbers failed', e); return null as NumbersSnapshot | null; }),
    getKalimati(db).catch((e) => { console.error('[home] kalimati failed', e); return null as KalimatiSnapshot | null; }),
    getQuakes(db).catch((e) => { console.error('[home] quakes failed', e); return null as QuakesSnapshot | null; }),
    getNews(db, { limit: 40 }).catch((e) => { console.error('[home] news failed', e); return [] as NewsItem[]; }),
    getPublishedVoices(db, { category: 'Guide', limit: 3 }).catch((e) => { console.error('[home] guides failed', e); return [] as VoiceListItem[]; }),
    getFuelCached(db).catch((e) => { console.error('[home] fuel failed', e); return null; }),
    getFiresCached(db).catch((e) => { console.error('[home] fires failed', e); return null; }),
    getPublishedVoices(db, { limit: 20 }).catch((e) => { console.error('[home] voices failed', e); return [] as VoiceListItem[]; }),
  ]);

  const ktmFuel = fuel?.depots.find((d) => d.depot === 'Kathmandu')?.prices;
  const veg = ([['Tomato', HEADLINE_STAPLES.tomato], ['Potato', HEADLINE_STAPLES.potato], ['Onion', HEADLINE_STAPLES.onion]] as const)
    .flatMap(([label, key]) => {
      const row = kalimati?.rows.find((r) => r.nameEn === key);
      return row ? [{ label, avg: row.avg }] : [];
    });
  const latestQuake = quakes?.quakes[0] ?? null;

  const data: HomePanelData = {
    now,
    bs: bsToday(now),
    festival: getFestivalHint(now),
    numbers: numbersSnap?.numbers ?? null,
    fuel: ktmFuel ? { petrol: ktmFuel.petrol, diesel: ktmFuel.diesel, lpg: ktmFuel.lpg } : null,
    veg,
    quakes: quakes
      ? { count: quakes.quakes.length, latest: latestQuake ? { mag: latestQuake.mag, place: latestQuake.place, timeMs: latestQuake.timeMs } : null }
      : null,
    fires24h: fires ? fires.hotspots.filter((h) => now.getTime() - h.timeMs < 86_400_000).length : null,
    // The panel's headlines come from the newest twelve, as before; the map looks further back for ones that name a place.
    news: interleaveByLang(newsItems.slice(0, 12), 6),
    guides,
  };

  // What the map points at: the same snapshots, placed where they happened.
  const stories = buildMapStories({ now: now.getTime(), quakes: quakes?.quakes ?? [], hotspots: fires?.hotspots ?? [], news: newsItems, voices });

  return (
    <main>
      <a
        href="#today"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:bg-gray-950 focus:text-white focus:px-4 focus:py-2 focus:rounded-lg focus:text-sm"
      >
        Skip to today&rsquo;s numbers
      </a>
      <HomeShell stories={stories}>
        <HomePanel data={data} />
      </HomeShell>
    </main>
  );
}

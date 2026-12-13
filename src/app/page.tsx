import type { Metadata } from 'next';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getPublishedVoices, type VoiceListItem } from '@/lib/db/queries/voices';
import { getNews, getNumbers, type NewsItem, type NumbersSnapshot } from '@/lib/db/queries/daily';
import { getKalimati, getQuakes, getFuelCached, getFiresCached, getNepalWeatherCached, getRiversCached, getUsdHistoryCached, getGoldHistoryCached, type KalimatiSnapshot, type QuakesSnapshot } from '@/lib/db/queries/open-data';
import { riverToday } from '@/lib/rivers';
import { riverRows } from '@/lib/rivers/rows';
import { bsToday } from '@/lib/bs-date';
import { getFestivalHint } from '@/lib/festivals';
import { HEADLINE_STAPLES } from '@/lib/open-data';
import { HomeShell } from '@/components/home/home-shell';
import { HomePanel, type HomePanelData } from '@/components/home/home-panel';
import { shortChange, weekChange } from '@/lib/week';
import { kathmanduToday } from '@/lib/calendar/bs';
import { buildSpotlights, type Spotlight } from '@/lib/map/spotlight';
import { placeHeadline } from '@/lib/map/news-pins';

export const metadata: Metadata = { alternates: { canonical: 'https://onnepal.com' } };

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
  const today = kathmanduToday(now);

  const [numbersSnap, kalimati, quakes, newsItems, guides, fuel, fires, recentVoices, nepalWeather, rivers, usdDays, goldDays] = await Promise.all([
    getNumbers(db).catch((e) => { console.error('[home] numbers failed', e); return null as NumbersSnapshot | null; }),
    getKalimati(db).catch((e) => { console.error('[home] kalimati failed', e); return null as KalimatiSnapshot | null; }),
    getQuakes(db).catch((e) => { console.error('[home] quakes failed', e); return null as QuakesSnapshot | null; }),
    getNews(db, { limit: 80 }).catch((e) => { console.error('[home] news failed', e); return [] as NewsItem[]; }),
    getPublishedVoices(db, { category: 'Guide', limit: 3 }).catch((e) => { console.error('[home] guides failed', e); return [] as VoiceListItem[]; }),
    getFuelCached(db).catch((e) => { console.error('[home] fuel failed', e); return null; }),
    getFiresCached(db).catch((e) => { console.error('[home] fires failed', e); return null; }),
    getPublishedVoices(db, { limit: 20 }).catch((e) => { console.error('[home] voices failed', e); return [] as VoiceListItem[]; }),
    getNepalWeatherCached(db).catch((e) => { console.error('[home] weather failed', e); return null; }),
    getRiversCached(db).catch((e) => { console.error('[home] rivers failed', e); return null; }),
    getUsdHistoryCached(db).catch((e) => { console.error('[home] usd history failed', e); return []; }),
    getGoldHistoryCached(db).catch((e) => { console.error('[home] gold history failed', e); return []; }),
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
    // How the dollar and the metals moved in a week, from the stored histories; nothing when they are stale.
    week: {
      usd: shortChange(weekChange(usdDays.map((p) => ({ day: p.date, value: p.sell })), today)),
      gold: shortChange(weekChange(goldDays.map((p) => ({ day: p.day, value: p.tola })), today)),
      silver: shortChange(weekChange(goldDays.flatMap((p) => (p.silver == null ? [] : [{ day: p.day, value: p.silver }])), today)),
    },
    news: interleaveByLang(newsItems, 6),
    guides,
  };

  // What the map shows popping up: recent things that have a place.
  // Never let it take the homepage down: no cards is better than no page.
  let spotlights: Spotlight[] = [];
  try {
    spotlights = buildSpotlights(
      {
        quakes: quakes?.quakes ?? [], hotspots: fires?.hotspots ?? [], news: newsItems, voices: recentVoices,
        // Headlines go where the News layer puts them: a town, or else the district they name.
        placeNews: placeHeadline,
        weather: nepalWeather ? { places: nepalWeather.places, fetchedAt: nepalWeather.fetchedAt } : null,
        // Only rivers with a high flow in the forecast become cards: in the dry months, none.
        rivers: riverRows(rivers?.flows, riverToday(now)).map(({ point, summary }) => ({
          id: point.id, river: point.river, place: point.place, lat: point.lat, lon: point.lon, date: summary.date,
          level: summary.outlook?.level ?? null, text: summary.outlook?.text ?? null,
        })),
      },
      now.getTime(),
    );
  } catch (e) {
    console.error('[home] spotlights failed', e);
  }

  return (
    <main>
      <a
        href="#today"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:bg-gray-950 focus:text-white focus:px-4 focus:py-2 focus:rounded-lg focus:text-sm"
      >
        Skip to today&rsquo;s numbers
      </a>
      <HomeShell spotlights={spotlights}>
        <HomePanel data={data} />
      </HomeShell>
    </main>
  );
}

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getPublishedVoices, type VoiceListItem } from '@/lib/db/queries/voices';
import { getNews, getNumbers, type NewsItem, type NumbersSnapshot } from '@/lib/db/queries/daily';
import { getKalimati, getQuakes, getFuelCached, type KalimatiSnapshot, type QuakesSnapshot } from '@/lib/db/queries/open-data';
import { bsToday } from '@/lib/bs-date';
import { getFestivalHint, countdownLabel } from '@/lib/festivals';
import { HEADLINE_STAPLES } from '@/lib/open-data';
import { NepalNumbers } from '@/components/home/nepal-numbers';
import { NewsDigest } from '@/components/home/news-digest';

export const revalidate = 60;

const DATASETS = [
  { slug: 'forex', title: 'Exchange rates', blurb: 'NRB reference rates, 12 currencies, 30-day trends.' },
  { slug: 'gold', title: 'Gold & silver', blurb: 'Per tola, as the bazaar prices from it.' },
  { slug: 'vegetables', title: 'Vegetable prices', blurb: 'Kalimati wholesale, 100+ commodities, daily.' },
  { slug: 'earthquakes', title: 'Earthquakes', blurb: 'M4+ in and around Nepal, last 90 days.' },
  { slug: 'air', title: 'Air quality', blurb: 'AQI across 17 cities; Kathmandu’s 3-month trend.' },
  { slug: 'fuel', title: 'Fuel prices', blurb: 'NOC petrol, diesel, LPG by depot, with every revision.' },
  { slug: 'weather', title: 'Weather', blurb: '7-day forecast for 17 cities, Terai to Khumbu.' },
  { slug: 'fires', title: 'Fire hotspots', blurb: 'Satellite-detected fires inside Nepal, last 7 days.' },
  { slug: 'economy', title: 'Economy', blurb: 'GDP, inflation, remittances — World Bank, since 2000.' },
];

export default async function HomePage() {
  const db = getDb(getD1Database());
  const now = new Date();

  // Cached snapshots only — never block the homepage on upstream APIs; the
  // cron and SWR paths keep these fresh.
  const [numbersSnap, kalimati, quakes, newsItems, guides, fuel] = await Promise.all([
    getNumbers(db).catch((e) => { console.error('[home] numbers failed', e); return null as NumbersSnapshot | null; }),
    getKalimati(db).catch((e) => { console.error('[home] kalimati failed', e); return null as KalimatiSnapshot | null; }),
    getQuakes(db).catch((e) => { console.error('[home] quakes failed', e); return null as QuakesSnapshot | null; }),
    getNews(db, { limit: 12 }).catch((e) => { console.error('[home] news failed', e); return [] as NewsItem[]; }),
    getPublishedVoices(db, { category: 'Guide', limit: 3 }).catch((e) => { console.error('[home] guides failed', e); return [] as VoiceListItem[]; }),
    getFuelCached(db).catch((e) => { console.error('[home] fuel failed', e); return null; }),
  ]);
  const petrol = fuel?.depots.find((d) => d.depot === 'Kathmandu')?.prices.petrol;

  const bs = bsToday(now);
  const festival = getFestivalHint(now);

  // Extra headline chips beyond the numbers strip: a veg staple and, when
  // recent and sizable, the latest quake.
  const tomato = kalimati?.rows.find((r) => r.nameEn === HEADLINE_STAPLES.tomato);
  const potato = kalimati?.rows.find((r) => r.nameEn === HEADLINE_STAPLES.potato);
  const recentQuake = quakes?.quakes.find(
    (q) => q.mag >= 4.5 && now.getTime() - q.timeMs < 7 * 86_400_000,
  );

  return (
    <main>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:bg-gray-950 focus:text-white focus:px-4 focus:py-2 focus:rounded-lg focus:text-sm"
      >
        Skip to content
      </a>
      <div id="main-content">
        <div className="page-hero">
          <div className="t-eyebrow"><span className="dot" /> Nepal&rsquo;s open data portal · खुला तथ्याङ्क</div>
          <h1 className="page-hero-title">Nepal, <em>in numbers.</em></h1>
          <p className="page-hero-sub">
            The rupee rate, the gold price, what tomatoes cost at Kalimati, the air over
            Kathmandu, the ground underneath — live, attributed, and open to everyone.
          </p>
          {bs && (
            <p className="t-meta mt-4">
              Today: <span className="t-deva text-[var(--ink-700)]">{bs.np}</span>
              <span className="ml-1">({bs.en})</span>
              {festival && (
                <> · {festival.festival.emoji} <Link href={`/festival/${festival.festival.slug}`} className="underline underline-offset-4 text-[var(--accent)]">{festival.festival.name}</Link> {countdownLabel(festival).toLowerCase()}</>
              )}
            </p>
          )}

          <div className="mt-6">
            <NepalNumbers snapshot={numbersSnap} bs={null} />
            {(tomato || potato || petrol || recentQuake) && (
              <div className="nn-strip mt-2" role="list" aria-label="More of today's numbers">
                {tomato && (
                  <Link href="/data/vegetables" className="nn-chip" title={`Kalimati wholesale avg — ${tomato.name}`}>
                    <span className="nn-chip-label">Tomato · kg</span>
                    <span className="nn-chip-value">रू {tomato.avg.toFixed(0)}</span>
                  </Link>
                )}
                {potato && (
                  <Link href="/data/vegetables" className="nn-chip" title={`Kalimati wholesale avg — ${potato.name}`}>
                    <span className="nn-chip-label">Potato · kg</span>
                    <span className="nn-chip-value">रू {potato.avg.toFixed(0)}</span>
                  </Link>
                )}
                {petrol != null && (
                  <Link href="/data/fuel" className="nn-chip" title="Nepal Oil Corporation retail price, Kathmandu">
                    <span className="nn-chip-label">Petrol · litre</span>
                    <span className="nn-chip-value">रू {petrol.toFixed(0)}</span>
                  </Link>
                )}
                {recentQuake && (
                  <Link href="/data/earthquakes" className="nn-chip" title={recentQuake.place}>
                    <span className="nn-chip-label">Quake · M{recentQuake.mag.toFixed(1)}</span>
                    <span className="nn-chip-value">{recentQuake.place.split(',')[0]}</span>
                  </Link>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="page-shell pb-24 space-y-16">
          {/* Dataset catalog */}
          <section>
            <div className="flex items-baseline justify-between mb-4">
              <h2 className="t-eyebrow">Live datasets</h2>
              <Link href="/data" className="t-meta underline underline-offset-4">The full catalog →</Link>
            </div>
            <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {DATASETS.map((d) => (
                <li key={d.slug}>
                  <Link
                    href={`/data/${d.slug}`}
                    className="flex items-start justify-between gap-3 p-5 h-full rounded-[var(--r-md)] border border-[var(--ink-200)] bg-[var(--paper)] hover:border-[var(--ink-900)] transition-colors group"
                  >
                    <span>
                      <span className="t-display block" style={{ fontSize: 20 }}>{d.title}</span>
                      <span className="text-[var(--ink-500)] text-sm mt-1.5 block">{d.blurb}</span>
                    </span>
                    <ArrowRight className="h-4 w-4 text-[var(--ink-300)] group-hover:text-[var(--accent)] shrink-0 mt-1.5 transition-colors" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          {/* News from the portals */}
          <section>
            <NewsDigest items={newsItems} />
          </section>

          {/* Guides + diaspora */}
          {guides.length > 0 && (
            <section>
              <div className="flex items-baseline justify-between mb-4">
                <h2 className="t-eyebrow">Guides · paperwork, decoded</h2>
                <Link href="/diaspora" className="t-meta underline underline-offset-4">The diaspora hub →</Link>
              </div>
              <ul className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {guides.map((g) => (
                  <li key={g.id}>
                    <Link
                      href={`/voices/${g.slug}`}
                      className="block p-5 h-full rounded-[var(--r-md)] border border-[var(--ink-200)] bg-[var(--paper)] hover:border-[var(--ink-900)] transition-colors"
                    >
                      <span className="pill pill-teal">Guide</span>
                      <span className="t-display block mt-2" style={{ fontSize: 19, lineHeight: 1.25 }}>{g.title}</span>
                      {g.excerpt && <span className="t-meta block mt-1.5 line-clamp-2">{g.excerpt}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Agents */}
          <section className="rounded-[var(--r-lg)] border border-[var(--ink-200)] p-8">
            <h2 className="t-display" style={{ fontSize: 22 }}>Built for people <em>and</em> agents.</h2>
            <p className="text-[var(--ink-700)] mt-2 max-w-2xl">
              Every dataset is served as attributed JSON — <code className="text-sm">/api/data/&lt;dataset&gt;</code>,
              or <code className="text-sm">/api/nepal-now</code> for today&rsquo;s headline numbers in one call.
              Docs for crawlers and agents at <a href="/llms.txt" className="text-[var(--accent)] underline underline-offset-4">/llms.txt</a>.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}

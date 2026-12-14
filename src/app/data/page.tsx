import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { getDb } from '@/lib/db';
import { getD1Database } from '@/lib/cloudflare';
import { getNumbers } from '@/lib/db/queries/daily';
import { getKalimati, getQuakes, getFuelCached, getNepalWeatherCached, getEconomyCached, getFiresCached, getRiversCached, getSocietyCached, getNeighboursCached } from '@/lib/db/queries/open-data';
import { DATASET_SOURCES } from '@/lib/open-data';
import { TOOLS } from '@/lib/tools';

export const metadata: Metadata = {
  alternates: { canonical: 'https://onnepal.com/data' },
  title: 'Nepal Open Data',
  description:
    'Live open datasets for Nepal: NRB exchange rates, gold, Kalimati vegetable prices, fuel prices, earthquakes, fire hotspots, air quality, weather and World Bank indicators — plus the festival calendar and embassy directory. Attributed, linked, and served as JSON for agents.',
};

export const revalidate = 300;

function freshness(fetchedAt: number | undefined | null): string {
  if (!fetchedAt) return 'awaiting first fetch';
  const mins = Math.round((Date.now() - fetchedAt) / 60000);
  if (mins < 2) return 'updated just now';
  if (mins < 60) return `updated ${mins} min ago`;
  const hrs = Math.round(mins / 60);
  return `updated ${hrs} h ago`;
}

export default async function DataCatalogPage() {
  const db = getDb(getD1Database());
  const [numbers, kalimati, quakes, fuel, weather, economy, fires, rivers, society, neighbours] = await Promise.all([
    getNumbers(db).catch(() => null),
    getKalimati(db).catch(() => null),
    getQuakes(db).catch(() => null),
    getFuelCached(db).catch(() => null),
    getNepalWeatherCached(db).catch(() => null),
    getEconomyCached(db).catch(() => null),
    getFiresCached(db).catch(() => null),
    getRiversCached(db).catch(() => null),
    getSocietyCached(db).catch(() => null),
    getNeighboursCached(db).catch(() => null),
  ]);

  const live = [
    { slug: 'forex', title: 'Exchange rates', blurb: 'NRB reference rates for 17 currencies, a page for each, with trends.', fetchedAt: numbers?.fetchedAt },
    { slug: 'gold', title: 'Gold & silver', blurb: 'Fine gold and silver per tola, as the bazaar prices from it.', fetchedAt: numbers?.fetchedAt },
    { slug: 'vegetables', title: 'Vegetable prices', blurb: `Kalimati wholesale table — ${kalimati?.rows.length ?? '100+'} commodities, daily.`, fetchedAt: kalimati?.fetchedAt },
    { slug: 'earthquakes', title: 'Earthquakes', blurb: 'M4+ events in and around Nepal, last 90 days.', fetchedAt: quakes?.fetchedAt },
    { slug: 'air', title: 'Air quality', blurb: 'AQI and PM2.5 across 17 cities; Kathmandu’s 3-month daily trend.', fetchedAt: numbers?.fetchedAt },
    { slug: 'fuel', title: 'Fuel prices', blurb: 'NOC petrol, diesel, kerosene, LPG and jet fuel by depot, with every revision.', fetchedAt: fuel?.fetchedAt },
    { slug: 'weather', title: 'Weather', blurb: 'Now and 7-day forecast for 17 cities, Terai to Khumbu.', fetchedAt: weather?.fetchedAt },
    { slug: 'fires', title: 'Fire hotspots', blurb: 'Satellite-detected fires inside Nepal, last 7 days, mapped.', fetchedAt: fires?.fetchedAt },
    { slug: 'rivers', title: 'River flow', blurb: 'Modelled flow on 20 rivers, against the usual for the time of year, and the week ahead.', fetchedAt: rivers?.fetchedAt },
    { slug: 'society', title: 'Health, schools, land', blurb: 'Child deaths, literacy, water, women in work, forest and more since 2000.', fetchedAt: society?.fetchedAt },
    { slug: 'economy', title: 'Economy', blurb: 'GDP, inflation, remittances, population and more since 2000.', fetchedAt: economy?.fetchedAt },
    { slug: 'neighbours', title: 'Nepal and its neighbours', blurb: 'Nepal beside India, China and the other SAARC countries on eight World Bank figures.', fetchedAt: neighbours?.fetchedAt },
  ];

  const reference = [
    { href: '/data/tourism', title: 'Tourist arrivals', blurb: 'Visitors to Nepal every year since 1964, every month since 1995, and by nationality.' },
    { href: '/data/schools', title: 'Schools and students', blurb: 'Schools and enrolment by province each year since 2018, and schools in every district.' },
    { href: '/data/population', title: 'Population by district', blurb: 'People, density and age in all 77 districts: UNFPA’s 2023 projection.' },
    { href: '/festivals', title: 'Festival calendar', blurb: 'BS dates and countdowns for Nepal’s festivals.' },
    { href: '/embassies', title: 'Embassies & consulates', blurb: 'Every Nepali mission abroad, with official links.' },
    { href: '/data/hospitals', title: 'Hospitals', blurb: 'Hospitals by district, each linked to its place on the map.' },
    { href: '/districts', title: 'Districts', blurb: 'All 77 districts and the seven provinces, each with a map, its local levels and its numbers.' },
    { href: '/cities', title: 'Cities', blurb: 'Nepal’s cities and the diaspora hubs we track.' },
  ];

  return (
    <main>
      <div className="page-hero">
        <div className="t-eyebrow"><span className="dot" /> Open data · खुला तथ्याङ्क</div>
        <h1 className="page-hero-title">Nepal, <em>in numbers.</em></h1>
        <p className="page-hero-sub">
          Live datasets refreshed through the day, each attributed and linked to its source
          of record — and every one served as JSON for agents and apps.
        </p>
      </div>

      <div className="page-shell pb-24 space-y-14">
        <p>
          <Link href="/data/week" className="t-meta underline underline-offset-4 text-[var(--accent)]">The week in numbers: how the dollar, gold, air and the rest moved in seven days →</Link>
        </p>

        <section>
          <h2 className="t-eyebrow mb-4">Live datasets</h2>
          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {live.map((d) => (
              <li key={d.slug}>
                <Link
                  href={`/data/${d.slug}`}
                  className="flex flex-col h-full p-5 rounded-[var(--r-md)] border border-[var(--ink-200)] bg-[var(--paper)] hover:border-[var(--ink-900)] transition-colors group"
                >
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="t-display" style={{ fontSize: 20 }}>{d.title}</h3>
                    <ArrowRight className="h-4 w-4 text-[var(--ink-300)] group-hover:text-[var(--accent)] shrink-0 mt-1.5 transition-colors" />
                  </div>
                  <p className="text-[var(--ink-500)] text-sm mt-1.5">{d.blurb}</p>
                  <p className="t-meta mt-auto pt-3">
                    {freshness(d.fetchedAt)} · {DATASET_SOURCES[d.slug].name}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="t-eyebrow mb-4">Reference datasets</h2>
          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {reference.map((d) => (
              <li key={d.href}>
                <Link
                  href={d.href}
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

        <section id="tools">
          <h2 className="t-eyebrow mb-4">Tools</h2>
          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {TOOLS.map((t) => (
              <li key={t.href}>
                <Link
                  href={t.href}
                  className="flex items-start justify-between gap-3 p-5 h-full rounded-[var(--r-md)] border border-[var(--ink-200)] bg-[var(--paper)] hover:border-[var(--ink-900)] transition-colors group"
                >
                  <span>
                    <span className="t-display block" style={{ fontSize: 20 }}>{t.title}</span>
                    <span className="text-[var(--ink-500)] text-sm mt-1.5 block">{t.blurb}</span>
                  </span>
                  <ArrowRight className="h-4 w-4 text-[var(--ink-300)] group-hover:text-[var(--accent)] shrink-0 mt-1.5 transition-colors" />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-[var(--r-lg)] border border-[var(--ink-200)] p-8">
          <h2 className="t-display" style={{ fontSize: 22 }}>For agents and builders</h2>
          <p className="text-[var(--ink-700)] mt-2 max-w-2xl">
            Every live dataset is served as JSON at <code className="text-sm">/api/data/&lt;dataset&gt;</code> with
            its source and license in the envelope, and <code className="text-sm">/api/nepal-now</code> bundles
            today&rsquo;s headline numbers in one call. Crawl-friendly docs live at{' '}
            <a href="/llms.txt" className="text-[var(--accent)] underline underline-offset-4">/llms.txt</a>. Every dataset can also be downloaded as a CSV file for a spreadsheet, from the line under its tables. The sources and licences are listed in{' '}
            <Link href="/data/sources" className="text-[var(--accent)] underline underline-offset-4">one table</Link>.
          </p>
        </section>
      </div>
    </main>
  );
}

import { currencyPath } from '@/lib/forex-pages';
import Link from 'next/link';
import { TOOLS } from '@/lib/tools';
import { TREKS } from '@/lib/treks';
import type { NumbersSnapshot, NewsItem } from '@/lib/db/queries/daily';
import type { VoiceListItem } from '@/lib/db/queries/voices';
import type { BsToday } from '@/lib/bs-date';
import { countdownLabel, type FestivalHint } from '@/lib/festivals';
import { aqiLabel } from '@/lib/nepal-data';
import { weatherLabel } from '@/lib/open-data';
import { relativeTime } from '@/lib/db/queries/homepage';
import { KATHMANDU, SUN_NOTE, sunMoonToday } from '@/lib/sun-moon';
import { kathmanduDayIso } from '@/lib/festivals';

/**
 * The homepage's "Today in Nepal" sheet, beside (or, on phones, over) the
 * map. Server-rendered so the day's numbers and headlines are in the first
 * response; the map loads after. Laid out as an almanac: one row per figure,
 * label left, value right. Every row is optional and drops out when its
 * source is down.
 */

export interface HomePanelData {
  now: Date;
  bs: BsToday | null;
  festival: FestivalHint | null;
  numbers: NumbersSnapshot['numbers'] | null;
  fuel: { petrol?: number; diesel?: number; lpg?: number } | null;
  veg: Array<{ label: string; avg: number }>;
  quakes: { count: number; latest: { mag: number; place: string; timeMs: number } | null } | null;
  fires24h: number | null;
  /** "down 0.6% since 5 Dec" for the dollar, gold and silver; null where there is no week of figures. */
  week?: { usd: string | null; gold: string | null; silver: string | null };
  news: NewsItem[];
  guides: VoiceListItem[];
}

const CURRENCIES: Array<[string, string]> = [
  ['USD', 'US dollar'], ['GBP', 'UK pound'], ['EUR', 'Euro'], ['AUD', 'Australian dollar'],
  ['AED', 'UAE dirham'], ['QAR', 'Qatari riyal'], ['MYR', 'Malaysian ringgit'],
];

const AQI_INK = { good: 'var(--evergreen-600)', moderate: 'var(--saffron-600)', bad: 'var(--crimson-600)' } as const;

const rs = (v: number, decimals = 0) =>
  `रू ${v.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;

function Row({ href, label, note, sub, value, valueStyle }: {
  href: string; label: string; note?: string; sub?: string | null; value: string; valueStyle?: React.CSSProperties;
}) {
  return (
    <li>
      <Link href={href} className="hp-row">
        <span className="hp-label">{label}{note && <span className="hp-note">{note}</span>}{sub && <span className="hp-sub">{sub}</span>}</span>
        <span className="hp-value" style={valueStyle}>{value}</span>
      </Link>
    </li>
  );
}

/** A row that is only a figure: nothing more to open. */
function PlainRow({ label, note, noteLang, value }: { label: string; note?: string; noteLang?: string; value: string }) {
  return (
    <li>
      <div className="hp-row hp-row-plain">
        <span className="hp-label">{label}{note && <span className={noteLang === 'ne' ? 'hp-note t-deva' : 'hp-note'} lang={noteLang}>{note}</span>}</span>
        <span className="hp-value">{value}</span>
      </div>
    </li>
  );
}

/** A row that switches a map layer on (a plain hash link the map listens for). */
function MapRow({ layers, label, note }: { layers: string; label: string; note?: string }) {
  return (
    <li>
      <a href={`#o=provinces,${layers}`} className="hp-row hp-row-map">
        <span className="hp-label">{label}{note && <span className="hp-note">{note}</span>}</span>
        <span className="hp-show">Show</span>
      </a>
    </li>
  );
}

function daysAgo(ms: number, now: number): string {
  const d = Math.floor((now - ms) / 86_400_000);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
}

export function HomePanel({ data }: { data: HomePanelData }) {
  const { now, bs, festival, numbers, fuel, veg, quakes, fires24h, news, guides, week } = data;
  const rates = new Map((numbers?.forex?.rates ?? []).map((r) => [r.iso3, r]));
  const k = numbers?.kathmandu ?? null;
  const air = k ? aqiLabel(k.aqi) : null;
  const longDate = now.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kathmandu' });
  // Worked out, not fetched: always there.
  const sky = sunMoonToday(kathmanduDayIso(now), KATHMANDU.lat, KATHMANDU.lon);
  const hasMoney = rates.size > 0 || !!numbers?.gold;
  const hasPrices = !!fuel || veg.length > 0;

  // Four figures for the closed sheet on phones (the full rows repeat them below).
  const usd = rates.get('USD');
  const glance: Array<{ label: string; value: string; color?: string }> = [];
  if (usd) glance.push({ label: 'US dollar', value: rs(usd.sell, 2) });
  if (numbers?.gold) glance.push({ label: 'Gold', value: rs(numbers.gold.fineGoldTola) });
  if (fuel?.petrol != null) glance.push({ label: 'Petrol', value: rs(fuel.petrol) });
  if (k && air) glance.push({ label: 'KTM air', value: String(k.aqi), color: AQI_INK[air.tone] });

  return (
    <div className="hp">
      <header className="hp-head">
        <h1 className="hp-title">
          <span className="sr-only">Nepal today: </span>
          {bs ? <Link href="/calendar" className="hp-title-link" title="Nepali calendar"><span className="t-deva" lang="ne">{bs.np}</span></Link> : 'Nepal, in numbers'}
        </h1>
        <p className="hp-date">
          {longDate}
          {festival && (
            <>
              <br />
              <Link href={`/festival/${festival.festival.slug}`} className="hp-festival">
                {festival.festival.emoji} {festival.festival.name}
              </Link>{' '}
              {countdownLabel(festival).toLowerCase()}
            </>
          )}
        </p>
        {glance.length > 0 && (
          <dl className="hp-glance" aria-hidden="true">
            {glance.map((g) => (
              <div key={g.label}>
                <dt>{g.label}</dt>
                <dd style={g.color ? { color: g.color } : undefined}>{g.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </header>

      {hasMoney && (
        <section className="hp-section" aria-labelledby="hp-money">
          <div className="hp-section-head">
            <h2 id="hp-money">Money</h2>
            <Link href="/data/forex">All rates</Link>
          </div>
          <ul className="hp-rows">
            {CURRENCIES.map(([iso, name]) => {
              const r = rates.get(iso);
              if (!r) return null;
              return <Row key={iso} href={currencyPath(iso) ?? '/data/forex'} label={name} note={r.unit > 1 ? `per ${r.unit}` : undefined} sub={iso === 'USD' ? week?.usd : null} value={rs(r.sell, 2)} />;
            })}
            {numbers?.gold && <Row href="/data/gold" label="Gold" note="per tola" sub={week?.gold} value={rs(numbers.gold.fineGoldTola)} />}
            {numbers?.gold?.silverTola ? <Row href="/data/gold" label="Silver" note="per tola" sub={week?.silver} value={rs(numbers.gold.silverTola)} /> : null}
          </ul>
        </section>
      )}

      {hasPrices && (
        <section className="hp-section" aria-labelledby="hp-prices">
          <div className="hp-section-head">
            <h2 id="hp-prices">Prices</h2>
            <Link href="/data/vegetables">Kalimati market</Link>
          </div>
          <ul className="hp-rows">
            {fuel?.petrol != null && <Row href="/data/fuel" label="Petrol" note="litre" value={rs(fuel.petrol)} />}
            {fuel?.diesel != null && <Row href="/data/fuel" label="Diesel" note="litre" value={rs(fuel.diesel)} />}
            {fuel?.lpg != null && <Row href="/data/fuel" label="Cooking gas" note="cylinder" value={rs(fuel.lpg)} />}
            {veg.map((v) => <Row key={v.label} href="/data/vegetables" label={v.label} note="kg, wholesale" value={rs(v.avg)} />)}
          </ul>
        </section>
      )}

      {k && air && (
        <section className="hp-section" aria-labelledby="hp-ktm">
          <div className="hp-section-head">
            <h2 id="hp-ktm">Kathmandu now</h2>
            <Link href="/data/weather">7-day forecast</Link>
          </div>
          <ul className="hp-rows">
            <Row href="/data/air" label="Air quality" note="US AQI" value={`${k.aqi} · ${air.label}`} valueStyle={{ color: AQI_INK[air.tone] }} />
            <Row href="/data/weather" label="Weather" value={`${Math.round(k.tempC)}°C · ${weatherLabel(k.weatherCode)}`} />
          </ul>
        </section>
      )}

      <section className="hp-section" aria-labelledby="hp-sky">
        <div className="hp-section-head">
          <h2 id="hp-sky">Sun and moon</h2>
          <Link href="/city/kathmandu">Kathmandu</Link>
        </div>
        <ul className="hp-rows">
          {sky.sunrise && sky.sunset && <PlainRow label="Sunrise and sunset" value={`${sky.sunrise} · ${sky.sunset}`} />}
          {sky.daylight && <PlainRow label="Daylight" value={sky.daylight} />}
          <PlainRow label="Moon" note={sky.moon.nameNe ?? `${sky.moon.litPercent}% lit`} noteLang={sky.moon.nameNe ? 'ne' : undefined} value={sky.moonName} />
          <PlainRow label="Next" value={sky.moonNext.charAt(0).toUpperCase() + sky.moonNext.slice(1)} />
        </ul>
        <p className="hp-fine">{SUN_NOTE}</p>
      </section>

      <section className="hp-section" aria-labelledby="hp-map">
        <div className="hp-section-head">
          <h2 id="hp-map">On the map</h2>
          <Link href="/data">All datasets</Link>
        </div>
        <ul className="hp-rows">
          <MapRow
            layers="quakes"
            label="Earthquakes"
            note={quakes?.latest ? `M${quakes.latest.mag.toFixed(1)} ${daysAgo(quakes.latest.timeMs, now.getTime())}` : quakes ? `${quakes.count} in 90 days` : undefined}
          />
          <MapRow layers="bigquakes" label="Large earthquakes" note="since 1900" />
          <MapRow layers="fires" label="Fire hotspots" note={fires24h != null ? `${fires24h} in 24 hours` : undefined} />
          <MapRow layers="rivers" label="River flow" note="20 rivers, modelled" />
          <MapRow layers="air" label="Air quality" note="17 cities" />
          <MapRow layers="weather" label="Weather" note="17 cities" />
          <MapRow layers="treks,peaks" label="Treks and peaks" />
          <MapRow layers="districts,locallevels" label="Districts and local levels" />
          <MapRow layers="density" label="People per km²" note="by district" />
          <MapRow layers="health" label="Hospitals and clinics" />
        </ul>
        <p className="hp-more"><Link href="/treks">All {TREKS.length} treks, with maps and GPX downloads</Link></p>
      </section>

      {news.length > 0 && (
        <section className="hp-section" aria-labelledby="hp-news">
          <div className="hp-section-head">
            <h2 id="hp-news">Headlines</h2>
            <Link href="/news">All news</Link>
          </div>
          <ul className="hp-news">
            {news.map((n) => (
              <li key={n.link}>
                <a href={n.link} target="_blank" rel="noopener noreferrer" lang={n.lang === 'np' ? 'ne' : undefined}>
                  <span className={n.lang === 'np' ? 'hp-news-title t-deva' : 'hp-news-title'}>{n.title}</span>
                  <span className="hp-news-meta">{n.sourceName}, {relativeTime(n.publishedAt)}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {guides.length > 0 && (
        <section className="hp-section" aria-labelledby="hp-guides">
          <div className="hp-section-head">
            <h2 id="hp-guides">Guides</h2>
            <Link href="/diaspora">Diaspora hub</Link>
          </div>
          <ul className="hp-news">
            {guides.map((g) => (
              <li key={g.id}>
                <Link href={`/voices/${g.slug}`}><span className="hp-news-title">{g.title}</span></Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="hp-section" aria-labelledby="hp-tools">
        <div className="hp-section-head">
          <h2 id="hp-tools">Tools</h2>
          <Link href="/data#tools">All tools</Link>
        </div>
        <ul className="hp-news">
          {TOOLS.map((t) => (
            <li key={t.href}>
              <Link href={t.href}><span className="hp-news-title">{t.title}</span></Link>
            </li>
          ))}
        </ul>
      </section>

      <footer className="hp-foot">
        <p>
          Every figure links to its source. Free to reuse: <Link href="/data">datasets</Link>,{' '}
          <a href="/llms.txt">API for developers</a>, <Link href="/data/sources">sources and licences</Link>.
        </p>
        <p>
 <Link href="/data/week">This week in numbers</Link> · <Link href="/whats-on">What&rsquo;s on</Link> · <Link href="/festivals">Festivals</Link> · <Link href="/embassies">Embassies</Link> ·{' '}
          <Link href="/cities">Cities</Link> · <Link href="/photos">Photos</Link>
        </p>
      </footer>
    </div>
  );
}
